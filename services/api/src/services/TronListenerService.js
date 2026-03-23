import { MerchantModel, ScannerBatchModel, ScannerCursorModel, ScannerLockModel } from "../models/index.js";
import { createScannerAdapter } from "../adapters/index.js";
import { createScannerTaskRunner } from "./ScannerTaskRunner.js";
import { getChainNetworkConfig, listChainContracts, resolveChainScopeByFamily } from "./ChainConfigService.js";
import { listScannerTasks } from "./ScannerTaskService.js";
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

function pushUnique(arr, value, limit = BATCH_EXAMPLE_LIMIT) {
  if (!value) return;
  if (arr.length >= limit) return;
  if (!arr.includes(value)) arr.push(value);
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
    serialNos: [],
    txHashes: [],
  };
}

function normalizeTaskInput(task = {}) {
  return {
    ...task,
    family: "tron",
    chain: String(task.chain || "tron").trim(),
    network: String(task.network || "").trim(),
    contractType: String(task.contractType || "shared_payment").trim(),
    contractAddress: String(task.contractAddress || "").trim(),
    startBlock: Math.max(0, Number(task.startBlock || 0)),
    confirmations: Math.max(0, Number(task.confirmations || 0)),
    intervalMs: clampPositiveInteger(task.intervalMs, 3000, 500),
    batchSize: clampPositiveInteger(task.batchSize, 200, 1),
    maxBatchesPerTick: clampPositiveInteger(task.maxBatchesPerTick, 1, 1),
    status: String(task.status || "active").trim().toLowerCase(),
    taskId: String(task.taskId || "").trim(),
  };
}

function getTaskIdentity(task = {}) {
  return [task.chain, task.network, task.contractType, String(task.contractAddress || "").toLowerCase()].join(":");
}

function getLockStaleMs(runtime) {
  return Math.max(DEFAULT_LOCK_STALE_MS, runtime.task.intervalMs * 5);
}

async function getActiveTronNetworkConfig(network = "") {
  return resolveChainScopeByFamily("tron", {
    network,
    includeInactive: false,
  });
}

async function resolveDefaultTronTask(options = {}) {
  const networkConfig = await getActiveTronNetworkConfig(options.network);
  const contracts = await listChainContracts({
    includeInactive: false,
    chain: networkConfig.chain,
    network: networkConfig.network,
  });
  const sharedContractAddress = String(
    options.contractAddress ||
      contracts.find((item) => item.contractType === "shared_payment")?.address ||
      "",
  ).trim();
  if (!sharedContractAddress) {
    throw new Error(`shared payment contract is not configured for ${networkConfig.chain}/${networkConfig.network}`);
  }

  return normalizeTaskInput({
    taskId: options.taskId || getTaskIdentity({
      chain: networkConfig.chain,
      network: networkConfig.network,
      contractType: "shared_payment",
      contractAddress: sharedContractAddress,
    }),
    chain: networkConfig.chain,
    network: networkConfig.network,
    family: networkConfig.family,
    contractType: "shared_payment",
    contractAddress: sharedContractAddress,
    confirmations: Math.max(0, Number(options.confirmations ?? networkConfig.confirmations ?? 0)),
    intervalMs: options.intervalMs ?? 3000,
    batchSize: options.batchSize ?? 200,
    startBlock: options.startBlock ?? 0,
    maxBatchesPerTick: options.maxBatchesPerTick ?? 1,
    status: "active",
  });
}

