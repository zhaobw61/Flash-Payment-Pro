import { PaymentModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { normalizeDateRange, packPage, parsePagination } from "../utils/pagination.js";
import { createChainAdapter } from "../adapters/index.js";
import { resolveSupportedToken } from "./TokenService.js";

const TOKEN_CACHE_TTL_MS = 5 * 60 * 1000;
const TOKEN_CACHE_MAX_SIZE = 500;
const tokenResolutionCache = new Map();

function pruneTokenResolutionCache() {
  const now = Date.now();
  for (const [key, entry] of tokenResolutionCache.entries()) {
    if (!entry || entry.expiresAt <= now) {
      tokenResolutionCache.delete(key);
    }
  }
  if (tokenResolutionCache.size <= TOKEN_CACHE_MAX_SIZE) return;
  const overflow = tokenResolutionCache.size - TOKEN_CACHE_MAX_SIZE;
  const keys = [...tokenResolutionCache.keys()];
  for (let index = 0; index < overflow; index += 1) {
    tokenResolutionCache.delete(keys[index]);
  }
}

function getTronAddressAdapter() {
  try {
    return createChainAdapter({ chain: "tron", family: "tron" });
  } catch {
    return null;
  }
}

function getEvmAddressAdapter() {
  try {
    return createChainAdapter({ chain: "eth", family: "evm" });
  } catch {
    return null;
  }
}

function normalizeAddress(value) {
  const input = String(value || "").trim();
  if (!input) return "";
  try {
    const tronAdapter = getTronAddressAdapter();
    if (!tronAdapter) return input;
    return tronAdapter.normalizeAddress(input);
  } catch {
    // ignore
  }
  return input;
}

function normalizeAddressByChain(value, scope = {}) {
  const input = String(value || "").trim();
  if (!input) return "";
  try {
    const adapter = createChainAdapter({
      chain: scope.chain,
      network: scope.network,
      family: scope.family || scope.chain,
    });
    return adapter.normalizeAddress(input);
  } catch {
    return normalizeAddress(input);
  }
}

/**
 * buildAddressCandidates 接口函数。
 * @param {any} value
 * @returns {any}
 */
export function buildAddressCandidates(value) {
  const input = String(value || "").trim();
  if (!input) return [];
  const candidates = new Set([input, input.toLowerCase()]);
  const tronAdapter = getTronAddressAdapter();
  const evmAdapter = getEvmAddressAdapter();
  try {
    if (tronAdapter) {
      const base58 = tronAdapter.normalizeAddress(input);
      if (base58) {
        candidates.add(base58);
        candidates.add(base58.toLowerCase());
      }

      if (typeof tronAdapter.toHexAddress === "function") {
        const tronHex = String(tronAdapter.toHexAddress(base58 || input) || "").trim();
        if (tronHex) {
          candidates.add(tronHex);
          candidates.add(tronHex.toLowerCase());
          if (tronHex.startsWith("41")) {
            const evmHex = `0x${tronHex.slice(2)}`;
            candidates.add(evmHex);
            candidates.add(evmHex.toLowerCase());
          }
        }
      }
    }

    if (input.startsWith("41")) {
      const evmHex = `0x${input.slice(2)}`;
      candidates.add(evmHex);
      candidates.add(evmHex.toLowerCase());
    } else if (input.startsWith("0x") && input.length >= 42) {
      const tronHex = `41${input.slice(2)}`;
      candidates.add(tronHex);
      candidates.add(tronHex.toLowerCase());
      if (tronAdapter) {
        const base58 = tronAdapter.normalizeAddress(tronHex);
        if (base58) {
          candidates.add(base58);
          candidates.add(base58.toLowerCase());
        }
      }
    }
  } catch {
    // ignore
  }
  try {
    const evmAddress = String(evmAdapter?.normalizeAddress(input) || "").trim();
    if (evmAddress) {
      candidates.add(evmAddress);
      candidates.add(evmAddress.toLowerCase());
    }
  } catch {
    // ignore
  }
  return [...candidates].filter(Boolean);
}

async function getResolvedTokenCacheEntry(value, scope = {}) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  pruneTokenResolutionCache();
  const key = `${String(scope.chain || "").trim().toLowerCase()}::${String(scope.network || "").trim().toLowerCase()}::${raw.toLowerCase()}`;
  const cached = tokenResolutionCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  try {
    const token = await resolveSupportedToken({ token: raw, tokenAddress: raw, chain: scope.chain, network: scope.network });
    const value = {
      code: String(token.code || raw).trim().toUpperCase(),
      contractAddress: String(token.contractAddress || "").trim(),
    };
    tokenResolutionCache.set(key, {
      expiresAt: Date.now() + TOKEN_CACHE_TTL_MS,
      value,
    });
    return value;
  } catch {
    const fallback = {
      code: raw,
      contractAddress: raw,
    };
    tokenResolutionCache.set(key, {
      expiresAt: Date.now() + TOKEN_CACHE_TTL_MS,
      value: fallback,
    });
    return fallback;
  }
}

