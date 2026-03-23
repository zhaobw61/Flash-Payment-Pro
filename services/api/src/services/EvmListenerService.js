import { ethers } from "ethers";
import { MerchantModel, ScannerBatchModel, ScannerCursorModel, ScannerLockModel } from "../models/index.js";
import { createScannerAdapter } from "../adapters/index.js";
import { createScannerTaskRunner } from "./ScannerTaskRunner.js";
import { getChainNetworkConfig } from "./ChainConfigService.js";
import { findOrderByProjectAndSerialNo, markOrderConfirmed } from "./OrderService.js";
import { upsertPaymentFromChainEvent } from "./PaymentRecordService.js";
import { getConfig, pushDelivery, triggerDeliveryAsync } from "./WebhookService.js";
import { upsertSettlementWithdrawalFromChainEvent } from "./SettlementService.js";
import { error, errorMeta, info } from "../utils/logger.js";

const BATCH_EXAMPLE_LIMIT = 20;
const DEFAULT_LOCK_STALE_MS = 15000;
const runtimes = new Map();

function nowIso() {
  return new Date().toISOString();
}

function clampPositiveInteger(value, fallback, min = 1) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(min, Math.floor(numeric));
}

function buildScannerAdapter(task = {}) {
  return createScannerAdapter({
    chain: task.chain,
    family: task.family || "evm",
    network: task.network,
  });
}

function createMetrics(fromBlock, toBlock, latestConfirmedBlock) {
  return {
    fromBlock,
    toBlock,
    latestConfirmedBlock,
    eventsFetched: 0,
    eventsParsed: 0,
    businessMatched: 0,
    paymentEvents: 0,
    ordersConfirmed: 0,
    withdrawalEvents: 0,
    idempotentSkipped: 0,
    txHashes: [],
  };
}

function pushUnique(arr, value, limit = BATCH_EXAMPLE_LIMIT) {
  if (!value) return;
  if (arr.length >= limit) return;
  if (!arr.includes(value)) arr.push(value);
}

function getLockStaleMs(runtime) {
  return Math.max(DEFAULT_LOCK_STALE_MS, runtime.task.intervalMs * 5);
}

async function saveScannerBatchRecord(runtime, payload = {}) {
  const startedAt = payload.startedAt || nowIso();
  const endedAt = payload.endedAt || nowIso();
  const durationMs = Math.max(0, Number(payload.durationMs || (Date.parse(endedAt) - Date.parse(startedAt)) || 0));
  await ScannerBatchModel.create({
    key: runtime.taskKey,
    chain: runtime.task.chain,
    network: runtime.task.network,
    contractAddress: runtime.task.contractAddress,
    recordType: payload.recordType || "batch",
    lifecycleAction: payload.lifecycleAction || "",
    fromBlock: Number(payload.fromBlock || 0),
    toBlock: Number(payload.toBlock || 0),
    latestConfirmedBlock: Number(payload.latestConfirmedBlock || 0),
    status: payload.status || "info",
    eventsFetched: Number(payload.eventsFetched || 0),
    eventsParsed: Number(payload.eventsParsed || 0),
    businessMatched: Number(payload.businessMatched || 0),
    paymentsInserted: Number(payload.paymentsInserted || 0),
    ordersConfirmed: Number(payload.ordersConfirmed || 0),
    withdrawalsRecorded: Number(payload.withdrawalsRecorded || 0),
    idempotentSkipped: Number(payload.idempotentSkipped || 0),
    hasBusinessData: Boolean(payload.hasBusinessData),
    serialNos: [],
    txHashes: Array.isArray(payload.txHashes) ? payload.txHashes.slice(0, BATCH_EXAMPLE_LIMIT) : [],
    errorMessage: payload.errorMessage || "",
    startedAt,
    endedAt,
    durationMs,
    createdAt: nowIso(),
  });
}

async function loadLastScannedBlock(runtime) {
  const row = await ScannerCursorModel.findOne({ key: runtime.taskKey }).lean().exec();
  const block = Number(row?.lastScannedBlock || 0);
  return Number.isFinite(block) && block > 0 ? block : 0;
}

async function saveLastScannedBlock(runtime, blockNumber) {
  await ScannerCursorModel.updateOne(
    { key: runtime.taskKey },
    {
      $set: {
        key: runtime.taskKey,
        chain: runtime.task.chain,
        network: runtime.task.network,
        contractAddress: runtime.task.contractAddress,
        lastScannedBlock: blockNumber,
        updatedAt: nowIso(),
      },
    },
    { upsert: true },
  );
}