async function resolveNetworkConfigForTask(task) {
  const networkConfig = await getChainNetworkConfig(task.chain, task.network, { includeInactive: true });
  if (!networkConfig) {
    throw new Error(`chain network is not configured: ${task.chain}/${task.network}`);
  }
  if (String(networkConfig.family || "").toLowerCase() !== "tron") {
    throw new Error(`task family mismatch, expected tron but got ${networkConfig.family || "unknown"}`);
  }
  return networkConfig;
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
    serialNos: Array.isArray(payload.serialNos) ? payload.serialNos.slice(0, BATCH_EXAMPLE_LIMIT) : [],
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

async function processEvent(runtime, event) {
  const parsed = runtime.scannerAdapter.normalizeEvent(event, { contractAddress: runtime.task.contractAddress });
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
  info("tron.listener", "order confirmed from chain event", {
    taskId: runtime.task.taskId,
    taskKey: runtime.taskKey,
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

  const latestConfirmed = await runtime.scannerAdapter.getLatestConfirmedBlockNumber();
  let fromBlock = runtime.lastScannedBlock > 0 ? runtime.lastScannedBlock + 1 : 0;
  if (fromBlock === 0) {
    fromBlock = Math.max(0, Number(runtime.task.startBlock || 0)) || latestConfirmed;
  }
  if (fromBlock > latestConfirmed) {
    await refreshScanLock(runtime);
    return;
  }

  const batchBlocks = clampPositiveInteger(runtime.task.batchSize, 200);
  const maxBatchesPerTick = clampPositiveInteger(runtime.task.maxBatchesPerTick, 1);
  const startedFromBlock = fromBlock;
  let processedBatches = 0;

  while (fromBlock <= latestConfirmed && processedBatches < maxBatchesPerTick) {
    const targetToBlock = Math.min(fromBlock + batchBlocks - 1, latestConfirmed);
    const toBlock = await runtime.scannerAdapter.resolveScanToBlock(fromBlock, targetToBlock);
    if (toBlock < fromBlock) break;

    const metrics = createMetrics(fromBlock, toBlock, latestConfirmed);
    const startedAt = nowIso();
    try {
      const events = await runtime.scannerAdapter.fetchEventsByBlockRange(runtime.task.contractAddress, fromBlock, toBlock);
      metrics.eventsFetched = events.length;
      for (const event of events) {
        const eventStats = await processEvent(runtime, event);
        if (eventStats.parsed) metrics.eventsParsed += 1;
        if (eventStats.matchedOrder) metrics.businessMatched += 1;
        if (eventStats.paymentInserted) metrics.paymentEvents += 1;
        if (eventStats.orderConfirmed) metrics.ordersConfirmed += 1;
        if (eventStats.withdrawalRecorded) metrics.withdrawalEvents += 1;
        if (eventStats.idempotentSkipped) metrics.idempotentSkipped += 1;
        pushUnique(metrics.serialNos, eventStats.serialNo);
        pushUnique(metrics.txHashes, eventStats.txHash);
      }

      runtime.lastScannedBlock = toBlock;
      runtime.scannedEvents += events.length;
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
        hasBusinessData: metrics.businessMatched > 0,
        serialNos: metrics.serialNos,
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
        hasBusinessData: metrics.businessMatched > 0,
        serialNos: metrics.serialNos,
        txHashes: metrics.txHashes,
        errorMessage: batchError?.message || "tron scan batch failed",
        startedAt,
        endedAt: nowIso(),
      });
      throw batchError;
    }

    fromBlock = toBlock + 1;
    processedBatches += 1;
  }

  const remainingBlocks = Math.max(0, latestConfirmed - runtime.lastScannedBlock);
  if (processedBatches > 1 || remainingBlocks > 0) {
    info("tron.listener", "catch-up scan progressed", {
      taskId: runtime.task.taskId,
      taskKey: runtime.taskKey,
      chain: runtime.task.chain,
      network: runtime.task.network,
      contractAddress: runtime.task.contractAddress,
      fromBlock: startedFromBlock,
      toBlock: runtime.lastScannedBlock,
      latestConfirmed,
      processedBatches,
      remainingBlocks,
    });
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

function createRuntime(task, networkConfig) {
  const scannerAdapter = createScannerAdapter({
    chain: task.chain,
    family: task.family,
    network: task.network,
    fullHost: networkConfig.rpcUrl,
    apiKey: networkConfig.apiKey,
    confirmations: task.confirmations,
  });
  const taskKey = scannerAdapter.createTaskKey(task);
  const runtime = {
    task,
    taskKey,
    scannerAdapter,
    networkConfig,
    lastScannedBlock: 0,
    scannedEvents: 0,
    hasLock: false,
    lockOwner: `pid-${process.pid}:${taskKey}:${Date.now()}`,
    runner: null,
  };

  runtime.runner = createScannerTaskRunner({
    name: `tron.listener.${taskKey}`,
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

function shouldRebuildRuntime(runtime, task, networkConfig) {
  if (!runtime) return true;
  if (!runtime.task) return true;
  if (runtime.task.contractAddress !== task.contractAddress) return true;
  if (runtime.task.intervalMs !== task.intervalMs) return true;
  if (runtime.task.batchSize !== task.batchSize) return true;
  if (runtime.task.confirmations !== task.confirmations) return true;
  const oldRpcUrl = String(runtime.networkConfig?.rpcUrl || "");
  const newRpcUrl = String(networkConfig?.rpcUrl || "");
  const oldApiKey = String(runtime.networkConfig?.apiKey || "");
  const newApiKey = String(networkConfig?.apiKey || "");
  return oldRpcUrl !== newRpcUrl || oldApiKey !== newApiKey;
}

/**
 * startTronListener 接口函数。
 * @param {any} task
 * @returns {Promise<any>}
 */
export async function startTronListener(task = {}) {
  const normalizedTask = normalizeTaskInput(task);
  if (!normalizedTask.network) {
    throw new Error("network is required for tron scanner task");
  }
  if (!normalizedTask.contractAddress) {
    throw new Error("contractAddress is required for tron scanner task");
  }
  if (!normalizedTask.taskId) {
    normalizedTask.taskId = getTaskIdentity(normalizedTask);
  }

  const networkConfig = await resolveNetworkConfigForTask(normalizedTask);
  if (!normalizedTask.confirmations && Number(networkConfig.confirmations || 0) > 0) {
    normalizedTask.confirmations = Number(networkConfig.confirmations || 0);
  }
  const taskKey = createScannerAdapter({
    chain: normalizedTask.chain,
    family: "tron",
    network: normalizedTask.network,
  }).createTaskKey(normalizedTask);

  let runtime = runtimes.get(taskKey);
  if (!runtime) {
    runtime = createRuntime(normalizedTask, networkConfig);
    runtimes.set(taskKey, runtime);
  } else if (!runtime.runner.state.running && shouldRebuildRuntime(runtime, normalizedTask, networkConfig)) {
    runtime = createRuntime(normalizedTask, networkConfig);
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
  info("tron.listener", "listener started", {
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
 * stopTronListener 接口函数。
 * @param {any} task
 * @returns {Promise<any>}
 */
export async function stopTronListener(task = {}) {
  const normalizedTask = normalizeTaskInput(task);
  const taskKey = createScannerAdapter({
    chain: normalizedTask.chain,
    family: "tron",
    network: normalizedTask.network,
  }).createTaskKey(normalizedTask);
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
  info("tron.listener", "listener stopped", {
    taskId: runtime.task.taskId,
    taskKey: runtime.taskKey,
    chain: runtime.task.chain,
    network: runtime.task.network,
    contractAddress: runtime.task.contractAddress,
  });
  return getRuntimeStatus(runtime);
}

/**
 * listTronListenerStatuses 接口函数。
 * @returns {any}
 */
export function listTronListenerStatuses() {
  return Array.from(runtimes.values()).map((runtime) => getRuntimeStatus(runtime));
}

function pickTaskFilter(task = {}) {
  return {
    taskId: String(task.taskId || "").trim(),
    taskKey: String(task.taskKey || "").trim().toLowerCase(),
    chain: String(task.chain || "").trim(),
    network: String(task.network || "").trim(),
    contractType: String(task.contractType || "").trim(),
    contractAddress: String(task.contractAddress || "").trim().toLowerCase(),
  };
}

function filterRuntimeByTask(runtime, task = {}) {
  const filter = pickTaskFilter(task);
  if (filter.taskId && runtime.task.taskId !== filter.taskId) return false;
  if (filter.taskKey && String(runtime.taskKey || "").toLowerCase() !== filter.taskKey) return false;
  if (filter.chain && runtime.task.chain !== filter.chain) return false;
  if (filter.network && runtime.task.network !== filter.network) return false;
  if (filter.contractType && runtime.task.contractType !== filter.contractType) return false;
  if (filter.contractAddress && String(runtime.task.contractAddress || "").toLowerCase() !== filter.contractAddress) return false;
  return true;
}

/**
 * listTronListenerStatusesByFilter 接口函数。
 * @param {any} task
 * @returns {any}
 */
export function listTronListenerStatusesByFilter(task = {}) {
  return Array.from(runtimes.values())
    .filter((runtime) => filterRuntimeByTask(runtime, task))
    .map((runtime) => getRuntimeStatus(runtime));
}

/**
 * getTronListenerStatus 接口函数。
 * @param {any} task
 * @returns {any}
 */
export function getTronListenerStatus(task = null) {
  if (task) {
    const hit = Array.from(runtimes.values()).find((runtime) => filterRuntimeByTask(runtime, task));
    return hit ? getRuntimeStatus(hit) : null;
  }
  const first = Array.from(runtimes.values())[0];
  if (!first) {
    return {
      running: false,
      chain: "tron",
      family: "tron",
      network: "",
      contractType: "shared_payment",
      contractAddress: "",
    };
  }
  return getRuntimeStatus(first);
}

/**
 * listScannerBatches 接口函数。
 * @param {any} query
 * @returns {Promise<any>}
 */
export async function listScannerBatches(query = {}) {
  const limitRaw = Number(query.limit || 100);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 500) : 100;
  const dbQuery = {
    chain: String(query.chain || "tron").trim(),
  };
  const network = String(query.network || "").trim();
  const contractAddress = String(query.contractAddress || "").trim();
  if (network) dbQuery.network = network;
  if (contractAddress) dbQuery.contractAddress = contractAddress;
  if (query.status) dbQuery.status = String(query.status || "").trim();
  if (query.recordType) dbQuery.recordType = String(query.recordType || "").trim();
  return ScannerBatchModel.find(dbQuery).sort({ createdAt: -1 }).limit(limit).lean().exec();
}

function buildTaskKey(task = {}) {
  return createScannerAdapter({
    chain: task.chain,
    family: "tron",
    network: task.network,
  }).createTaskKey(task);
}

function hasTaskIdentityFilter(options = {}) {
  return Boolean(String(options.taskId || "").trim() || String(options.taskKey || "").trim());
}

async function resolveConfiguredTronTask(options = {}) {
  const filter = pickTaskFilter(options);
  const taskKeyFilter = String(filter.taskKey || "").trim().toLowerCase();
  const taskIdFilter = String(filter.taskId || "").trim();
  const hasIdentityFilter = Boolean(taskIdFilter || taskKeyFilter);
  if (!hasIdentityFilter) return null;

  const items = await listScannerTasks({
    includeInactive: false,
    chain: filter.chain || "tron",
    network: filter.network || undefined,
  });

  const candidates = items
    .filter((item) => String(item.chain || "").trim().toLowerCase() === "tron")
    .filter((item) => {
      if (taskIdFilter && String(item.taskId || "").trim() !== taskIdFilter) return false;
      if (filter.network && String(item.network || "").trim() !== filter.network) return false;
      if (filter.contractType && String(item.contractType || "").trim() !== filter.contractType) return false;
      if (filter.contractAddress && String(item.contractAddress || "").trim().toLowerCase() !== filter.contractAddress) return false;
      if (taskKeyFilter) {
        const candidateTaskKey = String(buildTaskKey(item) || "").trim().toLowerCase();
        if (candidateTaskKey !== taskKeyFilter) return false;
      }
      return true;
    });

  if (candidates.length === 0) {
    throw new Error("tron scanner task not found for provided taskId/taskKey");
  }
  if (candidates.length > 1) {
    throw new Error("multiple tron scanner tasks matched, please provide a precise taskId/taskKey");
  }
  return normalizeTaskInput(candidates[0]);
}

/**
 * startListener 接口函数。
 * @param {any} input
 * @returns {Promise<any>}
 */
export async function startListener(input = {}) {
  const options = typeof input === "string" ? { contractAddress: input } : { ...(input || {}) };
  if (hasTaskIdentityFilter(options)) {
    const configuredTask = await resolveConfiguredTronTask(options);
    return startTronListener(configuredTask);
  }

  const hasExplicitTaskScope = Boolean(
    String(options.network || "").trim() && String(options.contractAddress || "").trim(),
  );
  const task = hasExplicitTaskScope ? normalizeTaskInput(options) : await resolveDefaultTronTask(options);
  return startTronListener(task);
}

/**
 * stopListener 接口函数。
 * @param {any} input
 * @returns {Promise<any>}
 */
export async function stopListener(input = {}) {
  const options = typeof input === "string" ? { contractAddress: input } : { ...(input || {}) };
  const hasTaskFilters = Boolean(
    String(options.taskId || "").trim()
      || String(options.taskKey || "").trim()
      || String(options.chain || "").trim()
      || String(options.network || "").trim()
      || String(options.contractAddress || "").trim()
      || String(options.contractType || "").trim(),
  );
  if (!hasTaskFilters) {
    const stopTasks = Array.from(runtimes.values()).map((runtime) =>
      stopTronListener(runtime.task).catch((stopError) => {
        error("tron.listener", "failed to stop listener", errorMeta(stopError, { taskId: runtime.task.taskId }));
        return null;
      }),
    );
    const results = await Promise.all(stopTasks);
    return results.find(Boolean) || getTronListenerStatus();
  }

  const candidates = Array.from(runtimes.values()).filter((runtime) => filterRuntimeByTask(runtime, options));
  if (candidates.length === 0) {
    return getTronListenerStatus(options);
  }
  const results = await Promise.all(
    candidates.map((runtime) =>
      stopTronListener(runtime.task).catch((stopError) => {
        error("tron.listener", "failed to stop filtered listener", errorMeta(stopError, { taskId: runtime.task.taskId }));
        return null;
      }),
    ),
  );
  return results.find(Boolean) || getTronListenerStatus(options);
}

/**
 * getListenerStatus 接口函数。
 * @returns {any}
 */
export function getListenerStatus() {
  return getTronListenerStatus();
}

process.on("SIGINT", async () => {
  const stopTasks = Array.from(runtimes.values()).map((runtime) =>
    stopTronListener(runtime.task).catch((stopError) => {
      error("tron.listener", "failed to stop listener during shutdown", errorMeta(stopError, { taskId: runtime.task.taskId }));
      return null;
    }),
  );
  await Promise.all(stopTasks);
});

