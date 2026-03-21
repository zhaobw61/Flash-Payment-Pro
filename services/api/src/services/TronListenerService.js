import { tronConfig } from "../config/tron.js";
import { MerchantModel, ScannerBatchModel, ScannerCursorModel, ScannerLockModel } from "../models/index.js";
import { getTronWeb } from "../integrations/tron/tronClient.js";
import { findOrderByProjectAndSerialNo, markOrderConfirmed } from "./OrderService.js";
import { upsertPaymentFromTronEvent } from "./PaymentRecordService.js";
import { getConfig, pushDelivery, triggerDeliveryAsync } from "./WebhookService.js";
import { upsertSettlementWithdrawalFromTronEvent } from "./SettlementService.js";
import { error, errorMeta, info } from "../utils/logger.js";

/** 扫块监听器运行时状态。 */
const state = {
  running: false,
  ticking: false,
  timer: null,
  loopPromise: null,
  nextRunAt: 0,
  lastTickStartedAt: "",
  lastTickEndedAt: "",
  lastTickDurationMs: 0,
  consecutiveFailures: 0,
  scannedEvents: 0,
  latestError: null,
  lastTimestamp: tronConfig.listener.fromTimestamp || 0,
  contractAddress: tronConfig.contracts.shared || "",
  lastScannedBlock: 0,
  lockOwner: `pid-${process.pid}-${Date.now()}`,
  hasLock: false,
  lastDelayMs: Number(tronConfig.scanner.intervalMs || 3000),
};

const BATCH_EXAMPLE_LIMIT = 20;

/**
 * 生成扫描器唯一键。
 * @param {string} contractAddress 合约地址。
 * @returns {string}
 */
function scannerKey(contractAddress) {
  return `${tronConfig.chain}:${tronConfig.network}:${String(contractAddress || "").toLowerCase()}`;
}