async function acquireScanLock(runtime) {
  const now = Date.now();
  const expiresAt = new Date(now + getLockStaleMs(runtime));

  try {
    const result = await ScannerLockModel.findOneAndUpdate(
      {
        key: runtime.taskKey,
        $or: [{ owner: runtime.lockOwner }, { expiresAt: { $lte: new Date(now) } }],
      },
      {
        $set: {
          key: runtime.taskKey,
          owner: runtime.lockOwner,
          pid: process.pid,
          contractAddress: runtime.task.contractAddress,
          expiresAt,
          updatedAt: nowIso(),
        },
      },
      { upsert: true, new: true, lean: true },
    );
    runtime.hasLock = Boolean(result);
    return runtime.hasLock;
  } catch (lockError) {
    if (lockError?.code === 11000) {
      runtime.hasLock = false;
      return false;
    }
    throw lockError;
  }
}

async function refreshScanLock(runtime) {
  if (!runtime.hasLock) return;
  const expiresAt = new Date(Date.now() + getLockStaleMs(runtime));
  await ScannerLockModel.updateOne(
    { key: runtime.taskKey, owner: runtime.lockOwner },
    {
      $set: {
        expiresAt,
        updatedAt: nowIso(),
      },
    },
  );
}

async function releaseScanLock(runtime) {
  if (!runtime.hasLock) return;
  await ScannerLockModel.deleteOne({ key: runtime.taskKey, owner: runtime.lockOwner });
  runtime.hasLock = false;
}

async function getProvider(runtime) {
  if (runtime.provider) return runtime.provider;
  const networkConfig = await getChainNetworkConfig(runtime.task.chain, runtime.task.network, { includeInactive: true });
  const rpcUrl = String(networkConfig?.rpcUrl || "").trim();
  if (!rpcUrl) {
    throw new Error(`rpcUrl is not configured for ${runtime.task.chain}/${runtime.task.network}`);
  }
  const chainId = Number(networkConfig?.chainId || 0) || undefined;
  runtime.provider = new ethers.JsonRpcProvider(rpcUrl, chainId);
  runtime.networkConfig = networkConfig;
  return runtime.provider;
}

async function getBlockTimestamp(runtime, blockNumber) {
  if (!blockNumber) return 0;
  const key = Number(blockNumber);
  if (!Number.isFinite(key) || key <= 0) return 0;
  if (runtime.blockTimestampCache.has(key)) {
    return runtime.blockTimestampCache.get(key);
  }
  const provider = await getProvider(runtime);
  const block = await provider.getBlock(key);
  const timestampMs = Number(block?.timestamp || 0) * 1000;
  runtime.blockTimestampCache.set(key, timestampMs);
  if (runtime.blockTimestampCache.size > 256) {
    const oldestKey = runtime.blockTimestampCache.keys().next().value;
    runtime.blockTimestampCache.delete(oldestKey);
  }
  return timestampMs;
}

async function getLatestConfirmedBlock(runtime) {
  const provider = await getProvider(runtime);
  const currentBlock = await provider.getBlockNumber();
  const confirmations = Math.max(0, Number(runtime.task.confirmations || 0));
  return Math.max(0, currentBlock - confirmations);
}

async function fetchLogsByBlockRange(runtime, fromBlock, toBlock) {
  const provider = await getProvider(runtime);
  const logs = await provider.getLogs({
    address: runtime.task.contractAddress,
    fromBlock,
    toBlock,
    topics: [runtime.scannerAdapter.getEventTopics()],
  });
  return Array.isArray(logs) ? logs : [];
}

