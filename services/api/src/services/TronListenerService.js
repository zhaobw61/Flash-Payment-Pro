import { tronConfig } from "../config/tron.js";
import { getTronWeb } from "../integrations/tron/tronClient.js";
import { findOrderByProjectAndSerialNo, markOrderConfirmed } from "./OrderService.js";
import { upsertPaymentFromTronEvent } from "./PaymentRecordService.js";
import { deliverEvent, getConfig, pushDelivery } from "./WebhookService.js";

const state = {
  running: false,
  timer: null,
  lastTimestamp: tronConfig.listener.fromTimestamp || 0,
  scannedEvents: 0,
  latestError: null,
  contractAddress: tronConfig.contracts.shared || "",
};

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function toTimestampMs(input) {
  if (!input) return 0;
  const n = Number(input);
  if (!Number.isFinite(n)) return 0;
  return n > 1_000_000_000_000 ? n : n * 1000;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function parseEventResult(raw) {
  const result = raw?.result?.result || raw?.result || {};
  const eventName = raw?.event_name || raw?.eventName || "";

  if (eventName !== "PaymentReceived") {
    return null;
  }

  return {
    eventName,
    projectId: result.projectId,
    serialNo: result.serialNo,
    amount: result.amount,
    fee: result.fee,
    token: result.token,
    recipient: result.recipient,
    payer: result.payer,
    blockNumber: raw?.block_number || raw?.blockNumber || 0,
    txHash: raw?.transaction_id || raw?.transactionId || raw?.transaction || "",
    eventIndex: raw?.event_index || raw?.eventIndex || 0,
    timestamp: raw?.block_timestamp || raw?.timestamp || Date.now(),
    rawEvent: raw,
  };
}

function normalizeEvents(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (Array.isArray(payload?.data)) {
    return payload.data;
  }
  return [];
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
async function fetchEvents(contractAddress, minTimestamp) {
  const tronWeb = getTronWeb();

  if (tronWeb.event?.getEventsByContractAddress) {
    const payload = await tronWeb.event.getEventsByContractAddress(contractAddress, {
      eventName: "PaymentReceived",
      onlyConfirmed: true,
      minBlockTimestamp: minTimestamp,
      orderBy: "block_timestamp,asc",
      limit: 200,
    });
    return normalizeEvents(payload);
  }

  const search = new URLSearchParams({
    only_confirmed: "true",
    order_by: "block_timestamp,asc",
    limit: "200",
    event_name: "PaymentReceived",
    min_block_timestamp: String(minTimestamp),
  });

  const url = `${tronConfig.fullHost}/v1/contracts/${contractAddress}/events?${search.toString()}`;
  const response = await fetch(url, {
    headers: tronConfig.apiKey ? { "TRON-PRO-API-KEY": tronConfig.apiKey } : undefined,
  });

  if (!response.ok) {
    throw new Error(`fetch events failed: ${response.status}`);
  }

  const json = await response.json();
  return normalizeEvents(json);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
async function processEvent(event) {
  const parsed = parseEventResult(event);
  if (!parsed || !parsed.projectId || !parsed.serialNo || !parsed.txHash) {
    return;
  }

  const order = findOrderByProjectAndSerialNo(parsed.projectId, parsed.serialNo);
  if (!order) {
    return;
  }

  const confirmed = markOrderConfirmed(order.orderId);
  const payment = upsertPaymentFromTronEvent({
    merchantId: order.merchantId,
    orderId: order.orderId,
    projectId: order.projectId,
    txHash: parsed.txHash,
    blockNumber: parsed.blockNumber,
    amount: parsed.amount,
    fee: parsed.fee,
    token: parsed.token,
    confirmations: tronConfig.listener.confirmations,
    status: "confirmed",
    eventName: parsed.eventName,
    eventIndex: parsed.eventIndex,
    rawEvent: parsed.rawEvent,
  });

  if (!confirmed || !payment) {
    return;
  }

  const webhookConfig = getConfig(order.projectId);
  if (webhookConfig?.enabled && webhookConfig.url) {
    const delivery = pushDelivery(order.projectId, "payment.confirmed", {
      orderId: order.orderId,
      projectId: order.projectId,
      paymentId: payment.paymentId,
      amount: payment.amount,
      token: payment.token,
      txHash: payment.txHash,
    });
    await deliverEvent(delivery.deliveryId);
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
async function tick() {
  if (!state.contractAddress) {
    return;
  }

  const minTimestamp = state.lastTimestamp || tronConfig.listener.fromTimestamp || Date.now() - 5 * 60 * 1000;
  const events = await fetchEvents(state.contractAddress, minTimestamp);

  for (const event of events) {
    await processEvent(event);
    state.scannedEvents += 1;
    state.lastTimestamp = Math.max(state.lastTimestamp, toTimestampMs(event?.block_timestamp || event?.timestamp));
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getListenerStatus() {
  return {
    running: state.running,
    contractAddress: state.contractAddress,
    intervalMs: tronConfig.listener.intervalMs,
    confirmations: tronConfig.listener.confirmations,
    lastTimestamp: state.lastTimestamp,
    scannedEvents: state.scannedEvents,
    latestError: state.latestError,
  };
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function startListener(contractAddress) {
  if (state.running) {
    return getListenerStatus();
  }

  state.contractAddress = contractAddress || tronConfig.contracts.shared;
  if (!state.contractAddress) {
    throw new Error("shared contract address is required to start listener");
  }

  state.running = true;
  state.latestError = null;

  state.timer = setInterval(async () => {
    try {
      await tick();
    } catch (error) {
      state.latestError = error.message;
    }
  }, tronConfig.listener.intervalMs);

  await tick();
  return getListenerStatus();
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function stopListener() {
  if (state.timer) {
    clearInterval(state.timer);
  }
  state.timer = null;
  state.running = false;
  return getListenerStatus();
}
