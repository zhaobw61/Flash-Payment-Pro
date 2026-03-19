import config from "./config.js";

const BASE = config.baseUrl;
const MERCHANT_WALLET = config.merchantWallet;
const CHAIN = config.chain || "tron";
const ORDER_AMOUNT = config.orderAmount || "0.01";
const ORDER_TOKEN = config.orderToken || "TRX";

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

async function ensureProject() {
  const projectId = String(config.projectId || "").trim();
  if (projectId) return projectId;

  const created = await request("POST", "/api/projects", {
    headers: merchantHeaders(),
    body: {
      name: `${config.projectNamePrefix || "Step6-Final"}-${Date.now()}`,
      mode: "shared",
      chain: "tron",
      network: "nile",
    },
  });

  if (created.status >= 400 || created.json.code !== 0) {
    throw new Error(`create project failed: ${JSON.stringify(created.json)}`);
  }
  return created.json.data.projectId;
}

async function createOrder(projectId, merchantOrderNo) {
  return request("POST", "/api/orders", {
    headers: merchantHeaders(),
    body: {
      projectId,
      merchantOrderNo,
      amount: ORDER_AMOUNT,
      token: ORDER_TOKEN,
    },
  });
}

async function run() {
  const projectId = await ensureProject();
  const merchantOrderNo = `STEP6-DUP-${Date.now()}`;

  const first = await createOrder(projectId, merchantOrderNo);
  if (first.status >= 400 || first.json.code !== 0) {
    throw new Error(`first order creation failed: ${JSON.stringify(first.json)}`);
  }

  const second = await createOrder(projectId, merchantOrderNo);
  const duplicateRejected =
    second.status >= 400 &&
    second.json?.code === 3002 &&
    String(second.json?.message || "").includes("duplicate merchantOrderNo");

  const report = {
    projectId,
    merchantOrderNo,
    firstOrderId: first.json?.data?.orderId || null,
    secondStatus: second.status,
    secondResponse: second.json,
    checks: {
      firstOrderCreated: first.status < 400 && first.json.code === 0,
      duplicateRejected,
    },
    result: duplicateRejected
      ? "Step6 重复单号验收通过"
      : "Step6 重复单号验收未通过",
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(duplicateRejected ? 0 : 1);
}

run().catch((error) => {
  console.error("[step6.duplicate-order] failed:", error.message);
  process.exit(1);
});
