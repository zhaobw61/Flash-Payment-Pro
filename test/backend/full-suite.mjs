import { spawn } from "node:child_process";
import { writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { env } from "../../services/api/src/config/env.js";

const ROOT = process.cwd();
const REPORT_DIR = path.join(ROOT, "test/backend/reports");
const REPORT_JSON_PATH = path.join(REPORT_DIR, "latest.json");
const REPORT_MD_PATH = path.join(ROOT, "test/backend/TEST_REPORT.md");

const API_PORT = Number(process.env.BACKEND_TEST_API_PORT || env.port || 3000);
const API_BASE = `http://127.0.0.1:${API_PORT}`;
const START_TIMEOUT_MS = Number(process.env.BACKEND_TEST_START_TIMEOUT_MS || 60000);
const REQUEST_TIMEOUT_MS = Number(process.env.BACKEND_TEST_REQUEST_TIMEOUT_MS || 25000);

const ADMIN_REGISTER_KEY = String(process.env.ADMIN_REGISTER_KEY || env.adminRegisterKey || "").trim();

const suiteStartMs = Date.now();
const checks = [];

let apiProc = null;
let scannerProc = null;

const require = createRequire(import.meta.url);
let TronWeb = null;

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

function nowIso() {
  return new Date().toISOString();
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

function toErrorMessage(err) {
  if (!err) return "unknown error";
  if (typeof err === "string") return err;
  return String(err.message || err);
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

async function ensureOk(label, fn) {
  const startedAt = Date.now();
  try {
    const detail = await fn();
    checks.push({
      label,
      status: "passed",
      durationMs: Date.now() - startedAt,
      detail,
    });
    return detail;
  } catch (error) {
    const message = toErrorMessage(error);
    checks.push({
      label,
      status: "failed",
      durationMs: Date.now() - startedAt,
      error: message,
    });
    throw new Error(`${label} failed: ${message}`);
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

function ensureHttpStatus(response, context, expected = 200) {
  if (response.status !== expected) {
    throw new Error(`${context}: http=${response.status}, body=${response.text}`);
  }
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
    env: { ...process.env },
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

async function runSuite() {
  await mkdir(REPORT_DIR, { recursive: true });
  const TronWebLib = await loadTronWeb();

  apiProc = spawnService("api", "services/api/src/server.js");
  await waitForHealth();
  scannerProc = spawnService("scanner", "services/api/src/scanner.js");

  const seed = Date.now();
  const tronAccount = generateTronAccount(TronWebLib);
  const merchantWallet = tronAccount.address.base58;
  const chain = "tron";

  const systemConfig = await ensureOk("system.config", async () => {
    const response = await requestJson("GET", "/api/system/config");
    ensureHttpStatus(response, "GET /api/system/config");
    return ensureBusinessOk(response.json, "GET /api/system/config");
  });

  const networks = await ensureOk("system.chains", async () => {
    const response = await requestJson("GET", "/api/system/chains");
    ensureHttpStatus(response, "GET /api/system/chains");
    const data = ensureBusinessOk(response.json, "GET /api/system/chains");
    const items = extractItems(data, "GET /api/system/chains");
    if (items.length === 0) throw new Error("chain network list is empty");
    return items;
  });

  const scoped = networks.find((item) => item.chain === chain) || networks[0];
  const network = String(scoped?.network || "").trim();

  const tokenOptions = await ensureOk("system.tokens", async () => {
    const response = await requestJson("GET", `/api/system/tokens?chain=${encodeURIComponent(chain)}&network=${encodeURIComponent(network)}`);
    ensureHttpStatus(response, "GET /api/system/tokens");
    const data = ensureBusinessOk(response.json, "GET /api/system/tokens");
    const items = extractItems(data, "GET /api/system/tokens");
    if (items.length === 0) throw new Error("token options are empty");
    return items;
  });

  const selectedToken = tokenOptions.find((item) => String(item.code || "").toUpperCase() === "USDT") || tokenOptions[0];
  const selectedNativeToken = tokenOptions.find((item) => Boolean(item?.isNative)) || tokenOptions[0];

  await ensureOk("auth.challenge-login", async () => {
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
    const loginData = ensureBusinessOk(loginResp.json, "POST /api/auth/login");
    if (!loginData?.accessToken) throw new Error("merchant accessToken missing");
    return { merchantId: loginData?.merchant?.merchantId || "" };
  });

  const merchantHeaders = createMerchantHeaders(merchantWallet, chain);
  const unique = `${seed}`;

  const project = await ensureOk("merchant.project.create", async () => {
    const response = await requestJson("POST", "/api/projects", {
      headers: merchantHeaders,
      body: {
        name: `autotest-project-${unique}`,
        mode: "shared",
        supportEmail: "merchant-autotest@example.com",
        supportTelegram: "@autotestmerchant",
      },
    });
    ensureHttpStatus(response, "POST /api/projects");
    const data = ensureBusinessOk(response.json, "POST /api/projects");
    if (!data?.projectId) throw new Error("projectId missing");
    return data;
  });

  await ensureOk("merchant.project.list", async () => {
    const response = await requestJson("GET", "/api/projects?page=1&pageSize=20", { headers: merchantHeaders });
    ensureHttpStatus(response, "GET /api/projects");
    const data = ensureBusinessOk(response.json, "GET /api/projects");
    if (!Array.isArray(data.items)) throw new Error("project list items is not array");
    return { total: data.total };
  });

  await ensureOk("merchant.project.patch", async () => {
    const response = await requestJson("PATCH", `/api/projects/${project.projectId}`, {
      headers: merchantHeaders,
      body: { supportTelegram: "@autotestmerchant_v2" },
    });
    ensureHttpStatus(response, `PATCH /api/projects/${project.projectId}`);
    const data = ensureBusinessOk(response.json, "PATCH /api/projects/:id");
    if (String(data.supportTelegram || "") !== "@autotestmerchant_v2") {
      throw new Error("project supportTelegram was not updated");
    }
    return { projectId: data.projectId };
  });

  await ensureOk("merchant.project.credentials", async () => {
    const createResp = await requestJson("POST", `/api/projects/${project.projectId}/credentials`, {
      headers: merchantHeaders,
      body: {},
    });
    ensureHttpStatus(createResp, "POST /credentials");
    ensureBusinessOk(createResp.json, "POST /credentials");

    const statusResp = await requestJson("GET", `/api/projects/${project.projectId}/credentials`, {
      headers: merchantHeaders,
    });
    ensureHttpStatus(statusResp, "GET /credentials");
    const statusData = ensureBusinessOk(statusResp.json, "GET /credentials");

    const rotateResp = await requestJson("POST", `/api/projects/${project.projectId}/credentials/rotate`, {
      headers: merchantHeaders,
      body: {},
    });
    ensureHttpStatus(rotateResp, "POST /credentials/rotate");
    const rotateData = ensureBusinessOk(rotateResp.json, "POST /credentials/rotate");

    return {
      hasApiKey: Boolean(statusData?.apiKeyMasked),
      hasRotatedSecret: Boolean(rotateData?.apiSecret),
    };
  });

  const merchantOrderNo = `MNO-${unique}`;
  const order = await ensureOk("merchant.order.create", async () => {
    const response = await requestJson("POST", "/api/orders", {
      headers: merchantHeaders,
      body: {
        projectId: project.projectId,
        merchantOrderNo,
        amount: "1.5",
        token: selectedToken.code,
      },
    });
    ensureHttpStatus(response, "POST /api/orders");
    const data = ensureBusinessOk(response.json, "POST /api/orders");
    if (!data?.orderId) throw new Error("orderId missing");
    return data;
  });

  await ensureOk("merchant.order.query", async () => {
    const [listResp, detailResp, byNoResp, statusResp] = await Promise.all([
      requestJson("GET", "/api/orders?page=1&pageSize=20", { headers: merchantHeaders }),
      requestJson("GET", `/api/orders/${order.orderId}`, { headers: merchantHeaders }),
      requestJson("GET", `/api/orders/by-merchant-order-no/${merchantOrderNo}?projectId=${encodeURIComponent(project.projectId)}`, {
        headers: merchantHeaders,
      }),
      requestJson("GET", `/api/orders/${order.orderId}/status`, { headers: merchantHeaders }),
    ]);

    ensureHttpStatus(listResp, "GET /api/orders");
    ensureHttpStatus(detailResp, "GET /api/orders/:id");
    ensureHttpStatus(byNoResp, "GET /api/orders/by-merchant-order-no/:no");
    ensureHttpStatus(statusResp, "GET /api/orders/:id/status");

    const listData = ensureBusinessOk(listResp.json, "GET /api/orders");
    const detailData = ensureBusinessOk(detailResp.json, "GET /api/orders/:id");
    ensureBusinessOk(byNoResp.json, "GET /api/orders/by-merchant-order-no/:no");
    ensureBusinessOk(statusResp.json, "GET /api/orders/:id/status");

    if (!Array.isArray(listData.items)) throw new Error("orders list is not array");
    if (detailData.orderId !== order.orderId) throw new Error("order detail mismatch");

    return { orderId: detailData.orderId };
  });

  const paymentLink = await ensureOk("merchant.payment-link.create", async () => {
    const response = await requestJson("POST", "/api/payment-links", {
      headers: merchantHeaders,
      body: {
        projectId: project.projectId,
        name: `autotest-fixed-link-${unique}`,
        amount: "1",
        token: selectedToken.code,
      },
    });
    ensureHttpStatus(response, "POST /api/payment-links");
    const data = ensureBusinessOk(response.json, "POST /api/payment-links");
    if (!data?.paymentLinkId) throw new Error("paymentLinkId missing");
    return data;
  });

  await ensureOk("merchant.payment-link.query", async () => {
    const [listResp, detailResp, pubResp, createOrderResp] = await Promise.all([
      requestJson("GET", "/api/payment-links?page=1&pageSize=20", { headers: merchantHeaders }),
      requestJson("GET", `/api/payment-links/${paymentLink.paymentLinkId}`, { headers: merchantHeaders }),
      requestJson("GET", `/api/public/payment-links/${paymentLink.paymentLinkId}`),
      requestJson("POST", `/api/public/payment-links/${paymentLink.paymentLinkId}/orders`, {
        headers: createHeaders(),
        body: {},
      }),
    ]);

    ensureHttpStatus(listResp, "GET /api/payment-links");
    ensureHttpStatus(detailResp, "GET /api/payment-links/:id");
    ensureHttpStatus(pubResp, "GET /api/public/payment-links/:id");
    ensureHttpStatus(createOrderResp, "POST /api/public/payment-links/:id/orders");

    const listData = ensureBusinessOk(listResp.json, "GET /api/payment-links");
    const detailData = ensureBusinessOk(detailResp.json, "GET /api/payment-links/:id");
    const publicData = ensureBusinessOk(pubResp.json, "GET /api/public/payment-links/:id");
    const publicOrderData = ensureBusinessOk(createOrderResp.json, "POST /api/public/payment-links/:id/orders");

    if (!Array.isArray(listData.items)) throw new Error("payment link list is not array");
    if (detailData.paymentLinkId !== paymentLink.paymentLinkId) throw new Error("payment link detail mismatch");
    if (!publicData?.projectId) throw new Error("public payment link projectId missing");
    if (!publicOrderData?.orderId) throw new Error("public payment link orderId missing");

    return { paymentLinkId: paymentLink.paymentLinkId };
  });

  const flexiblePaymentLink = await ensureOk("merchant.payment-link.flexible.create", async () => {
    const response = await requestJson("POST", "/api/payment-links", {
      headers: merchantHeaders,
      body: {
        projectId: project.projectId,
        projectIds: [project.projectId],
        mode: "flexible",
        name: `autotest-flex-link-${unique}`,
      },
    });
    ensureHttpStatus(response, "POST /api/payment-links (flexible)");
    const data = ensureBusinessOk(response.json, "POST /api/payment-links (flexible)");
    if (!data?.paymentLinkId) throw new Error("flexible paymentLinkId missing");
    if (String(data?.mode || "") !== "flexible") throw new Error("flexible payment link mode mismatch");
    return data;
  });

  await ensureOk("merchant.payment-link.flexible.query-and-order", async () => {
    const [pubResp, detailResp, updateResp] = await Promise.all([
      requestJson("GET", `/api/public/payment-links/${flexiblePaymentLink.paymentLinkId}`),
      requestJson("GET", `/api/payment-links/${flexiblePaymentLink.paymentLinkId}`, { headers: merchantHeaders }),
      requestJson("PATCH", `/api/payment-links/${flexiblePaymentLink.paymentLinkId}`, {
        headers: merchantHeaders,
        body: {
          name: `autotest-flex-link-updated-${unique}`,
          projectId: project.projectId,
          projectIds: [project.projectId],
        },
      }),
    ]);

    ensureHttpStatus(pubResp, "GET /api/public/payment-links/:id (flexible)");
    ensureHttpStatus(detailResp, "GET /api/payment-links/:id (flexible)");
    ensureHttpStatus(updateResp, "PATCH /api/payment-links/:id (flexible)");

    const publicData = ensureBusinessOk(pubResp.json, "GET /api/public/payment-links/:id (flexible)");
    const detailData = ensureBusinessOk(detailResp.json, "GET /api/payment-links/:id (flexible)");
    const updateData = ensureBusinessOk(updateResp.json, "PATCH /api/payment-links/:id (flexible)");

    if (String(publicData?.mode || "") !== "flexible") throw new Error("public flexible mode mismatch");
    if (!Array.isArray(publicData?.projectOptions) || publicData.projectOptions.length === 0) {
      throw new Error("flexible projectOptions missing");
    }
    if (String(detailData?.mode || "") !== "flexible") throw new Error("merchant flexible detail mode mismatch");
    if (String(updateData?.name || "").indexOf("autotest-flex-link-updated-") !== 0) {
      throw new Error("flexible payment link update failed");
    }

    const primaryScope = publicData.projectOptions[0];
    const optionTokens = Array.isArray(primaryScope?.tokenOptions) ? primaryScope.tokenOptions : [];
    if (optionTokens.length === 0) throw new Error("flexible token options missing");

    const dynamicToken = optionTokens.find((item) => !item?.isNative) || optionTokens[0];
    const nativeToken = optionTokens.find((item) => item?.isNative) || dynamicToken;

    const createDynamicResp = await requestJson("POST", `/api/public/payment-links/${flexiblePaymentLink.paymentLinkId}/orders`, {
      headers: createHeaders(),
      body: {
        projectId: primaryScope.projectId,
        chain: primaryScope.chain,
        network: primaryScope.network,
        token: dynamicToken.code,
        tokenAddress: dynamicToken.contractAddress || undefined,
        amount: "2.25",
      },
    });
    ensureHttpStatus(createDynamicResp, "POST /api/public/payment-links/:id/orders (flexible dynamic)");
    const dynamicOrder = ensureBusinessOk(
      createDynamicResp.json,
      "POST /api/public/payment-links/:id/orders (flexible dynamic)",
    );
    if (!dynamicOrder?.orderId) throw new Error("flexible dynamic orderId missing");
    if (String(dynamicOrder?.mode || "") !== "flexible") throw new Error("flexible dynamic order mode mismatch");
    if (String(dynamicOrder?.projectId || "") !== String(primaryScope.projectId || "")) {
      throw new Error("flexible dynamic order project mismatch");
    }

    const createNativeResp = await requestJson("POST", `/api/public/payment-links/${flexiblePaymentLink.paymentLinkId}/orders`, {
      headers: createHeaders(),
      body: {
        projectId: primaryScope.projectId,
        chain: primaryScope.chain,
        network: primaryScope.network,
        token: nativeToken.code || selectedNativeToken.code,
        tokenAddress: nativeToken.contractAddress || selectedNativeToken.contractAddress || undefined,
        amount: "0.75",
      },
    });
    ensureHttpStatus(createNativeResp, "POST /api/public/payment-links/:id/orders (flexible native)");
    const nativeOrder = ensureBusinessOk(
      createNativeResp.json,
      "POST /api/public/payment-links/:id/orders (flexible native)",
    );
    if (!nativeOrder?.orderId) throw new Error("flexible native orderId missing");

    const invalidAmountResp = await requestJson("POST", `/api/public/payment-links/${flexiblePaymentLink.paymentLinkId}/orders`, {
      headers: createHeaders(),
      body: {
        projectId: primaryScope.projectId,
        chain: primaryScope.chain,
        network: primaryScope.network,
        token: dynamicToken.code,
        tokenAddress: dynamicToken.contractAddress || undefined,
      },
    });
    ensureHttpStatus(invalidAmountResp, "POST /api/public/payment-links/:id/orders (flexible invalid amount)", 400);
    if (Number(invalidAmountResp?.json?.code) !== 3006) {
      throw new Error(`flexible invalid amount expected code=3006, got=${invalidAmountResp?.json?.code}`);
    }

    return {
      paymentLinkId: flexiblePaymentLink.paymentLinkId,
      projectId: primaryScope.projectId,
      dynamicToken: dynamicToken.code,
      nativeToken: nativeToken.code || selectedNativeToken.code,
      dynamicOrderId: dynamicOrder.orderId,
      nativeOrderId: nativeOrder.orderId,
      invalidAmountCode: invalidAmountResp?.json?.code,
    };
  });

  await ensureOk("merchant.payments", async () => {
    const listResp = await requestJson("GET", "/api/payments?page=1&pageSize=20", { headers: merchantHeaders });
    ensureHttpStatus(listResp, "GET /api/payments");
    const listData = ensureBusinessOk(listResp.json, "GET /api/payments");
    if (!Array.isArray(listData.items)) throw new Error("payments list is not array");
    return { total: listData.total || 0 };
  });

  await ensureOk("merchant.webhook", async () => {
    const setResp = await requestJson("POST", `/api/projects/${project.projectId}/webhook`, {
      headers: merchantHeaders,
      body: {
        url: "https://example.com/webhook",
        secret: "autotest-secret",
        enabled: true,
      },
    });
    ensureHttpStatus(setResp, "POST /api/projects/:id/webhook");
    ensureBusinessOk(setResp.json, "POST /api/projects/:id/webhook");

    const getResp = await requestJson("GET", `/api/projects/${project.projectId}/webhook`, {
      headers: merchantHeaders,
    });
    ensureHttpStatus(getResp, "GET /api/projects/:id/webhook");
    const getData = ensureBusinessOk(getResp.json, "GET /api/projects/:id/webhook");

    const deliveriesResp = await requestJson("GET", `/api/projects/${project.projectId}/webhook/deliveries?page=1&pageSize=20`, {
      headers: merchantHeaders,
    });
    ensureHttpStatus(deliveriesResp, "GET /api/projects/:id/webhook/deliveries");
    const deliveriesData = ensureBusinessOk(deliveriesResp.json, "GET /api/projects/:id/webhook/deliveries");

    return { webhookEnabled: Boolean(getData?.enabled), deliveries: deliveriesData.total || 0 };
  });

  await ensureOk("merchant.settlement", async () => {
    const [balancesResp, withdrawalsResp, reconResp] = await Promise.all([
      requestJson("GET", `/api/settlements/balances?projectId=${encodeURIComponent(project.projectId)}`, {
        headers: merchantHeaders,
      }),
      requestJson("GET", "/api/settlements/withdrawals?page=1&pageSize=20", { headers: merchantHeaders }),
      requestJson("GET", `/api/reconciliation/daily?projectId=${encodeURIComponent(project.projectId)}`, {
        headers: merchantHeaders,
      }),
    ]);

    ensureHttpStatus(balancesResp, "GET /api/settlements/balances");
    ensureHttpStatus(withdrawalsResp, "GET /api/settlements/withdrawals");
    ensureHttpStatus(reconResp, "GET /api/reconciliation/daily");

    const balances = ensureBusinessOk(balancesResp.json, "GET /api/settlements/balances");
    const withdrawals = ensureBusinessOk(withdrawalsResp.json, "GET /api/settlements/withdrawals");
    const recon = ensureBusinessOk(reconResp.json, "GET /api/reconciliation/daily");

    if (!Array.isArray(balances.items)) throw new Error("settlement balances items is not array");
    if (!Array.isArray(withdrawals.items)) throw new Error("settlement withdrawals items is not array");
    if (typeof recon !== "object") throw new Error("reconciliation payload invalid");

    return {
      balanceTokens: balances.items.length,
      withdrawals: withdrawals.total || 0,
    };
  });

  await ensureOk("public.payment-history", async () => {
    const challengeResp = await requestJson("POST", "/api/public/payments/history/challenge", {
      headers: createHeaders(),
      body: { walletAddress: merchantWallet, chain, network },
    });
    ensureHttpStatus(challengeResp, "POST /api/public/payments/history/challenge");
    const challengeData = ensureBusinessOk(challengeResp.json, "POST /api/public/payments/history/challenge");

    const tronWeb = createTronClient(TronWebLib, String(scoped?.rpcUrl || "https://api.nileex.io"));
    const signature = await tronWeb.trx.signMessageV2(challengeData.challenge, tronAccount.privateKey);

    const queryResp = await requestJson("POST", "/api/public/payments/history/query", {
      headers: createHeaders(),
      body: {
        walletAddress: merchantWallet,
        chain,
        network,
        message: challengeData.challenge,
        signature,
        page: 1,
        pageSize: 20,
      },
    });
    ensureHttpStatus(queryResp, "POST /api/public/payments/history/query");
    const queryData = ensureBusinessOk(queryResp.json, "POST /api/public/payments/history/query");
    if (!Array.isArray(queryData.items)) throw new Error("public payment history items is not array");
    return { total: queryData.total || 0 };
  });

  await ensureOk("tron.scanner-endpoints", async () => {
    const [configResp, listenerResp, tasksResp, batchesResp, runtimeResp] = await Promise.all([
      requestJson("GET", "/api/tron/config"),
      requestJson("GET", "/api/tron/listener/status"),
      requestJson("GET", "/api/tron/listener/tasks"),
      requestJson("GET", "/api/tron/listener/batches?page=1&pageSize=10"),
      requestJson("GET", "/api/system/scanner-runtime"),
    ]);

    ensureHttpStatus(configResp, "GET /api/tron/config");
    ensureHttpStatus(listenerResp, "GET /api/tron/listener/status");
    ensureHttpStatus(tasksResp, "GET /api/tron/listener/tasks");
    ensureHttpStatus(batchesResp, "GET /api/tron/listener/batches");
    ensureHttpStatus(runtimeResp, "GET /api/system/scanner-runtime");

    const configData = ensureBusinessOk(configResp.json, "GET /api/tron/config");
    const tasksData = extractItems(ensureBusinessOk(tasksResp.json, "GET /api/tron/listener/tasks"), "GET /api/tron/listener/tasks");
    const runtimeData = extractItems(
      ensureBusinessOk(runtimeResp.json, "GET /api/system/scanner-runtime"),
      "GET /api/system/scanner-runtime",
    );

    if (!configData) throw new Error("tron config is empty");

    return { runtimeCount: runtimeData.length };
  });

  if (ADMIN_REGISTER_KEY) {
    await ensureOk("admin.auth-and-endpoints", async () => {
      const adminUsername = `autoadmin_${seed}`;
      const adminPassword = `FlashPay!${seed}`;

      const registerResp = await requestJson("POST", "/api/admin/auth/register", {
        headers: createHeaders({ "x-admin-register-key": ADMIN_REGISTER_KEY }),
        body: {
          username: adminUsername,
          password: adminPassword,
          displayName: "Auto Test Admin",
        },
      });
      ensureHttpStatus(registerResp, "POST /api/admin/auth/register");
      ensureBusinessOk(registerResp.json, "POST /api/admin/auth/register");

      const loginResp = await requestJson("POST", "/api/admin/auth/login", {
        headers: createHeaders(),
        body: {
          username: adminUsername,
          password: adminPassword,
        },
      });
      ensureHttpStatus(loginResp, "POST /api/admin/auth/login");
      const loginData = ensureBusinessOk(loginResp.json, "POST /api/admin/auth/login");
      const bearer = `Bearer ${loginData.accessToken}`;

      const [meResp, dashboardResp, merchantsResp, projectsResp, ordersResp, paymentsResp, supportResp, scannerResp] =
        await Promise.all([
          requestJson("GET", "/api/admin/auth/me", { headers: { authorization: bearer } }),
          requestJson("GET", "/api/admin/dashboard/overview", { headers: { authorization: bearer } }),
          requestJson("GET", "/api/admin/merchants?page=1&pageSize=20", { headers: { authorization: bearer } }),
          requestJson("GET", "/api/admin/projects?page=1&pageSize=20", { headers: { authorization: bearer } }),
          requestJson("GET", "/api/admin/orders?page=1&pageSize=20", { headers: { authorization: bearer } }),
          requestJson("GET", "/api/admin/payments?page=1&pageSize=20", { headers: { authorization: bearer } }),
          requestJson("GET", "/api/admin/system/support", { headers: { authorization: bearer } }),
          requestJson("GET", "/api/admin/scanner/batches?page=1&pageSize=20", { headers: { authorization: bearer } }),
        ]);

      ensureHttpStatus(meResp, "GET /api/admin/auth/me");
      ensureHttpStatus(dashboardResp, "GET /api/admin/dashboard/overview");
      ensureHttpStatus(merchantsResp, "GET /api/admin/merchants");
      ensureHttpStatus(projectsResp, "GET /api/admin/projects");
      ensureHttpStatus(ordersResp, "GET /api/admin/orders");
      ensureHttpStatus(paymentsResp, "GET /api/admin/payments");
      ensureHttpStatus(supportResp, "GET /api/admin/system/support");
      ensureHttpStatus(scannerResp, "GET /api/admin/scanner/batches");

      ensureBusinessOk(meResp.json, "GET /api/admin/auth/me");
      ensureBusinessOk(dashboardResp.json, "GET /api/admin/dashboard/overview");
      ensureBusinessOk(merchantsResp.json, "GET /api/admin/merchants");
      ensureBusinessOk(projectsResp.json, "GET /api/admin/projects");
      ensureBusinessOk(ordersResp.json, "GET /api/admin/orders");
      ensureBusinessOk(paymentsResp.json, "GET /api/admin/payments");
      ensureBusinessOk(supportResp.json, "GET /api/admin/system/support");
      ensureBusinessOk(scannerResp.json, "GET /api/admin/scanner/batches");

      return { adminUsername };
    });
  } else {
    checks.push({
      label: "admin.auth-and-endpoints",
      status: "skipped",
      durationMs: 0,
      detail: "ADMIN_REGISTER_KEY is empty, admin tests skipped",
    });
  }

  const failed = checks.filter((item) => item.status === "failed");
  const passed = checks.filter((item) => item.status === "passed");
  const skipped = checks.filter((item) => item.status === "skipped");

  const report = {
    generatedAt: nowIso(),
    durationMs: Date.now() - suiteStartMs,
    apiBase: API_BASE,
    defaultScope: { chain, network },
    systemConfig,
    summary: {
      total: checks.length,
      passed: passed.length,
      failed: failed.length,
      skipped: skipped.length,
    },
    checks,
  };

  await writeFile(REPORT_JSON_PATH, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  const lines = [
    "# Backend Full Test Report",
    "",
    `- Generated At: ${report.generatedAt}`,
    `- Duration: ${report.durationMs}ms`,
    `- API Base: ${report.apiBase}`,
    `- Scope: ${chain}/${network || "(default)"}`,
    `- Summary: passed=${report.summary.passed}, failed=${report.summary.failed}, skipped=${report.summary.skipped}, total=${report.summary.total}`,
    "",
    "## Check Results",
    "",
    ...checks.map((item) => {
      if (item.status === "passed") {
        return `- [PASS] ${item.label} (${item.durationMs}ms)`;
      }
      if (item.status === "skipped") {
        return `- [SKIP] ${item.label}: ${item.detail}`;
      }
      return `- [FAIL] ${item.label}: ${item.error}`;
    }),
    "",
    `Raw JSON: ${path.relative(ROOT, REPORT_JSON_PATH)}`,
  ];
  await writeFile(REPORT_MD_PATH, `${lines.join("\n")}\n`, "utf8");

  if (failed.length > 0) {
    throw new Error(`backend suite failed (${failed.length} checks failed)`);
  }
}

(async () => {
  try {
    await runSuite();
    process.stdout.write("backend full suite passed\n");
  } finally {
    await stopService(scannerProc);
    await stopService(apiProc);
  }
})().catch((error) => {
  process.stderr.write(`${toErrorMessage(error)}\n`);
  process.exit(1);
});
