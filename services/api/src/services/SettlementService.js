import { OrderModel, PaymentModel, ProjectModel, SettlementWithdrawalModel } from "../models/index.js";
import { env } from "../config/env.js";
import { loadTokenOptionsConfig } from "../config/tokenOptions.js";
import { listTokenOptions, resolveSupportedToken } from "./TokenService.js";
import { ensureProjectOwnership } from "./ProjectService.js";
import { callSharedRead } from "./TronContractService.js";
import { getTronWeb } from "../integrations/tron/tronClient.js";
import { parseDisplayAmount, toSun } from "../lib/AmountService.js";
import { newId } from "../utils/id.js";
import { normalizeDateRange, packPage, parsePagination } from "../utils/pagination.js";

function tupleValue(tuple, index, key) {
  if (Array.isArray(tuple)) return tuple[index];
  if (tuple && typeof tuple === "object" && key in tuple) return tuple[key];
  return "0";
}

function stringifySun(value) {
  if (value === null || value === undefined) return "0";
  return String(value);
}

function sunToDisplay(amountSun, decimals = 6) {
  const raw = String(amountSun || "0");
  const negative = raw.startsWith("-");
  const num = negative ? raw.slice(1) : raw;
  const padded = num.padStart(decimals + 1, "0");
  const whole = padded.slice(0, -decimals) || "0";
  const fracRaw = padded.slice(-decimals);
  const frac = fracRaw.replace(/0+$/, "");
  const display = frac ? `${whole}.${frac}` : whole;
  return negative ? `-${display}` : display;
}

async function resolveProjectContext(merchantId, projectId) {
  if (projectId) {
    const project = await ensureProjectOwnership(projectId, merchantId);
    if (project === null) {
      const err = new Error("project not found");
      err.code = 2001;
      throw err;
    }
    if (project === false) {
      const err = new Error("project is not owned by current merchant");
      err.code = 2004;
      throw err;
    }
    return project;
  }

  return ProjectModel.findOne({ merchantId }).sort({ updatedAt: -1, createdAt: -1 }).lean().exec();
}

function resolveContractAddress(project) {
  return String(project?.contractAddress || env.tronSharedContractAddress || "").trim();
}

function resolveMerchantWallet(merchant, project) {
  return String(project?.recipientAddress || merchant?.walletAddress || "").trim();
}

function normalizeTokenAddress(tokenOption) {
  const native = loadTokenOptionsConfig().nativeToken;
  if (!tokenOption) return native.contractAddress;
  if (tokenOption.isNative || String(tokenOption.code || "").toUpperCase() === native.code) {
    return native.contractAddress;
  }
  return String(tokenOption.contractAddress || "").trim();
}

function normalizeEventAddress(value) {
  const input = String(value || "").trim();
  if (!input) return "";
  try {
    if (input.startsWith("41") || input.startsWith("0x")) {
      return String(getTronWeb().address.fromHex(input));
    }
  } catch {
    // ignore conversion errors and fallback to raw input
  }
  return input;
}

