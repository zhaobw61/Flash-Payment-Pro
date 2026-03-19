import config from "./config.js";

const ACTION = process.argv[2] || "";
const BASE = config.baseUrl;
const WALLET = config.merchantWallet;
const CHAIN = config.chain;
const PROJECT_ID = config.projectId;
const WEBHOOK_SECRET = config.webhookSecret;
const SUCCESS_WEBHOOK_URL = config.successWebhookUrl;
const FAIL_WEBHOOK_URL = config.failWebhookUrl;
const DELIVERY_ID = config.deliveryId;
const WRONG_WALLET = config.wrongMerchantWallet;

function requireEnv(name, value) {
  if (!value) throw new Error(`${name} is required`);
}

function merchantHeaders(wallet = WALLET) {
  requireEnv("WALLET", wallet);
  return {
    "Content-Type": "application/json",
    "x-merchant-wallet": wallet,
    "x-merchant-chain": CHAIN,
  };
}

async function callApi(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, options);
  const data = await response.json().catch(() => ({ message: "response is not json" }));
  const result = { status: response.status, data };
  console.log(JSON.stringify(result, null, 2));
  return result;
}

async function saveConfig(url) {
  requireEnv("PROJECT_ID", PROJECT_ID);
  return callApi(`/api/projects/${PROJECT_ID}/webhook`, {
    method: "POST",
    headers: merchantHeaders(),
    body: JSON.stringify({
      url,
      secret: WEBHOOK_SECRET,
      enabled: true,
    }),
  });
}

async function patchConfig(url) {
  requireEnv("PROJECT_ID", PROJECT_ID);
  return callApi(`/api/projects/${PROJECT_ID}/webhook`, {
    method: "PATCH",
    headers: merchantHeaders(),
    body: JSON.stringify({
      url,
      secret: WEBHOOK_SECRET,
      enabled: true,
    }),
  });
}

async function getConfig() {
  requireEnv("PROJECT_ID", PROJECT_ID);
  return callApi(`/api/projects/${PROJECT_ID}/webhook`, {
    method: "GET",
    headers: merchantHeaders(),
  });
}

async function listDeliveries() {
  requireEnv("PROJECT_ID", PROJECT_ID);
  return callApi(`/api/projects/${PROJECT_ID}/webhook/deliveries`, {
    method: "GET",
    headers: merchantHeaders(),
  });
}

async function retry() {
  requireEnv("PROJECT_ID", PROJECT_ID);
  requireEnv("DELIVERY_ID", DELIVERY_ID);
  return callApi(`/api/projects/${PROJECT_ID}/webhook/deliveries/${DELIVERY_ID}/retry`, {
    method: "POST",
    headers: merchantHeaders(),
  });
}

async function retryAsWrongMerchant() {
  requireEnv("PROJECT_ID", PROJECT_ID);
  requireEnv("DELIVERY_ID", DELIVERY_ID);
  requireEnv("WRONG_WALLET", WRONG_WALLET);
  return callApi(`/api/projects/${PROJECT_ID}/webhook/deliveries/${DELIVERY_ID}/retry`, {
    method: "POST",
    headers: merchantHeaders(WRONG_WALLET),
  });
}

function latestDeliveryFrom(result) {
  const items = result?.data?.data?.items;
  if (!Array.isArray(items) || items.length === 0) return null;
  return items[0];
}

async function judge() {
  const result = await listDeliveries();
  const latest = latestDeliveryFrom(result);
  if (!latest) {
    console.log("[step4.trigger] 结论：当前没有 deliveries，无法判定是否通过。");
    process.exit(2);
  }

  const checks = {
    eventType: latest.eventType === "payment.confirmed",
    status: latest.status === "success",
    attempt: Number(latest.attempt || 0) >= 1,
    responseCode: Number(latest.responseCode || 0) >= 200 && Number(latest.responseCode || 0) < 300,
  };

  const passed = Object.values(checks).every(Boolean);
  console.log(
    JSON.stringify(
      {
        latest,
        checks,
        conclusion: passed ? "Step4 当前成功路径验收通过" : "Step4 当前成功路径验收未通过",
      },
      null,
      2,
    ),
  );

  process.exit(passed ? 0 : 1);
}

const actions = {
  "config-success": () => saveConfig(SUCCESS_WEBHOOK_URL),
  "config-fail": () => patchConfig(FAIL_WEBHOOK_URL),
  "config-restore": () => patchConfig(SUCCESS_WEBHOOK_URL),
  "get-config": getConfig,
  "list-deliveries": listDeliveries,
  retry,
  "retry-wrong-merchant": retryAsWrongMerchant,
  judge,
};

if (!actions[ACTION]) {
  console.log(
    [
      "Usage:",
      "  node test/step4/trigger.mjs config-success",
      "  node test/step4/trigger.mjs config-fail",
      "  node test/step4/trigger.mjs config-restore",
      "  node test/step4/trigger.mjs get-config",
      "  node test/step4/trigger.mjs list-deliveries",
      "  node test/step4/trigger.mjs retry",
      "  node test/step4/trigger.mjs retry-wrong-merchant",
      "  node test/step4/trigger.mjs judge",
      "",
      "Config file:",
      "  edit test/step4/config.js before running",
    ].join("\n"),
  );
  process.exit(ACTION ? 1 : 0);
}

actions[ACTION]().catch((error) => {
  console.error("[step4.trigger] failed:", error.message);
  process.exit(1);
});
