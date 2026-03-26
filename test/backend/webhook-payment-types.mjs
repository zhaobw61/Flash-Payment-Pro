import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { env } from "../../services/api/src/config/env.js";
import { connectDatabase } from "../../services/api/src/config/database.js";
import { deliverEvent, getDeliveryById, pushDelivery } from "../../services/api/src/services/WebhookService.js";

const ROOT = process.cwd();
const API_PORT = Number(process.env.BACKEND_WEBHOOK_TEST_API_PORT || 3010);
const API_BASE = `http://127.0.0.1:${API_PORT}`;
const WEBHOOK_PORT = Number(process.env.BACKEND_WEBHOOK_TEST_RECEIVER_PORT || 3901);
const START_TIMEOUT_MS = Number(process.env.BACKEND_WEBHOOK_TEST_START_TIMEOUT_MS || 60000);
const REQUEST_TIMEOUT_MS = Number(process.env.BACKEND_WEBHOOK_TEST_REQUEST_TIMEOUT_MS || 25000);

const require = createRequire(import.meta.url);
let TronWeb = null;
let mongoose = null;
let apiProc = null;
let webhookServer = null;

const webhookState = {
  requests: [],
};

function toErrorMessage(err) {
  if (!err) return "unknown error";
  if (typeof err === "string") return err;
  return String(err.message || err);
}

function createHeaders(extra = {}) {
  return {
    "content-type": "application/json",
    ...extra,
  };
}

function createMerchantHeaders(walletAddress, chain = "tron") {
  return createHeaders({
    "x-merchant-wallet": String(walletAddress || "").trim(),
    "x-merchant-chain": chain,
  });
}

async function requestJson(method, pathname, { headers = {}, body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}${pathname}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { parseError: true, raw: text };
    }
    return { status: response.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

function ensureHttpStatus(response, context, expected = 200) {
  if (response.status !== expected) {
    throw new Error(`${context}: http=${response.status}, body=${response.text}`);
  }
}

function ensureBusinessOk(payload, context) {
  if (!payload || typeof payload !== "object") {
    throw new Error(`${context}: empty response payload`);
  }
  if (Number(payload.code) !== 0) {
    throw new Error(`${context}: business code=${payload.code}, message=${payload.message || ""}`);
  }
  return payload.data;
}

function extractItems(data, context) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  throw new Error(`${context}: items payload is not array`);
}

function spawnService(name, scriptPath) {
  const child = spawn(process.execPath, [scriptPath], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      PORT: String(API_PORT),
    },
  });

  const logPrefix = `[${name}]`;
  child.stdout.on("data", (buf) => {
    process.stdout.write(`${logPrefix} ${String(buf)}`);
  });
  child.stderr.on("data", (buf) => {
    process.stderr.write(`${logPrefix} ${String(buf)}`);
  });

  child.on("exit", (code, signal) => {
    if (signal === "SIGTERM" || signal === "SIGINT") return;
    if (code === 0) return;
    process.stderr.write(`${logPrefix} exited with code=${code}, signal=${signal || "-"}\n`);
  });

  return child;
}

async function waitForHealth() {
  const deadline = Date.now() + START_TIMEOUT_MS;
  let lastError = "";
  while (Date.now() < deadline) {
    try {
      const response = await requestJson("GET", "/health");
      if (response.status === 200) return;
      lastError = `http=${response.status}`;
    } catch (error) {
      lastError = toErrorMessage(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`api health check timeout, lastError=${lastError}`);
}

async function stopService(proc) {
  if (!proc || proc.killed) return;
  proc.kill("SIGTERM");
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {
        // ignore
      }
      resolve();
    }, 5000);
    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function loadTronWeb() {
  if (TronWeb) return TronWeb;
  try {
    const mod = await import("tronweb");
    TronWeb = mod?.default || mod?.TronWeb || mod;
    return TronWeb;
  } catch {
    const localPath = require.resolve("tronweb", {
      paths: [path.join(ROOT, "services/api/node_modules"), path.join(ROOT, "node_modules")],
    });
    const cjs = require(localPath);
    TronWeb = cjs?.default || cjs?.TronWeb || cjs;
    return TronWeb;
  }
}

function loadMongoose() {
  if (mongoose) return mongoose;
  const localPath = require.resolve("mongoose", {
    paths: [path.join(ROOT, "services/api/node_modules"), path.join(ROOT, "node_modules")],
  });
  mongoose = require(localPath);
  return mongoose;
}

function createTronClient(TronWebLib, fullHost) {
  if (typeof TronWebLib?.TronWeb === "function") {
    return new TronWebLib.TronWeb({ fullHost });
  }
  if (typeof TronWebLib === "function") {
    return new TronWebLib({ fullHost });
  }
  throw new Error("tronweb constructor is unavailable");
}

function generateTronAccount(TronWebLib) {
  const utils = TronWebLib?.utils || TronWebLib?.TronWeb?.utils;
  if (!utils?.accounts?.generateAccount) {
    throw new Error("tronweb utils.accounts.generateAccount is unavailable");
  }
  return utils.accounts.generateAccount();
}

async function startWebhookReceiver() {
  webhookServer = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf8");
      let body = null;
      try {
        body = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        body = { parseError: true, raw: rawBody };
      }

      webhookState.requests.push({
        method: req.method || "",
        url: req.url || "",
        headers: req.headers || {},
        rawBody,
        body,
        receivedAt: new Date().toISOString(),
      });

      res.statusCode = 200;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ ok: true }));
    });
  });

  await new Promise((resolve, reject) => {
    webhookServer.once("error", reject);
    webhookServer.listen(WEBHOOK_PORT, "127.0.0.1", () => resolve());
  });
}