export async function getSettlementBalances({ merchant, projectId }) {
  const project = await resolveProjectContext(merchant.merchantId, projectId);
  const contractAddress = resolveContractAddress(project);
  if (!contractAddress) throw new Error("tron shared contract address is not configured");

  const merchantWallet = resolveMerchantWallet(merchant, project);
  if (!merchantWallet) throw new Error("merchant wallet address is missing");

  const tokenOptions = await listTokenOptions({ includeInactive: false });
  const native = loadTokenOptionsConfig().nativeToken;

  const nativeSummary = await callSharedRead(contractAddress, "getNativeSummary", [merchantWallet]);
  const nativeRow = {
    code: native.code,
    symbol: native.symbol,
    name: native.name,
    isNative: true,
    contractAddress: native.contractAddress,
    decimals: native.decimals,
    icon: native.icon,
    merchantBalanceSun: stringifySun(tupleValue(nativeSummary, 0, "merchantNativeBalance")),
    ownerFeeBalanceSun: stringifySun(tupleValue(nativeSummary, 1, "ownerNativeFeeBalance")),
    totalContractBalanceSun: stringifySun(tupleValue(nativeSummary, 2, "totalNativeBalance")),
  };
  nativeRow.merchantBalance = sunToDisplay(nativeRow.merchantBalanceSun, native.decimals || 6);
  nativeRow.ownerFeeBalance = sunToDisplay(nativeRow.ownerFeeBalanceSun, native.decimals || 6);
  nativeRow.totalContractBalance = sunToDisplay(nativeRow.totalContractBalanceSun, native.decimals || 6);

  const otherTokens = tokenOptions.filter((item) => !item.isNative);
  const tokenRows = await Promise.all(
    otherTokens.map(async (token) => {
      const tokenAddress = normalizeTokenAddress(token);
      const summary = await callSharedRead(contractAddress, "getTokenSummary", [merchantWallet, tokenAddress]);
      const merchantBalanceSun = stringifySun(tupleValue(summary, 0, "merchantTokenBalance"));
      const ownerFeeBalanceSun = stringifySun(tupleValue(summary, 1, "ownerTokenFeeBalance"));
      const totalContractBalanceSun = stringifySun(tupleValue(summary, 2, "totalTokenBalance"));
      return {
        code: token.code,
        symbol: token.symbol,
        name: token.name,
        isNative: false,
        contractAddress: tokenAddress,
        decimals: Number(token.decimals || 6),
        icon: token.icon || "",
        merchantBalanceSun,
        ownerFeeBalanceSun,
        totalContractBalanceSun,
        merchantBalance: sunToDisplay(merchantBalanceSun, Number(token.decimals || 6)),
        ownerFeeBalance: sunToDisplay(ownerFeeBalanceSun, Number(token.decimals || 6)),
        totalContractBalance: sunToDisplay(totalContractBalanceSun, Number(token.decimals || 6)),
      };
    }),
  );

  return {
    projectId: project?.projectId || "",
    merchantWallet,
    contractAddress,
    items: [nativeRow, ...tokenRows],
  };
}

export async function createSettlementWithdrawalRecord({ merchant, payload }) {
  const project = await resolveProjectContext(merchant.merchantId, payload.projectId);
  const contractAddress = resolveContractAddress(project);
  if (!contractAddress) throw new Error("tron shared contract address is not configured");

  const merchantWallet = resolveMerchantWallet(merchant, project);
  if (!merchantWallet) throw new Error("merchant wallet address is missing");

  const selectedToken = await resolveSupportedToken({
    token: payload.token,
    tokenAddress: payload.tokenAddress,
  });
  const amount = payload.amount ? parseDisplayAmount(payload.amount, selectedToken.decimals) : null;
  const amountSun = payload.amountSun
    ? String(payload.amountSun)
    : payload.amount
      ? toSun(payload.amount, selectedToken.decimals)
      : null;
  if (!amount || !amountSun) {
    const err = new Error("invalid amount");
    err.code = 3006;
    throw err;
  }
  const tokenAddress = normalizeTokenAddress(selectedToken);
  const toAddress = String(payload.toAddress || merchant.walletAddress || "").trim();
  if (!toAddress) throw new Error("toAddress is required");
  const txid = String(payload.txid || "").trim();
  if (!txid) {
    const err = new Error("txid is required");
    err.code = 3011;
    throw err;
  }

  const preview = await callSharedRead(contractAddress, "previewWithdraw", [merchantWallet, tokenAddress, amountSun]).catch(
    () => null,
  );
  const feeSun = stringifySun(tupleValue(preview, 1, "fee"));
  const netAmountSun = stringifySun(tupleValue(preview, 2, "netAmount"));

  const now = new Date().toISOString();
  const withdrawalId = newId("wd");
  await SettlementWithdrawalModel.create({
    withdrawalId,
    merchantId: merchant.merchantId,
    projectId: project?.projectId || "",
    walletAddress: merchantWallet,
    contractAddress,
    token: selectedToken.code,
    tokenAddress,
    amount,
    amountSun,
    toAddress,
    status: String(payload.status || "submitted"),
    txid,
    source: "api",
    createdAt: now,
    updatedAt: now,
    finishedAt: now,
  });

  return {
    withdrawalId,
    status: String(payload.status || "submitted"),
    txid,
    projectId: project?.projectId || "",
    token: selectedToken.code,
    tokenAddress,
    amount,
    amountSun,
    feeSun,
    fee: sunToDisplay(feeSun, Number(selectedToken.decimals || 6)),
    netAmountSun,
    netAmount: sunToDisplay(netAmountSun, Number(selectedToken.decimals || 6)),
    toAddress,
    contractAddress,
  };
}