async function normalizeStoredToken(value, scope = {}) {
  const resolved = await getResolvedTokenCacheEntry(value, scope);
  return resolved?.code || "";
}

/**
 * buildTokenCandidates 接口函数。
 * @param {any} value
 * @param {any} scope
 * @returns {Promise<any>}
 */
export async function buildTokenCandidates(value, scope = {}) {
  const raw = String(value || "").trim();
  if (!raw) return [];
  const candidates = new Set([raw, raw.toLowerCase(), raw.toUpperCase()]);
  const resolved = await getResolvedTokenCacheEntry(raw, scope);
  if (resolved?.code) {
    candidates.add(resolved.code);
    candidates.add(resolved.code.toUpperCase());
    candidates.add(resolved.code.toLowerCase());
  }
  for (const item of buildAddressCandidates(resolved?.contractAddress || raw)) {
    candidates.add(item);
    candidates.add(item.toLowerCase());
  }
  return [...candidates].filter(Boolean);
}

/**
 * 查询支付记录列表。
 * @param {object} filters 过滤条件。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object[]>}
 */
export async function listPayments(filters = {}, merchantId) {
  const query = { merchantId };
  if (filters.chain) query.chain = String(filters.chain).trim();
  if (filters.network) query.network = String(filters.network).trim();
  if (filters.projectId) query.projectId = filters.projectId;
  if (filters.txHash) query.txHash = filters.txHash;
  if (filters.status) query.status = filters.status;
  if (filters.token) query.token = { $in: await buildTokenCandidates(filters.token, filters) };
  if (filters.orderId) query.orderId = String(filters.orderId).trim();
  if (filters.merchantOrderNo) query.merchantOrderNo = String(filters.merchantOrderNo).trim();
  if (filters.payer) {
    query.payerKey = { $in: buildAddressCandidates(filters.payer).map((item) => item.toLowerCase()) };
  }
  if (filters.recipient) {
    query.recipient = { $in: buildAddressCandidates(filters.recipient) };
  }
  const createdAtRange = normalizeDateRange(filters);
  if (createdAtRange) query.createdAt = createdAtRange;

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 200 });
  const [items, total] = await Promise.all([
    PaymentModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    PaymentModel.countDocuments(query).exec(),
  ]);
  return packPage(items, total, page, pageSize);
}

/**
 * 按支付ID查询支付记录。
 * @param {string} paymentId 支付ID。
 * @returns {Promise<object|null>}
 */
export async function getPayment(paymentId) {
  return PaymentModel.findOne({ paymentId }).lean().exec();
}

/**
 * 查询订单最新支付记录。
 * @param {string} orderId 订单ID。
 * @returns {Promise<object|null>}
 */
export async function getLatestPaymentByOrderId(orderId) {
  return PaymentModel.findOne({ orderId }).sort({ confirmedAt: -1, createdAt: -1 }).lean().exec();
}

/**
 * 根据链上事件幂等写入支付记录。
 * @param {object} payload 链上事件映射参数。
 * @returns {Promise<object|null>}
 */
export async function upsertPaymentFromChainEvent(payload) {
  const txHash = String(payload.txHash || "");
  const eventIndexRaw = payload.eventIndex ?? 0;
  const eventIndex = Number(eventIndexRaw);
  const normalizedEventIndex = Number.isFinite(eventIndex) ? eventIndex : 0;
  const eventKey = `${txHash}:${normalizedEventIndex}`;

  if (!txHash) return null;

  const scope = {
    chain: String(payload.chain || "").trim(),
    network: String(payload.network || ""),
    family: String(payload.family || payload.chain || "").trim(),
  };
  if (!scope.chain) {
    throw new Error("chain is required for payment event persistence");
  }
  if (!scope.family) scope.family = scope.chain;
  const normalizedPayer = normalizeAddressByChain(payload.payer, scope);
  const normalizedRecipient = normalizeAddressByChain(payload.recipient, scope);
  const normalizedToken = await normalizeStoredToken(payload.token, scope);
  const payment = {
    paymentId: newId("pay"),
    eventKey,
    merchantId: payload.merchantId,
    orderId: payload.orderId,
    merchantOrderNo: String(payload.merchantOrderNo || ""),
    projectId: payload.projectId,
    chain: scope.chain,
    network: scope.network,
    txHash,
    blockNumber: payload.blockNumber ?? 0,
    confirmations: payload.confirmations ?? 0,
    fee: payload.fee ?? "0",
    amount: payload.amount ?? "0",
    token: normalizedToken,
    tokenAddress: String(payload.tokenAddress || payload.token || ""),
    tokenDecimals: Number(payload.tokenDecimals || 0),
    payer: normalizedPayer,
    payerKey: normalizedPayer.toLowerCase(),
    recipient: normalizedRecipient,
    status: payload.status || "confirmed",
    createdAt: new Date().toISOString(),
    confirmedAt: new Date().toISOString(),
    rawEvent: payload.rawEvent || null,
  };

  try {
    await PaymentModel.create(payment);
    return payment;
  } catch (error) {
    if (error?.code === 11000) {
      return null;
    }
    throw error;
  }
}

