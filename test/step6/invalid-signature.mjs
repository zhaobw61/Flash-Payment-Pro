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

async function request(method, path, { body, headers } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(headers || {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => ({ message: "response is not json" }));
  return { status: response.status, json };
}

async function api(method, path, options = {}) {
  const result = await request(method, path, options);
  if (result.status >= 400 || result.json.code !== 0) {
    throw new Error(`${method} ${path} failed: ${JSON.stringify(result.json)}`);
  }
  return result.json.data;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureProject() {
  const projectId = String(config.projectId || "").trim();
  if (projectId) return projectId;

  const project = await api("POST", "/api/projects", {
    headers: merchantHeaders(),
    body: {
      name: `${config.projectNamePrefix || "Step6-Final"}-${Date.now()}`,
      mode: "shared",
      chain: "tron",
      network: "nile",
    },
  });
  return project.projectId;
}

async function createOrder(projectId) {
  const merchantOrderNo = `STEP6-INVALID-${Date.now()}`;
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

async function getTxInfo(txid) {
  return api("GET", `/api/tron/tx/${txid}`);
}

async function getOrderStatus(orderId) {
  return api("GET", `/api/orders/${orderId}/status`, {
    headers: merchantHeaders(),
  });
}

async function waitForTxResult(txid) {
  for (let i = 0; i < MAX_POLL_COUNT; i += 1) {
    const tx = await getTxInfo(txid);
    const result = String(tx?.info?.receipt?.result || "");
    if (result) return tx;
    await sleep(POLL_INTERVAL_MS);
  }
  return null;
}

function tamperSignature(signature) {
  const text = String(signature || "");
  if (!text) throw new Error("signature is empty");
  const prefix = text.startsWith("0x") ? "0x" : "";
  const body = text.slice(prefix.length);
  if (body.length < 2) throw new Error("signature is too short");
  const last = body.slice(-1).toLowerCase();
  const flipped = last === "a" ? "b" : "a";
  return `${prefix}${body.slice(0, -1)}${flipped}`;
}

async function run() {
  const projectId = await ensureProject();
  const { merchantOrderNo, order } = await createOrder(projectId);
  const pay = order.payParams;
  const invalidSignature = tamperSignature(
    order.signature ||
      new URLSearchParams(String(order.paymentUrl || "").split("?")[1] || "").get("signature"),
  );

  const payAttempt = await request("POST", "/api/tron/contracts/shared/pay", {
    body: {
      contractAddress: pay.contractAddress,
      projectId: pay.projectId,
      recipient: pay.recipient,
      token: pay.token,
      amount: Number(pay.amount),
      serialNo: pay.serialNo,
      deadline: Number(pay.deadline),
      signature: invalidSignature,
      callValue: Number(pay.amount),
    },
  });

  let txid = null;
  let txReceipt = null;
  let invalidRejected = false;

  if (payAttempt.status >= 400 || payAttempt.json.code !== 0) {
    invalidRejected = /invalid signature|InvalidSignature|signature/i.test(
      `${payAttempt.json.message || ""}`,
    );
  } else {
    txid = payAttempt.json?.data?.txid || null;
    const tx = txid ? await waitForTxResult(txid) : null;
    txReceipt = tx?.info?.receipt || null;
    invalidRejected = String(txReceipt?.result || "") !== "SUCCESS";
  }

  const orderStatus = await getOrderStatus(order.orderId);
  const orderStillPending = orderStatus.status === "pending";

  const report = {
    projectId,
    orderId: order.orderId,
    merchantOrderNo,
    serialNo: pay.serialNo,
    payAttemptStatus: payAttempt.status,
    payAttemptResponse: payAttempt.json,
    txid,
    txReceipt,
    orderStatus: orderStatus.status,
    checks: {
      invalidRejected,
      orderStillPending,
    },
    result:
      invalidRejected && orderStillPending
        ? "Step6 无效签名验收通过"
        : "Step6 无效签名验收未通过",
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(invalidRejected && orderStillPending ? 0 : 1);
}

run().catch((error) => {
  console.error("[step6.invalid-signature] failed:", error.message);
  process.exit(1);
});
