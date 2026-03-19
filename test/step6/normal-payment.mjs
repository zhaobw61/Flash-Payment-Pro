import config from "./config.js";

const BASE = config.baseUrl;
const MERCHANT_WALLET = config.merchantWallet;
const CHAIN = config.chain || "tron";
const ORDER_AMOUNT = config.orderAmount || "0.01";
const ORDER_TOKEN = config.orderToken || "TRX";
const POLL_INTERVAL_MS = Number(config.pollIntervalMs || 3000);
const MAX_POLL_COUNT = Number(config.maxPollCount || 20);

function merchantHeaders() {
  if (!MERCHANT_WALLET || String(MERCHANT_WALLET).includes("填写")) {
    throw new Error("please update merchantWallet in test/step6/config.js");
  }
  return {
    "content-type": "application/json",
    "x-merchant-wallet": MERCHANT_WALLET,
    "x-merchant-chain": CHAIN,
  };
}

async function api(method, path, { body, headers } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(headers || {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => ({ message: "response is not json" }));
  if (!response.ok || json.code !== 0) {
    throw new Error(`${method} ${path} failed: ${JSON.stringify(json)}`);
  }
  return json.data;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureProject() {
  const configured = String(config.projectId || "").trim();
  if (configured) return { projectId: configured, created: false };

  const project = await api("POST", "/api/projects", {
    headers: merchantHeaders(),
    body: {
      name: `${config.projectNamePrefix || "Step6-Final"}-${Date.now()}`,
      mode: "shared",
      chain: "tron",
      network: "nile",
    },
  });
  return { projectId: project.projectId, created: true };
}

async function configureWebhook(projectId) {
  return api("POST", `/api/projects/${projectId}/webhook`, {
    headers: merchantHeaders(),
    body: {
      url: config.webhookUrl,
      secret: config.webhookSecret,
      enabled: true,
    },
  });
}

async function createOrder(projectId) {
  const merchantOrderNo = `STEP6-NORMAL-${Date.now()}`;
  const order = await api("POST", "/api/orders", {
    headers: merchantHeaders(),
    body: {
      projectId,
      merchantOrderNo,
      amount: ORDER_AMOUNT,
      token: ORDER_TOKEN,
    },
  });
  return { merchantOrderNo, order };
}

async function payOrder(orderData) {
  const pay = orderData.payParams;
  const signature =
    orderData.signature ||
    new URLSearchParams(String(orderData.paymentUrl || "").split("?")[1] || "").get("signature");

  if (!signature) throw new Error("signature not found in order response");

  const payment = await api("POST", "/api/tron/contracts/shared/pay", {
    body: {
      contractAddress: pay.contractAddress,
      projectId: pay.projectId,
      recipient: pay.recipient,
      token: pay.token,
      amount: Number(pay.amount),
      serialNo: pay.serialNo,
      deadline: Number(pay.deadline),
      signature,
      callValue: Number(pay.amount),
    },
  });

  return {
    txid: payment.txid,
    serialNo: pay.serialNo,
    payParams: pay,
  };
}

async function getTxInfo(txid) {
  return api("GET", `/api/tron/tx/${txid}`);
}

async function waitForTxSuccess(txid) {
  for (let i = 0; i < MAX_POLL_COUNT; i += 1) {
    const tx = await getTxInfo(txid);
    const result = tx?.info?.receipt?.result || "";
    if (result === "SUCCESS") return tx;
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`transaction receipt is not SUCCESS within polling window for txid=${txid}`);
}

async function waitForConfirmed(orderId) {
  for (let i = 0; i < MAX_POLL_COUNT; i += 1) {
    const status = await api("GET", `/api/orders/${orderId}/status`, {
      headers: merchantHeaders(),
    });
    if (status.status === "confirmed") return status;
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`order ${orderId} not confirmed within polling window`);
}

async function listDeliveries(projectId) {
  return api("GET", `/api/projects/${projectId}/webhook/deliveries`, {
    headers: merchantHeaders(),
  });
}

async function run() {
  const checks = {
    webhookConfigured: false,
    txSuccess: false,
    orderConfirmed: false,
    latestPaymentMatched: false,
    webhookDelivered: false,
  };

  const project = await ensureProject();
  await configureWebhook(project.projectId);
  checks.webhookConfigured = true;

  const { merchantOrderNo, order } = await createOrder(project.projectId);
  const payment = await payOrder(order);
  const tx = await waitForTxSuccess(payment.txid);
  checks.txSuccess = tx?.info?.receipt?.result === "SUCCESS";

  const status = await waitForConfirmed(order.orderId);
  checks.orderConfirmed = status.status === "confirmed";
  checks.latestPaymentMatched = status.latestPayment?.txHash === payment.txid;

  const deliveries = await listDeliveries(project.projectId);
  const delivery = (deliveries.items || []).find((item) => item.payload?.orderId === order.orderId) || null;
  checks.webhookDelivered = Boolean(delivery);

  const passed = Object.values(checks).every(Boolean);

  const report = {
    checks,
    result: passed ? "Step6 正常支付链路验收通过" : "Step6 正常支付链路验收未通过",
    projectId: project.projectId,
    orderId: order.orderId,
    merchantOrderNo,
    serialNo: payment.serialNo,
    txid: payment.txid,
    txReceipt: tx?.info?.receipt || null,
    orderStatus: status.status,
    latestPaymentTxHash: status.latestPayment?.txHash || null,
    webhookDeliveryId: delivery?.deliveryId || null,
    webhookDeliveryStatus: delivery?.status || null,
    webhookDeliveryAttempt: delivery?.attempt || null,
    paymentUrl: order.paymentUrl,
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(passed ? 0 : 1);
}

run().catch((error) => {
  console.error("[step6.normal-payment] failed:", error.message);
  process.exit(1);
});