/**
 * upsertPaymentFromTronEvent 接口函数。
 * @param {any} payload
 * @returns {Promise<any>}
 */
export async function upsertPaymentFromTronEvent(payload) {
  return upsertPaymentFromChainEvent({
    ...payload,
    chain: payload.chain || "tron",
    family: payload.family || "tron",
  });
}

/**
 * listPublicPaymentsByPayer 接口函数。
 * @param {any} filters
 * @returns {Promise<any>}
 */
export async function listPublicPaymentsByPayer(filters = {}) {
  const payer = String(filters.payer || "").trim();
  if (!payer) return packPage([], 0, 1, 20);

  const payerCandidates = buildAddressCandidates(payer);
  const query = {
    $or: [
      { payerKey: { $in: payerCandidates.map((item) => item.toLowerCase()) } },
      { payer: { $in: payerCandidates } },
      { "rawEvent.result.result.payer": { $in: payerCandidates } },
      { "rawEvent.result.payer": { $in: payerCandidates } },
    ],
  };

  if (filters.chain) query.chain = String(filters.chain).trim();
  if (filters.network) query.network = String(filters.network).trim();
  if (filters.projectId) query.projectId = String(filters.projectId).trim();
  if (filters.status) query.status = String(filters.status).trim();
  if (filters.token) query.token = { $in: await buildTokenCandidates(filters.token, filters) };
  if (filters.txHash) query.txHash = String(filters.txHash).trim();

  const createdAtRange = normalizeDateRange(filters);
  if (createdAtRange) query.createdAt = createdAtRange;

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 50 });
  const [items, total] = await Promise.all([
    PaymentModel.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .select({
        paymentId: 1,
        orderId: 1,
        merchantOrderNo: 1,
        projectId: 1,
        txHash: 1,
        amount: 1,
        fee: 1,
        token: 1,
        payer: 1,
        recipient: 1,
        status: 1,
        createdAt: 1,
        confirmedAt: 1,
        rawEvent: 1,
      })
      .lean()
      .exec(),
    PaymentModel.countDocuments(query).exec(),
  ]);

  const tokenMap = new Map();
  const tokenInputs = [...new Set(
    (items || []).map((item) => {
      const rawResult = item?.rawEvent?.result || {};
      return String(item?.token || rawResult?.result?.token || rawResult?.token || "").trim();
    }).filter(Boolean),
  )];
  await Promise.all(
    tokenInputs.map(async (tokenValue) => {
      const sourceItem = (items || []).find((item) => {
        const rawResult = item?.rawEvent?.result || {};
        const currentToken = String(item?.token || rawResult?.result?.token || rawResult?.token || "").trim();
        return currentToken === tokenValue;
      });
      tokenMap.set(
        tokenValue,
        await normalizeStoredToken(tokenValue, {
          chain: sourceItem?.chain,
          network: sourceItem?.network,
          family: sourceItem?.chain,
        }),
      );
    }),
  );

  const normalizedItems = (items || []).map((item) => {
    const rawResult = item?.rawEvent?.result || {};
    const scope = {
      chain: String(item?.chain || filters.chain || "").trim(),
      network: String(item?.network || filters.network || "").trim(),
      family: String(item?.chain || filters.chain || "").trim(),
    };
    const fallbackPayer = normalizeAddressByChain(rawResult?.result?.payer || rawResult?.payer || "", scope);
    const fallbackRecipient = normalizeAddressByChain(rawResult?.result?.recipient || rawResult?.recipient || "", scope);
    const fallbackToken = String(rawResult?.result?.token || rawResult?.token || "").trim();
    const tokenKey = String(item?.token || fallbackToken || "").trim();
    return {
      ...item,
      payer: normalizeAddressByChain(item?.payer || fallbackPayer || "", scope),
      recipient: normalizeAddressByChain(item?.recipient || fallbackRecipient || "", scope),
      token: tokenMap.get(tokenKey) || tokenKey,
    };
  });

  return packPage(normalizedItems, total, page, pageSize);
}