async function processMerchantWithdrawEvent(runtime, parsed) {
  const walletKey = runtime.scannerAdapter.normalizeWalletKey(parsed.merchant);
  if (!walletKey) {
    return { parsed: true, matchedOrder: false, paymentInserted: false, orderConfirmed: false, idempotentSkipped: false, withdrawalRecorded: false };
  }

  const merchant = await MerchantModel.findOne({ walletKey }).lean().exec();
  if (!merchant) {
    return {
      parsed: true,
      matchedOrder: false,
      paymentInserted: false,
      orderConfirmed: false,
      idempotentSkipped: false,
      withdrawalRecorded: false,
      txHash: parsed.txHash,
    };
  }

  const write = await upsertSettlementWithdrawalFromChainEvent({
    merchantId: merchant.merchantId,
    chain: runtime.task.chain,
    network: runtime.task.network,
    family: runtime.task.family,
    contractAddress: parsed.contractAddress || runtime.task.contractAddress,
    txHash: parsed.txHash,
    eventIndex: parsed.eventIndex,
    merchantAddress: parsed.merchant,
    tokenAddress: parsed.token,
    grossAmountSun: parsed.grossAmount,
    feeSun: parsed.fee,
    netAmountSun: parsed.netAmount,
    blockTimestamp: parsed.timestamp,
  });

  return {
    parsed: true,
    matchedOrder: Boolean(write?.record),
    paymentInserted: false,
    orderConfirmed: false,
    idempotentSkipped: Boolean(write && !write.inserted && !write.updated),
    withdrawalRecorded: Boolean(write && (write.inserted || write.updated)),
    txHash: parsed.txHash,
  };
}

async function processEvent(runtime, parsed) {
  if (!parsed || !parsed.projectId || !parsed.serialNo || !parsed.txHash) {
    if (parsed?.eventName === "MerchantWithdrawn") {
      return processMerchantWithdrawEvent(runtime, parsed);
    }
    return { parsed: false, matchedOrder: false, paymentInserted: false, orderConfirmed: false, idempotentSkipped: false, withdrawalRecorded: false };
  }

  const stats = {
    parsed: true,
    matchedOrder: false,
    paymentInserted: false,
    orderConfirmed: false,
    idempotentSkipped: false,
    withdrawalRecorded: false,
    serialNo: parsed.serialNo,
    txHash: parsed.txHash,
  };

  const order = await findOrderByProjectAndSerialNo(parsed.projectId, parsed.serialNo);
  if (!order) return stats;
  stats.matchedOrder = true;

  const payment = await upsertPaymentFromChainEvent({
    merchantId: order.merchantId,
    orderId: order.orderId,
    merchantOrderNo: order.merchantOrderNo,
    projectId: order.projectId,
    chain: order.chain || runtime.task.chain,
    network: order.network || runtime.task.network,
    family: runtime.task.family,
    txHash: parsed.txHash,
    blockNumber: parsed.blockNumber,
    amount: parsed.amount,
    fee: parsed.fee,
    token: parsed.token,
    tokenAddress: order.tokenAddress || parsed.token,
    tokenDecimals: Number(order.tokenDecimals || 0),
    payer: parsed.payer,
    recipient: parsed.recipient,
    confirmations: runtime.task.confirmations,
    status: "confirmed",
    eventName: parsed.eventName,
    eventIndex: parsed.eventIndex,
    rawEvent: parsed.rawEvent,
  });

  if (!payment) {
    stats.idempotentSkipped = true;
    return stats;
  }
  stats.paymentInserted = true;

  const confirmed = await markOrderConfirmed(order.orderId);
  if (!confirmed) return stats;
  stats.orderConfirmed = true;
  info("evm.listener", "order confirmed from chain event", {
    taskId: runtime.task.taskId,
    chain: runtime.task.chain,
    network: runtime.task.network,
    orderId: order.orderId,
    projectId: order.projectId,
    txHash: payment.txHash,
    blockNumber: payment.blockNumber,
    amount: payment.amount,
    token: payment.token,
  });

  const webhookConfig = await getConfig(order.projectId);
  if (webhookConfig?.enabled && webhookConfig.url) {
    const delivery = await pushDelivery(order.projectId, "payment.confirmed", {
      orderId: order.orderId,
      projectId: order.projectId,
      paymentId: payment.paymentId,
      amount: payment.amount,
      token: payment.token,
      txHash: payment.txHash,
    });
    triggerDeliveryAsync(delivery.deliveryId);
  }

  return stats;
}