export async function upsertSettlementWithdrawalFromTronEvent({
  merchantId,
  contractAddress,
  txHash,
  eventIndex,
  merchantAddress,
  tokenAddress,
  grossAmountSun,
  feeSun,
  netAmountSun,
  blockTimestamp,
}) {
  const txid = String(txHash || "").trim();
  if (!merchantId || !txid) return null;

  const eventKey = `${txid}:${Number(eventIndex || 0)}`;
  const existedByEventKey = await SettlementWithdrawalModel.findOne({ eventKey }).lean().exec();
  if (existedByEventKey) return { inserted: false, updated: false, record: existedByEventKey };

  let selectedToken = null;
  try {
    selectedToken = await resolveSupportedToken({ tokenAddress });
  } catch {
    selectedToken = null;
  }
  const normalizedTokenAddress = normalizeTokenAddress(selectedToken || { contractAddress: tokenAddress, isNative: false });
  const decimals = Number(selectedToken?.decimals || 6);
  const amountSun = stringifySun(grossAmountSun);
  const amount = sunToDisplay(amountSun, decimals);
  const walletAddress = normalizeEventAddress(merchantAddress);
  const now = new Date().toISOString();
  const timestamp = blockTimestamp ? new Date(Number(blockTimestamp)).toISOString() : now;

  const existingByTx = await SettlementWithdrawalModel.findOne({ merchantId, txid }).lean().exec();
  if (existingByTx) {
    const next = {
      ...existingByTx,
      status: "confirmed",
      eventKey,
      source: existingByTx.source || "scanner",
      updatedAt: now,
      finishedAt: timestamp,
      errorMessage: "",
      walletAddress: existingByTx.walletAddress || walletAddress,
      contractAddress: existingByTx.contractAddress || contractAddress || "",
      token: existingByTx.token || selectedToken?.code || "UNKNOWN",
      tokenAddress: existingByTx.tokenAddress || normalizedTokenAddress || "",
      amount: existingByTx.amount || amount,
      amountSun: existingByTx.amountSun || amountSun,
    };
    await SettlementWithdrawalModel.updateOne({ withdrawalId: existingByTx.withdrawalId }, { $set: next }).exec();
    return { inserted: false, updated: true, record: next };
  }

  const record = {
    withdrawalId: newId("wd"),
    merchantId,
    projectId: "",
    walletAddress,
    contractAddress: String(contractAddress || ""),
    token: selectedToken?.code || "UNKNOWN",
    tokenAddress: normalizedTokenAddress || "",
    amount,
    amountSun,
    toAddress: walletAddress,
    status: "confirmed",
    txid,
    eventKey,
    source: "scanner",
    errorMessage: "",
    createdAt: timestamp,
    updatedAt: now,
    finishedAt: timestamp,
  };
  await SettlementWithdrawalModel.create(record);
  return { inserted: true, updated: false, record };
}

export async function listSettlementWithdrawals(filters = {}, merchantId) {
  const query = { merchantId };
  if (filters.projectId) query.projectId = filters.projectId;
  if (filters.status) query.status = filters.status;
  if (filters.token) query.token = String(filters.token).toUpperCase();
  if (filters.source) query.source = String(filters.source).trim();
  if (filters.txid) query.txid = String(filters.txid).trim();
  if (filters.toAddress) query.toAddress = String(filters.toAddress).trim();
  const createdAtRange = normalizeDateRange(filters);
  if (createdAtRange) query.createdAt = createdAtRange;

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 200 });
  const [items, total] = await Promise.all([
    SettlementWithdrawalModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    SettlementWithdrawalModel.countDocuments(query).exec(),
  ]);
  return packPage(items, total, page, pageSize);
}