function nowIso() {
  return new Date().toISOString();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pushUnique(arr, value, limit = BATCH_EXAMPLE_LIMIT) {
  if (!value) return;
  if (arr.length >= limit) return;
  if (!arr.includes(value)) arr.push(value);
}

function createBatchMetrics(fromBlock, toBlock, latestConfirmedBlock) {
  return {
    fromBlock,
    toBlock,
    latestConfirmedBlock,
    eventsFetched: 0,
    eventsParsed: 0,
    businessMatched: 0,
    paymentsInserted: 0,
    ordersConfirmed: 0,
    withdrawalsRecorded: 0,
    idempotentSkipped: 0,
    serialNos: [],
    txHashes: [],
  };
}

async function saveScannerBatchRecord(payload = {}) {
  const startedAt = payload.startedAt || nowIso();
  const endedAt = payload.endedAt || nowIso();
  const durationMs = Math.max(0, Number(payload.durationMs || (Date.parse(endedAt) - Date.parse(startedAt)) || 0));
  await ScannerBatchModel.create({
    key: scannerKey(payload.contractAddress || state.contractAddress),
    chain: tronConfig.chain,
    network: tronConfig.network,
    contractAddress: payload.contractAddress || state.contractAddress,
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

/**
 * 读取数据库中的最新扫块游标。
 * @param {string} contractAddress 合约地址。
 * @returns {Promise<number>}
 */
async function loadLastScannedBlock(contractAddress) {
  const key = scannerKey(contractAddress);
  const row = await ScannerCursorModel.findOne({ key }).lean().exec();
  const block = Number(row?.lastScannedBlock || 0);
  return Number.isFinite(block) && block > 0 ? block : 0;
}

/**
 * 持久化最新扫描区块高度。
 * @param {string} contractAddress 合约地址。
 * @param {number} blockNumber 区块高度。
 * @returns {Promise<void>}
 */
async function saveLastScannedBlock(contractAddress, blockNumber) {
  const key = scannerKey(contractAddress);
  await ScannerCursorModel.updateOne(
    { key },
    {
      $set: {
        key,
        chain: tronConfig.chain,
        network: tronConfig.network,
        contractAddress,
        lastScannedBlock: blockNumber,
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );
}

/**
 * 尝试获取扫描锁。
 * @returns {Promise<boolean>}
 */
async function acquireScanLock() {
  const key = scannerKey(state.contractAddress);
  const now = Date.now();
  const staleMs = Math.max(5000, Number(tronConfig.scanner.lockStaleMs || 15000));
  const expiresAt = new Date(now + staleMs);

  try {
    const result = await ScannerLockModel.findOneAndUpdate(
      {
        key,
        $or: [{ owner: state.lockOwner }, { expiresAt: { $lte: new Date(now) } }],
      },
      {
        $set: {
          key,
          owner: state.lockOwner,
          pid: process.pid,
          contractAddress: state.contractAddress,
          expiresAt,
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true, new: true, lean: true },
    );
    state.hasLock = Boolean(result);
    return state.hasLock;
  } catch (error) {
    if (error?.code === 11000) {
      state.hasLock = false;
      return false;
    }
    throw error;
  }
}

/**
 * 刷新扫描锁过期时间。
 * @returns {Promise<void>}
 */
async function refreshScanLock() {
  if (!state.hasLock) return;
  const key = scannerKey(state.contractAddress);
  const staleMs = Math.max(5000, Number(tronConfig.scanner.lockStaleMs || 15000));
  const expiresAt = new Date(Date.now() + staleMs);
  await ScannerLockModel.updateOne(
    { key, owner: state.lockOwner },
    {
      $set: {
        expiresAt,
        updatedAt: new Date().toISOString(),
      },
    },
  );
}

/**
 * 释放扫描锁。
 * @returns {Promise<void>}
 */
async function releaseScanLock() {
  if (!state.hasLock) return;
  const key = scannerKey(state.contractAddress);
  await ScannerLockModel.deleteOne({ key, owner: state.lockOwner });
  state.hasLock = false;
}

/**
 * 将链上时间戳转换为毫秒。
 * @param {number|string} input 输入时间戳。
 * @returns {number}
 */
function toTimestampMs(input) {
  if (!input) return 0;
  const n = Number(input);
  if (!Number.isFinite(n)) return 0;
  return n > 1_000_000_000_000 ? n : n * 1000;
}

function normalizeEventTokenAddress(value) {
  const input = String(value || "").trim();
  if (!input) return "";
  const lower = input.toLowerCase();
  if (lower === "0x0000000000000000000000000000000000000000") return "";
  if (lower === "410000000000000000000000000000000000000000") return "";
  try {
    if (input.startsWith("41") || input.startsWith("0x")) {
      return String(getTronWeb().address.fromHex(input));
    }
  } catch {
    // keep raw value when conversion failed
  }
  return input;
}

/**
 * 解析并标准化链上事件。
 * @param {object} raw 原始事件。
 * @returns {object|null}
 */
function parseEventResult(raw) {
  const result = raw?.result?.result || raw?.result || {};
  const eventName = raw?.event_name || raw?.eventName || "";
  if (!["PaymentReceived", "MerchantWithdrawn"].includes(eventName)) return null;

  const eventIndexRaw = raw?.event_index ?? raw?.eventIndex ?? raw?.log_index ?? raw?.logIndex ?? 0;
  const eventIndex = Number(eventIndexRaw);

  const parsed = {
    eventName,
    blockNumber: Number(raw?.block_number || raw?.blockNumber || 0),
    txHash: raw?.transaction_id || raw?.transactionId || raw?.transaction || "",
    eventIndex: Number.isFinite(eventIndex) ? eventIndex : 0,
    timestamp: raw?.block_timestamp || raw?.timestamp || Date.now(),
    contractAddress: raw?.contract_address || raw?.contractAddress || state.contractAddress,
    rawEvent: raw,
  };
  if (eventName === "PaymentReceived") {
    return {
      ...parsed,
      projectId: result.projectId,
      serialNo: result.serialNo,
      amount: result.amount,
      fee: result.fee,
      token: normalizeEventTokenAddress(result.token),
      recipient: result.recipient,
      payer: result.payer,
    };
  }
  return {
    ...parsed,
    merchant: result.merchant,
    token: normalizeEventTokenAddress(result.token),
    grossAmount: result.grossAmount,
    fee: result.fee,
    netAmount: result.netAmount,
  };
}

/**
 * 标准化事件列表结构。
 * @param {any} payload 原始响应。
 * @returns {Array<any>}
 */
function normalizeEvents(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

/**
 * 标准化区块列表返回结构。
 * @param {any} payload 原始响应。
 * @returns {Array<any>}
 */
function normalizeBlocks(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.block)) return payload.block;
  if (Array.isArray(payload?.blocks)) return payload.blocks;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

/**
 * 提取区块号。
 * @param {object} block 区块对象。
 * @returns {number}
 */
function getBlockNumber(block) {
  const number = Number(block?.block_header?.raw_data?.number ?? block?.number ?? 0);
  return Number.isFinite(number) ? number : 0;
}

/**
 * 使用 getBlockRange 校准本轮可扫描的真实结束区块，避免边界误差导致跳块。
 * @param {number} fromBlock 起始区块。
 * @param {number} targetToBlock 目标结束区块。
 * @returns {Promise<number>}
 */
async function resolveScanToBlock(fromBlock, targetToBlock) {
  try {
    const tronWeb = getTronWeb();
    // getBlockRange 单次窗口有限制，这里按 <=99 分片查询并取最大区块号。
    const maxWindowSize = 99;
    let cursor = fromBlock;
    let maxBlock = 0;

    while (cursor <= targetToBlock) {
      const right = Math.min(cursor + maxWindowSize - 1, targetToBlock);
      // getBlockRange 右边界为开区间，所以传 right + 1。
      const payload = await tronWeb.trx.getBlockRange(cursor, right + 1);
      const blocks = normalizeBlocks(payload);
      for (const item of blocks) {
        const n = getBlockNumber(item);
        if (n > maxBlock) maxBlock = n;
      }
      cursor = right + 1;
    }

    if (maxBlock <= 0) return targetToBlock;
    return Math.min(targetToBlock, maxBlock);
  } catch {
    // 校准失败时回退到目标区间，保证主流程可继续。
    return targetToBlock;
  }
}

/**
 * 查询最新可确认区块高度。
 * @returns {Promise<number>}
 */
async function getLatestConfirmedBlockNumber() {
  const tronWeb = getTronWeb();
  const currentBlock = await tronWeb.trx.getCurrentBlock();
  const currentNumber = Number(currentBlock?.block_header?.raw_data?.number || 0);
  const confirmations = Math.max(0, Number(tronConfig.listener.confirmations || 0));
  const confirmed = currentNumber - confirmations;
  return confirmed > 0 ? confirmed : 0;
}

/**
 * 按区块范围拉取事件列表。
 * @param {string} contractAddress 合约地址。
 * @param {number} fromBlock 起始区块。
 * @param {number} toBlock 结束区块。
 * @returns {Promise<Array<any>>}
 */
async function fetchEventsByBlockRange(contractAddress, fromBlock, toBlock) {
  const limit = 200;
  const items = [];
  const eventNames = ["PaymentReceived", "MerchantWithdrawn"];

  for (const eventName of eventNames) {
    let fingerprint = "";
    while (true) {
      const search = new URLSearchParams({
        only_confirmed: "true",
        order_by: "block_timestamp,asc",
        event_name: eventName,
        min_block_number: String(fromBlock),
        max_block_number: String(toBlock),
        limit: String(limit),
      });
      if (fingerprint) search.set("fingerprint", fingerprint);

      const url = `${tronConfig.fullHost}/v1/contracts/${contractAddress}/events?${search.toString()}`;
      const response = await fetch(url, {
        headers: tronConfig.apiKey ? { "TRON-PRO-API-KEY": tronConfig.apiKey } : undefined,
      });

      if (!response.ok) throw new Error(`fetch events failed: ${response.status}`);

      const json = await response.json();
      const page = normalizeEvents(json);
      items.push(...page);
      const next = json?.meta?.fingerprint || json?.fingerprint || "";
      if (!next || page.length < limit) break;
      fingerprint = next;
    }
  }

  return items.sort((a, b) => {
    const ta = Number(a?.block_timestamp || a?.timestamp || 0);
    const tb = Number(b?.block_timestamp || b?.timestamp || 0);
    if (ta !== tb) return ta - tb;
    const ia = Number(a?.event_index ?? a?.eventIndex ?? a?.log_index ?? a?.logIndex ?? 0);
    const ib = Number(b?.event_index ?? b?.eventIndex ?? b?.log_index ?? b?.logIndex ?? 0);
    return ia - ib;
  });
}

function normalizeWalletKey(address) {
  const input = String(address || "").trim();
  if (!input) return "";
  const tronWeb = getTronWeb();
  try {
    if (input.startsWith("41") || input.startsWith("0x")) {
      return `tron:${String(tronWeb.address.fromHex(input)).toLowerCase()}`;
    }
  } catch {
    // ignore
  }
  return `tron:${input.toLowerCase()}`;
}

async function processMerchantWithdrawEvent(parsed) {
  const walletKey = normalizeWalletKey(parsed.merchant);
  if (!walletKey) return { parsed: true, matchedOrder: false, paymentInserted: false, orderConfirmed: false, idempotentSkipped: false, withdrawalRecorded: false };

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

  const write = await upsertSettlementWithdrawalFromTronEvent({
    merchantId: merchant.merchantId,
    contractAddress: parsed.contractAddress || state.contractAddress,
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

/**
 * 处理单条链上事件并落库。
 * @param {object} event 原始事件。
 * @returns {Promise<object>}
 */
async function processEvent(event) {
  const parsed = parseEventResult(event);
  if (!parsed || !parsed.projectId || !parsed.serialNo || !parsed.txHash) {
    if (parsed?.eventName === "MerchantWithdrawn") {
      return processMerchantWithdrawEvent(parsed);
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

  const payment = await upsertPaymentFromTronEvent({
    merchantId: order.merchantId,
    orderId: order.orderId,
    merchantOrderNo: order.merchantOrderNo,
    projectId: order.projectId,
    txHash: parsed.txHash,
    blockNumber: parsed.blockNumber,
    amount: parsed.amount,
    fee: parsed.fee,
    token: parsed.token,
    payer: parsed.payer,
    recipient: parsed.recipient,
    confirmations: tronConfig.listener.confirmations,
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

/**
 * 执行一次扫块周期。
 * @returns {Promise<void>}
 */
async function tick() {
  if (state.ticking) return;
  state.ticking = true;

  try {
    if (!state.contractAddress) return;
    const lockOk = await acquireScanLock();
    if (!lockOk) {
      state.latestError = "scanner lock is held by another process";
      return;
    }

    const latestConfirmed = await getLatestConfirmedBlockNumber();
    const batchBlocks = Math.max(1, Number(tronConfig.scanner.batchBlocks || 200));
    const maxBatchesPerTick = Math.max(1, Number(tronConfig.scanner.maxBatchesPerTick || 1));

    let fromBlock = state.lastScannedBlock > 0 ? state.lastScannedBlock + 1 : 0;
    if (fromBlock === 0) {
      const configuredStart = Math.max(0, Number(tronConfig.scanner.startBlock || 0));
      fromBlock = configuredStart > 0 ? configuredStart : latestConfirmed;
    }
    if (fromBlock > latestConfirmed) {
      await refreshScanLock();
      return;
    }

    const startedFromBlock = fromBlock;
    let processedBatches = 0;

    while (fromBlock <= latestConfirmed && processedBatches < maxBatchesPerTick) {
      const targetToBlock = Math.min(fromBlock + batchBlocks - 1, latestConfirmed);
      const toBlock = await resolveScanToBlock(fromBlock, targetToBlock);
      if (toBlock < fromBlock) break;

      const metrics = createBatchMetrics(fromBlock, toBlock, latestConfirmed);
      const batchStartedAt = nowIso();
      try {
        const events = await fetchEventsByBlockRange(state.contractAddress, fromBlock, toBlock);
        metrics.eventsFetched = events.length;

        for (const event of events) {
          const eventStats = await processEvent(event);
          if (eventStats.parsed) metrics.eventsParsed += 1;
          if (eventStats.matchedOrder) metrics.businessMatched += 1;
          if (eventStats.paymentInserted) metrics.paymentsInserted += 1;
          if (eventStats.orderConfirmed) metrics.ordersConfirmed += 1;
          if (eventStats.withdrawalRecorded) metrics.withdrawalsRecorded += 1;
          if (eventStats.idempotentSkipped) metrics.idempotentSkipped += 1;
          pushUnique(metrics.serialNos, eventStats.serialNo);
          pushUnique(metrics.txHashes, eventStats.txHash);

          state.scannedEvents += 1;
          state.lastTimestamp = Math.max(state.lastTimestamp, toTimestampMs(event?.block_timestamp || event?.timestamp));
        }

        state.lastScannedBlock = toBlock;
        await saveLastScannedBlock(state.contractAddress, toBlock);
        await refreshScanLock();

        await saveScannerBatchRecord({
          contractAddress: state.contractAddress,
          recordType: "batch",
          status: "success",
          fromBlock,
          toBlock,
          latestConfirmedBlock: latestConfirmed,
          eventsFetched: metrics.eventsFetched,
          eventsParsed: metrics.eventsParsed,
          businessMatched: metrics.businessMatched,
          paymentsInserted: metrics.paymentsInserted,
          ordersConfirmed: metrics.ordersConfirmed,
          withdrawalsRecorded: metrics.withdrawalsRecorded,
          idempotentSkipped: metrics.idempotentSkipped,
          hasBusinessData: metrics.businessMatched > 0,
          serialNos: metrics.serialNos,
          txHashes: metrics.txHashes,
          startedAt: batchStartedAt,
          endedAt: nowIso(),
        });
      } catch (batchError) {
        await saveScannerBatchRecord({
          contractAddress: state.contractAddress,
          recordType: "batch",
          status: "failed",
          fromBlock,
          toBlock,
          latestConfirmedBlock: latestConfirmed,
          eventsFetched: metrics.eventsFetched,
          eventsParsed: metrics.eventsParsed,
          businessMatched: metrics.businessMatched,
          paymentsInserted: metrics.paymentsInserted,
          ordersConfirmed: metrics.ordersConfirmed,
          withdrawalsRecorded: metrics.withdrawalsRecorded,
          idempotentSkipped: metrics.idempotentSkipped,
          hasBusinessData: metrics.businessMatched > 0,
          serialNos: metrics.serialNos,
          txHashes: metrics.txHashes,
          errorMessage: batchError.message || "scan batch failed",
          startedAt: batchStartedAt,
          endedAt: nowIso(),
        });
        throw batchError;
      }

      fromBlock = toBlock + 1;
      processedBatches += 1;
    }

    const remainingBlocks = Math.max(0, latestConfirmed - state.lastScannedBlock);
    if (processedBatches > 1 || remainingBlocks > 0) {
      info("tron.listener", "catch-up scan progressed", {
        contractAddress: state.contractAddress,
        fromBlock: startedFromBlock,
        toBlock: state.lastScannedBlock,
        latestConfirmed,
        processedBatches,
        remainingBlocks,
      });
    }

    state.latestError = null;
  } finally {
    state.ticking = false;
  }
}

/**
 * 获取监听器状态。
 * @returns {object}
 */
export function getListenerStatus() {
  return {
    running: state.running,
    contractAddress: state.contractAddress,
    intervalMs: tronConfig.scanner.intervalMs,
    lastDelayMs: state.lastDelayMs,
    nextRunAt: state.nextRunAt ? new Date(state.nextRunAt).toISOString() : "",
    confirmations: tronConfig.listener.confirmations,
    lastTimestamp: state.lastTimestamp,
    lastScannedBlock: state.lastScannedBlock,
    scannedEvents: state.scannedEvents,
    hasLock: state.hasLock,
    lastTickStartedAt: state.lastTickStartedAt,
    lastTickEndedAt: state.lastTickEndedAt,
    lastTickDurationMs: state.lastTickDurationMs,
    consecutiveFailures: state.consecutiveFailures,
    latestError: state.latestError,
  };
}

function clearScheduledTick() {
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
}

function scheduleNextLoop(delayMs) {
  clearScheduledTick();
  if (!state.running) return;
  state.lastDelayMs = delayMs;
  state.nextRunAt = Date.now() + delayMs;
  state.timer = setTimeout(() => {
    state.nextRunAt = 0;
    state.loopPromise = runListenerLoop().catch((err) => {
      state.latestError = err?.message || "listener loop failed";
      error("tron.listener", "listener loop crashed", errorMeta(err, { contractAddress: state.contractAddress }));
    });
  }, delayMs);
}

async function runListenerLoop() {
  if (!state.running) return;
  const baseIntervalMs = Math.max(500, Number(tronConfig.scanner.intervalMs || 3000));
  const baseErrorIntervalMs = Math.max(baseIntervalMs, Number(tronConfig.scanner.errorBackoffMs || baseIntervalMs * 3));
  const maxErrorIntervalMs = Math.max(baseErrorIntervalMs, Number(tronConfig.scanner.errorBackoffMaxMs || baseIntervalMs * 10));

  try {
    const startedAt = Date.now();
    state.lastTickStartedAt = new Date(startedAt).toISOString();
    await tick();
    const endedAt = Date.now();
    state.lastTickEndedAt = new Date(endedAt).toISOString();
    state.lastTickDurationMs = Math.max(0, endedAt - startedAt);
    state.consecutiveFailures = 0;
    if (!state.running) return;
    scheduleNextLoop(baseIntervalMs);
  } catch (err) {
    const endedAt = Date.now();
    if (state.lastTickStartedAt) {
      state.lastTickEndedAt = new Date(endedAt).toISOString();
      state.lastTickDurationMs = Math.max(0, endedAt - Date.parse(state.lastTickStartedAt));
    }
    state.consecutiveFailures += 1;
    state.latestError = err?.message || "tick failed";
    error("tron.listener", "tick failed", errorMeta(err, { contractAddress: state.contractAddress }));
    if (!state.running) return;
    const errorIntervalMs = Math.min(
      maxErrorIntervalMs,
      baseErrorIntervalMs * 2 ** Math.max(0, state.consecutiveFailures - 1),
    );
    scheduleNextLoop(errorIntervalMs);
  }
}

/**
 * 查询扫块批次审计记录。
 * @param {object} query 查询参数。
 * @returns {Promise<object[]>}
 */
export async function listScannerBatches(query = {}) {
  const contractAddress = String(query.contractAddress || state.contractAddress || "").trim();
  const limitRaw = Number(query.limit || 100);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 500) : 100;
  const dbQuery = {
    chain: tronConfig.chain,
    network: tronConfig.network,
  };
  if (contractAddress) dbQuery.contractAddress = contractAddress;
  return ScannerBatchModel.find(dbQuery).sort({ createdAt: -1 }).limit(limit).lean().exec();
}

/**
 * 启动监听器。
 * @param {string} contractAddress 合约地址。
 * @returns {Promise<object>}
 */
export async function startListener(contractAddress) {
  if (state.running) return getListenerStatus();

  state.contractAddress = contractAddress || tronConfig.contracts.shared;
  if (!state.contractAddress) {
    throw new Error("shared contract address is required to start listener");
  }

  state.lastScannedBlock = await loadLastScannedBlock(state.contractAddress);
  state.running = true;
  state.latestError = null;
  state.lastDelayMs = 0;
  state.nextRunAt = 0;
  state.lastTickStartedAt = "";
  state.lastTickEndedAt = "";
  state.lastTickDurationMs = 0;
  state.consecutiveFailures = 0;
  await saveScannerBatchRecord({
    contractAddress: state.contractAddress,
    recordType: "lifecycle",
    lifecycleAction: "start",
    status: "info",
    fromBlock: state.lastScannedBlock > 0 ? state.lastScannedBlock + 1 : 0,
    toBlock: state.lastScannedBlock,
    latestConfirmedBlock: state.lastScannedBlock,
    hasBusinessData: false,
    startedAt: nowIso(),
    endedAt: nowIso(),
  });

  clearScheduledTick();
  state.loopPromise = runListenerLoop();
  info("tron.listener", "listener started", {
    contractAddress: state.contractAddress,
    intervalMs: tronConfig.scanner.intervalMs,
    confirmations: tronConfig.listener.confirmations,
    lastScannedBlock: state.lastScannedBlock,
  });
  return getListenerStatus();
}

/**
 * 停止监听器并释放锁。
 * @returns {Promise<object>}
 */
export async function stopListener() {
  clearScheduledTick();
  state.running = false;
  state.nextRunAt = 0;
  for (let i = 0; i < 40 && state.ticking; i += 1) {
    await sleep(50);
  }
  await saveScannerBatchRecord({
    contractAddress: state.contractAddress,
    recordType: "lifecycle",
    lifecycleAction: "stop",
    status: "info",
    fromBlock: state.lastScannedBlock,
    toBlock: state.lastScannedBlock,
    latestConfirmedBlock: state.lastScannedBlock,
    hasBusinessData: false,
    startedAt: nowIso(),
    endedAt: nowIso(),
  });
  await releaseScanLock();
  state.loopPromise = null;
  state.lastDelayMs = Number(tronConfig.scanner.intervalMs || 3000);
  state.consecutiveFailures = 0;
  info("tron.listener", "listener stopped", { contractAddress: state.contractAddress });
  return getListenerStatus();
}