async function tick(runtime) {
  if (!runtime.task.contractAddress) return;

  const lockOk = await acquireScanLock(runtime);
  if (!lockOk) {
    runtime.runner.state.latestError = "scanner lock is held by another process";
    return;
  }

  const latestConfirmed = await getLatestConfirmedBlock(runtime);
  let fromBlock = runtime.lastScannedBlock > 0 ? runtime.lastScannedBlock + 1 : 0;
  if (fromBlock === 0) {
    fromBlock = Math.max(0, Number(runtime.task.startBlock || 0)) || latestConfirmed;
  }
  if (fromBlock > latestConfirmed) {
    await refreshScanLock(runtime);
    return;
  }

  const batchSize = clampPositiveInteger(runtime.task.batchSize, 2000);
  const toBlock = Math.min(fromBlock + batchSize - 1, latestConfirmed);
  const metrics = createMetrics(fromBlock, toBlock, latestConfirmed);
  const startedAt = nowIso();

  try {
    const logs = await fetchLogsByBlockRange(runtime, fromBlock, toBlock);
    metrics.eventsFetched = logs.length;
    for (const item of logs) {
      const blockTimestamp = await getBlockTimestamp(runtime, item?.blockNumber);
      const parsedEvent = runtime.scannerAdapter.normalizeEvent(item, {
        contractAddress: runtime.task.contractAddress,
        blockTimestamp,
      });
      if (parsedEvent) {
        metrics.eventsParsed += 1;
        const eventStats = await processEvent(runtime, parsedEvent);
        if (eventStats.matchedOrder) metrics.businessMatched += 1;
        if (eventStats.paymentInserted) metrics.paymentEvents += 1;
        if (eventStats.orderConfirmed) metrics.ordersConfirmed += 1;
        if (eventStats.withdrawalRecorded) metrics.withdrawalEvents += 1;
        if (eventStats.idempotentSkipped) metrics.idempotentSkipped += 1;
        pushUnique(metrics.txHashes, eventStats.txHash);
      } else {
        pushUnique(metrics.txHashes, item?.transactionHash);
      }
    }

    runtime.lastScannedBlock = toBlock;
    runtime.scannedEvents += logs.length;
    await saveLastScannedBlock(runtime, toBlock);
    await refreshScanLock(runtime);
    await saveScannerBatchRecord(runtime, {
      recordType: "batch",
      status: "success",
      fromBlock,
      toBlock,
      latestConfirmedBlock: latestConfirmed,
      eventsFetched: metrics.eventsFetched,
      eventsParsed: metrics.eventsParsed,
      businessMatched: metrics.businessMatched,
      paymentsInserted: metrics.paymentEvents,
      ordersConfirmed: metrics.ordersConfirmed,
      withdrawalsRecorded: metrics.withdrawalEvents,
      idempotentSkipped: metrics.idempotentSkipped,
      hasBusinessData: metrics.eventsParsed > 0,
      txHashes: metrics.txHashes,
      startedAt,
      endedAt: nowIso(),
    });
  } catch (batchError) {
    await saveScannerBatchRecord(runtime, {
      recordType: "batch",
      status: "failed",
      fromBlock,
      toBlock,
      latestConfirmedBlock: latestConfirmed,
      eventsFetched: metrics.eventsFetched,
      eventsParsed: metrics.eventsParsed,
      businessMatched: metrics.businessMatched,
      paymentsInserted: metrics.paymentEvents,
      ordersConfirmed: metrics.ordersConfirmed,
      withdrawalsRecorded: metrics.withdrawalEvents,
      idempotentSkipped: metrics.idempotentSkipped,
      hasBusinessData: metrics.eventsParsed > 0,
      txHashes: metrics.txHashes,
      errorMessage: batchError?.message || "evm scan batch failed",
      startedAt,
      endedAt: nowIso(),
    });
    throw batchError;
  }
}

function getRuntimeStatus(runtime) {
  return runtime.runner.getStatus({
    taskId: runtime.task.taskId,
    taskKey: runtime.taskKey,
    chain: runtime.task.chain,
    family: runtime.task.family,
    network: runtime.task.network,
    contractType: runtime.task.contractType,
    contractAddress: runtime.task.contractAddress,
    intervalMs: runtime.task.intervalMs,
    confirmations: runtime.task.confirmations,
    batchSize: runtime.task.batchSize,
    lastScannedBlock: runtime.lastScannedBlock,
    scannedEvents: runtime.scannedEvents,
    hasLock: runtime.hasLock,
  });
}