export async function getDailyReconciliation({ merchantId, projectId, dateFrom, dateTo }) {
  const orderQuery = { merchantId };
  if (projectId) orderQuery.projectId = projectId;
  const paymentQuery = { merchantId };
  if (projectId) paymentQuery.projectId = projectId;

  const range = normalizeDateRange({ dateFrom, dateTo });
  if (range) {
    orderQuery.createdAt = range;
    paymentQuery.createdAt = range;
  }

  const [orders, payments] = await Promise.all([
    OrderModel.find(orderQuery)
      .select({ createdAt: 1, status: 1 })
      .lean()
      .exec(),
    PaymentModel.find(paymentQuery)
      .select({ createdAt: 1, confirmedAt: 1, amount: 1, fee: 1, status: 1, token: 1 })
      .lean()
      .exec(),
  ]);

  const tokenOptions = await listTokenOptions({ includeInactive: true });
  const native = loadTokenOptionsConfig().nativeToken;
  const tokenByCode = new Map(tokenOptions.map((item) => [String(item.code || "").toUpperCase(), item]));
  const tokenByAddress = new Map(
    tokenOptions
      .map((item) => [String(item.contractAddress || "").trim().toLowerCase(), item])
      .filter(([address]) => Boolean(address)),
  );

  function resolveTokenMeta(rawToken) {
    const tokenRaw = String(rawToken || "").trim();
    const tokenUpper = tokenRaw.toUpperCase();
    const tokenLower = tokenRaw.toLowerCase();
    if (
      !tokenRaw
      || tokenUpper === native.code
      || tokenLower === "0x0000000000000000000000000000000000000000"
      || tokenLower === "410000000000000000000000000000000000000000"
      || tokenLower === String(native.contractAddress || "").toLowerCase()
    ) {
      return {
        code: native.code,
        decimals: Number(native.decimals || 6),
      };
    }
    const byCode = tokenByCode.get(tokenUpper);
    if (byCode) return { code: String(byCode.code || tokenUpper), decimals: Number(byCode.decimals || 6) };
    const byAddress = tokenByAddress.get(tokenLower);
    if (byAddress) return { code: String(byAddress.code || tokenUpper), decimals: Number(byAddress.decimals || 6) };
    return { code: tokenRaw, decimals: 6 };
  }

  function toBigIntSafe(value) {
    const text = String(value || "0").trim();
    if (!/^\d+$/.test(text)) return 0n;
    return BigInt(text);
  }

  const dayOrderMap = new Map();
  const dayTokenMap = new Map();
  const ensureDayOrder = (day) => {
    if (!dayOrderMap.has(day)) {
      dayOrderMap.set(day, {
        orderCount: 0,
        pendingOrderCount: 0,
      });
    }
    return dayOrderMap.get(day);
  };

  for (const order of orders) {
    const day = String(order.createdAt || "").slice(0, 10);
    if (!day) continue;
    const row = ensureDayOrder(day);
    row.orderCount += 1;
    if (order.status === "pending") row.pendingOrderCount += 1;
  }

  const ensureDayToken = (day, tokenCode, decimals) => {
    const key = `${day}::${tokenCode}`;
    if (!dayTokenMap.has(key)) {
      dayTokenMap.set(key, {
        date: day,
        token: tokenCode,
        decimals,
        confirmedPaymentCount: 0,
        grossAmountSun: "0",
        feeAmountSun: "0",
        grossAmount: "0",
        feeAmount: "0",
      });
    }
    return dayTokenMap.get(key);
  };

  for (const payment of payments) {
    const day = String(payment.confirmedAt || payment.createdAt || "").slice(0, 10);
    if (!day) continue;
    const tokenMeta = resolveTokenMeta(payment.token);
    const row = ensureDayToken(day, tokenMeta.code, tokenMeta.decimals);
    if (payment.status === "confirmed") row.confirmedPaymentCount += 1;

    const gross = toBigIntSafe(row.grossAmountSun) + toBigIntSafe(payment.amount);
    const fee = toBigIntSafe(row.feeAmountSun) + toBigIntSafe(payment.fee);
    row.grossAmountSun = gross.toString();
    row.feeAmountSun = fee.toString();
    row.grossAmount = sunToDisplay(row.grossAmountSun, tokenMeta.decimals);
    row.feeAmount = sunToDisplay(row.feeAmountSun, tokenMeta.decimals);
  }

  for (const [day, orderStats] of dayOrderMap.entries()) {
    const hasTokenRow = [...dayTokenMap.values()].some((item) => item.date === day);
    if (hasTokenRow) continue;
    ensureDayToken(day, native.code, Number(native.decimals || 6));
  }

  const items = [...dayTokenMap.values()]
    .map((item) => ({
      ...item,
      token: item.token || native.code,
      orderCount: dayOrderMap.get(item.date)?.orderCount || 0,
      pendingOrderCount: dayOrderMap.get(item.date)?.pendingOrderCount || 0,
    }))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? -1 : 1;
      return String(a.token || "").localeCompare(String(b.token || ""));
    });
  return {
    items,
    totalDays: items.length,
  };
}