async function stopWebhookReceiver() {
  if (!webhookServer) return;
  await new Promise((resolve) => webhookServer.close(() => resolve()));
  webhookServer = null;
}

async function waitForRequests(count, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (webhookState.requests.length >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`webhook receiver timeout: expected >=${count}, got=${webhookState.requests.length}`);
}

async function waitForDeliveryResult(deliveryId, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const current = await getDeliveryById(deliveryId);
    const status = String(current?.status || "");
    if (status === "success") return current;
    if (status === "failed") {
      throw new Error(`delivery failed: id=${deliveryId}, code=${current?.responseCode || ""}, err=${current?.errorMessage || ""}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`delivery timeout: id=${deliveryId}`);
}

async function connectDatabaseWithRetry(uri, attempts = 3, delayMs = 1500) {
  let lastError = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      await connectDatabase(uri);
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError || new Error("connectDatabase failed");
}

async function run() {
  const TronWebLib = await loadTronWeb();
  const seed = Date.now();
  const chain = "tron";
  const webhookSecret = `whsec-${seed}`;

  await startWebhookReceiver();
  apiProc = spawnService("api", "services/api/src/server.js");
  await waitForHealth();

  const networksResp = await requestJson("GET", "/api/system/chains");
  ensureHttpStatus(networksResp, "GET /api/system/chains");
  const networks = extractItems(ensureBusinessOk(networksResp.json, "GET /api/system/chains"), "GET /api/system/chains");
  if (networks.length === 0) throw new Error("chain network list is empty");
  const scoped = networks.find((item) => item.chain === chain) || networks[0];
  const network = String(scoped?.network || "").trim();

  const tokensResp = await requestJson(
    "GET",
    `/api/system/tokens?chain=${encodeURIComponent(chain)}&network=${encodeURIComponent(network)}`,
  );
  ensureHttpStatus(tokensResp, "GET /api/system/tokens");
  const tokenOptions = extractItems(ensureBusinessOk(tokensResp.json, "GET /api/system/tokens"), "GET /api/system/tokens");
  if (tokenOptions.length === 0) throw new Error("token options are empty");

  const selectedToken = tokenOptions.find((item) => String(item.code || "").toUpperCase() === "USDT") || tokenOptions[0];
  const tronAccount = generateTronAccount(TronWebLib);
  const merchantWallet = tronAccount.address.base58;

  const challengeResp = await requestJson("POST", "/api/auth/challenge", {
    headers: createHeaders(),
    body: { walletAddress: merchantWallet, chain, network },
  });
  ensureHttpStatus(challengeResp, "POST /api/auth/challenge");
  const challengeData = ensureBusinessOk(challengeResp.json, "POST /api/auth/challenge");

  const tronWeb = createTronClient(TronWebLib, String(scoped?.rpcUrl || "https://api.nileex.io"));
  const signature = await tronWeb.trx.signMessageV2(challengeData.challenge, tronAccount.privateKey);

  const loginResp = await requestJson("POST", "/api/auth/login", {
    headers: createHeaders(),
    body: {
      walletAddress: merchantWallet,
      chain,
      network,
      message: challengeData.challenge,
      signature,
    },
  });
  ensureHttpStatus(loginResp, "POST /api/auth/login");
  ensureBusinessOk(loginResp.json, "POST /api/auth/login");

  const merchantHeaders = createMerchantHeaders(merchantWallet, chain);
  const unique = `${seed}`;

  const projectResp = await requestJson("POST", "/api/projects", {
    headers: merchantHeaders,
    body: {
      name: `autotest-webhook-types-${unique}`,
      mode: "shared",
      supportEmail: "merchant-autotest@example.com",
      supportTelegram: "@autotestmerchant",
    },
  });
  ensureHttpStatus(projectResp, "POST /api/projects");
  const project = ensureBusinessOk(projectResp.json, "POST /api/projects");
  if (!project?.projectId) throw new Error("projectId missing");

  const webhookUrl = `http://127.0.0.1:${WEBHOOK_PORT}/receiver`;
  const webhookConfigResp = await requestJson("POST", `/api/projects/${project.projectId}/webhook`, {
    headers: merchantHeaders,
    body: {
      url: webhookUrl,
      secret: webhookSecret,
      enabled: true,
    },
  });
  ensureHttpStatus(webhookConfigResp, "POST /api/projects/:id/webhook");
  ensureBusinessOk(webhookConfigResp.json, "POST /api/projects/:id/webhook");

  const normalOrderResp = await requestJson("POST", "/api/orders", {
    headers: merchantHeaders,
    body: {
      projectId: project.projectId,
      merchantOrderNo: `MNO-WH-NORMAL-${unique}`,
      amount: "1.23",
      token: selectedToken.code,
    },
  });
  ensureHttpStatus(normalOrderResp, "POST /api/orders (normal)");
  const normalOrder = ensureBusinessOk(normalOrderResp.json, "POST /api/orders (normal)");

  const fixedLinkResp = await requestJson("POST", "/api/payment-links", {
    headers: merchantHeaders,
    body: {
      projectId: project.projectId,
      name: `autotest-wh-fixed-link-${unique}`,
      amount: "2.00",
      token: selectedToken.code,
    },
  });
  ensureHttpStatus(fixedLinkResp, "POST /api/payment-links (fixed)");
  const fixedLink = ensureBusinessOk(fixedLinkResp.json, "POST /api/payment-links (fixed)");

  const fixedOrderResp = await requestJson("POST", `/api/public/payment-links/${fixedLink.paymentLinkId}/orders`, {
    headers: createHeaders(),
    body: {},
  });
  ensureHttpStatus(fixedOrderResp, "POST /api/public/payment-links/:id/orders (fixed)");
  const fixedOrder = ensureBusinessOk(fixedOrderResp.json, "POST /api/public/payment-links/:id/orders (fixed)");

  const flexibleLinkResp = await requestJson("POST", "/api/payment-links", {
    headers: merchantHeaders,
    body: {
      projectId: project.projectId,
      projectIds: [project.projectId],
      mode: "flexible",
      name: `autotest-wh-flex-link-${unique}`,
    },
  });
  ensureHttpStatus(flexibleLinkResp, "POST /api/payment-links (flexible)");
  const flexibleLink = ensureBusinessOk(flexibleLinkResp.json, "POST /api/payment-links (flexible)");

  const flexibleDetailResp = await requestJson("GET", `/api/public/payment-links/${flexibleLink.paymentLinkId}`);
  ensureHttpStatus(flexibleDetailResp, "GET /api/public/payment-links/:id (flexible)");
  const flexibleDetail = ensureBusinessOk(flexibleDetailResp.json, "GET /api/public/payment-links/:id (flexible)");
  const primaryScope = Array.isArray(flexibleDetail?.projectOptions) ? flexibleDetail.projectOptions[0] : null;
  if (!primaryScope?.projectId) throw new Error("flexible project option missing");
  const flexibleToken = Array.isArray(primaryScope?.tokenOptions) ? primaryScope.tokenOptions[0] : null;
  if (!flexibleToken?.code) throw new Error("flexible token option missing");

  const flexibleOrderResp = await requestJson("POST", `/api/public/payment-links/${flexibleLink.paymentLinkId}/orders`, {
    headers: createHeaders(),
    body: {
      projectId: primaryScope.projectId,
      chain: primaryScope.chain,
      network: primaryScope.network,
      token: flexibleToken.code,
      tokenAddress: flexibleToken.contractAddress || undefined,
      amount: "3.45",
    },
  });
  ensureHttpStatus(flexibleOrderResp, "POST /api/public/payment-links/:id/orders (flexible)");
  const flexibleOrder = ensureBusinessOk(flexibleOrderResp.json, "POST /api/public/payment-links/:id/orders (flexible)");

  const orderCases = [
    { type: "normal", order: normalOrder },
    { type: "fixed", order: fixedOrder },
    { type: "flexible", order: flexibleOrder },
  ];

  await connectDatabaseWithRetry(env.mongodbUri, 4, 2000);

  for (const item of orderCases) {
    const delivery = await pushDelivery(project.projectId, "payment.confirmed", {
      orderId: item.order.orderId,
      projectId: project.projectId,
      paymentId: `pay-${item.type}-${unique}`,
      amount: item.order.amount,
      token: item.order.token || "",
      txHash: `test-${item.type}-tx-${unique}`,
    });
    await deliverEvent(delivery.deliveryId);
    const delivered = await waitForDeliveryResult(delivery.deliveryId, 15000);
    if (String(delivered?.status || "") !== "success") {
      throw new Error(`delivery failed for ${item.type}, status=${delivered?.status || "unknown"}`);
    }
    if (Number(delivered?.responseCode || 0) < 200 || Number(delivered?.responseCode || 0) >= 300) {
      throw new Error(`delivery response code invalid for ${item.type}: ${delivered?.responseCode}`);
    }
  }

  await waitForRequests(orderCases.length, 8000);

  const typeByOrderId = new Map(orderCases.map((item) => [item.order.orderId, item.type]));
  const receivedByType = new Map();
  for (const entry of webhookState.requests) {
    const eventType = String(entry?.headers?.["x-flash-payment-event"] || "");
    const deliveryId = String(entry?.headers?.["x-flash-payment-delivery-id"] || "");
    const timestamp = String(entry?.headers?.["x-flash-payment-timestamp"] || "");
    const signatureHeader = String(entry?.headers?.["x-flash-payment-signature"] || "");
    if (!deliveryId) continue;
    if (eventType !== "payment.confirmed") {
      throw new Error(`unexpected webhook eventType: ${eventType}`);
    }
    if (!timestamp || !signatureHeader) {
      throw new Error("missing webhook signature headers");
    }
    const expectedSignature = createHmac("sha256", webhookSecret)
      .update(`${timestamp}.${entry.rawBody}`)
      .digest("hex");
    if (expectedSignature !== signatureHeader) {
      throw new Error(`invalid webhook signature for deliveryId=${deliveryId}`);
    }
    const orderId = String(entry?.body?.payload?.orderId || "");
    const type = typeByOrderId.get(orderId);
    if (type) {
      receivedByType.set(type, entry);
    }
  }

  for (const item of orderCases) {
    if (!receivedByType.has(item.type)) {
      throw new Error(`missing webhook callback for payment type: ${item.type}`);
    }
  }

  const deliveriesResp = await requestJson(
    "GET",
    `/api/projects/${project.projectId}/webhook/deliveries?page=1&pageSize=50`,
    { headers: merchantHeaders },
  );
  ensureHttpStatus(deliveriesResp, "GET /api/projects/:id/webhook/deliveries");
  const deliveriesData = ensureBusinessOk(deliveriesResp.json, "GET /api/projects/:id/webhook/deliveries");
  const deliveries = extractItems(deliveriesData, "GET /api/projects/:id/webhook/deliveries");
  for (const item of orderCases) {
    const match = deliveries.find((entry) => entry?.payload?.orderId === item.order.orderId);
    if (!match) {
      throw new Error(`delivery record missing for ${item.type}`);
    }
    if (String(match.status || "") !== "success") {
      throw new Error(`delivery status is not success for ${item.type}: ${match.status}`);
    }
  }

  for (const item of orderCases) {
    const statusResp = await requestJson("GET", `/api/orders/${item.order.orderId}/status`, { headers: merchantHeaders });
    ensureHttpStatus(statusResp, `GET /api/orders/:id/status (${item.type})`);
    const statusData = ensureBusinessOk(statusResp.json, `GET /api/orders/:id/status (${item.type})`);
    if (!statusData?.webhookDelivery) {
      throw new Error(`order status webhookDelivery missing for ${item.type}`);
    }
    if (String(statusData.webhookDelivery?.eventType || "") !== "payment.confirmed") {
      throw new Error(`order status webhook event mismatch for ${item.type}`);
    }
  }

  const summary = {
    apiBase: API_BASE,
    webhookUrl,
    projectId: project.projectId,
    checkedTypes: orderCases.map((item) => item.type),
    receivedCallbacks: webhookState.requests.length,
  };
  process.stdout.write(`webhook payment type suite passed: ${JSON.stringify(summary)}\n`);
}

async function cleanup() {
  await stopService(apiProc);
  await stopWebhookReceiver();
  const mongooseLib = loadMongoose();
  if (mongooseLib.connection.readyState !== 0) {
    await mongooseLib.disconnect();
  }
}

run()
  .catch((error) => {
    process.stderr.write(`webhook payment type suite failed: ${toErrorMessage(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup();
  });