function createRuntime(task) {
  const scannerAdapter = buildScannerAdapter(task);
  const taskKey = scannerAdapter.createTaskKey(task);
  const runtime = {
    task: {
      ...task,
      family: String(task.family || "evm").trim().toLowerCase(),
    },
    taskKey,
    provider: null,
    networkConfig: null,
    scannerAdapter,
    blockTimestampCache: new Map(),
    lastScannedBlock: 0,
    scannedEvents: 0,
    hasLock: false,
    lockOwner: `pid-${process.pid}:${taskKey}:${Date.now()}`,
    runner: null,
  };

  runtime.runner = createScannerTaskRunner({
    name: `evm.listener.${taskKey}`,
    getIntervals: () => {
      const baseIntervalMs = clampPositiveInteger(runtime.task.intervalMs, 3000, 500);
      const baseErrorIntervalMs = Math.max(baseIntervalMs, baseIntervalMs * 2);
      const maxErrorIntervalMs = Math.max(baseErrorIntervalMs, baseIntervalMs * 10);
      return { baseIntervalMs, baseErrorIntervalMs, maxErrorIntervalMs };
    },
    onTick: () => tick(runtime),
    onCrashMeta: () => ({
      taskId: runtime.task.taskId,
      taskKey: runtime.taskKey,
      chain: runtime.task.chain,
      network: runtime.task.network,
      contractAddress: runtime.task.contractAddress,
    }),
  });

  return runtime;
}

/**
 * startEvmListener 接口函数。
 * @param {any} task
 * @returns {Promise<any>}
 */
export async function startEvmListener(task) {
  const normalizedTask = {
    ...task,
    family: String(task.family || "evm").trim().toLowerCase(),
    intervalMs: clampPositiveInteger(task.intervalMs, 3000, 500),
    batchSize: clampPositiveInteger(task.batchSize, 2000),
    confirmations: Math.max(0, Number(task.confirmations || 0)),
  };
  const taskKey = buildScannerAdapter(normalizedTask).createTaskKey(normalizedTask);
  let runtime = runtimes.get(taskKey);
  if (!runtime) {
    runtime = createRuntime(normalizedTask);
    runtimes.set(taskKey, runtime);
  }
  if (runtime.runner.state.running) return getRuntimeStatus(runtime);

  runtime.lastScannedBlock = await loadLastScannedBlock(runtime);
  await saveScannerBatchRecord(runtime, {
    recordType: "lifecycle",
    lifecycleAction: "start",
    status: "info",
    fromBlock: runtime.lastScannedBlock > 0 ? runtime.lastScannedBlock + 1 : 0,
    toBlock: runtime.lastScannedBlock,
    latestConfirmedBlock: runtime.lastScannedBlock,
    startedAt: nowIso(),
    endedAt: nowIso(),
  });

  await runtime.runner.start();
  info("evm.listener", "listener started", {
    taskId: runtime.task.taskId,
    taskKey: runtime.taskKey,
    chain: runtime.task.chain,
    network: runtime.task.network,
    contractAddress: runtime.task.contractAddress,
    intervalMs: runtime.task.intervalMs,
    confirmations: runtime.task.confirmations,
    batchSize: runtime.task.batchSize,
    lastScannedBlock: runtime.lastScannedBlock,
  });
  return getRuntimeStatus(runtime);
}

/**
 * stopEvmListener 接口函数。
 * @param {any} task
 * @returns {Promise<any>}
 */
export async function stopEvmListener(task) {
  const taskKey = buildScannerAdapter(task).createTaskKey(task);
  const runtime = runtimes.get(taskKey);
  if (!runtime) return null;

  await runtime.runner.stop();
  await saveScannerBatchRecord(runtime, {
    recordType: "lifecycle",
    lifecycleAction: "stop",
    status: "info",
    fromBlock: runtime.lastScannedBlock,
    toBlock: runtime.lastScannedBlock,
    latestConfirmedBlock: runtime.lastScannedBlock,
    startedAt: nowIso(),
    endedAt: nowIso(),
  });
  await releaseScanLock(runtime);
  info("evm.listener", "listener stopped", {
    taskId: runtime.task.taskId,
    taskKey: runtime.taskKey,
    chain: runtime.task.chain,
    network: runtime.task.network,
    contractAddress: runtime.task.contractAddress,
  });
  return getRuntimeStatus(runtime);
}

/**
 * listEvmListenerStatuses 接口函数。
 * @returns {any}
 */
export function listEvmListenerStatuses() {
  return Array.from(runtimes.values()).map((runtime) => getRuntimeStatus(runtime));
}

process.on("SIGINT", async () => {
  const tasks = Array.from(runtimes.values()).map((runtime) =>
    stopEvmListener(runtime.task).catch((stopError) => {
      error("evm.listener", "failed to stop listener during shutdown", errorMeta(stopError, { taskId: runtime.task.taskId }));
      return null;
    }),
  );
  await Promise.all(tasks);
});

