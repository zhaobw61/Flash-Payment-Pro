import { OrderModel, PaymentModel, ProjectModel, SettlementWithdrawalModel } from "../models/index.js";
import { createChainAdapter } from "../adapters/index.js";
import { listTokenOptions, resolveSupportedToken } from "./TokenService.js";
import { getChainNetworkConfig } from "./ChainConfigService.js";
import { ensureProjectOwnership } from "./ProjectService.js";
import { callSharedContractRead } from "./SharedContractReadService.js";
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
  return String(project?.contractAddress || "").trim();
}

function resolveMerchantWallet(merchant, project) {
  return String(project?.recipientAddress || merchant?.walletAddress || "").trim();
}

function normalizeTokenAddress(tokenOption, nativeTokenProfile) {
  const nativeAddress = String(nativeTokenProfile?.contractAddress || "").trim();
  const nativeCode = String(nativeTokenProfile?.code || "").trim().toUpperCase();
  if (!tokenOption) return nativeAddress;
  if (tokenOption.isNative || String(tokenOption.code || "").toUpperCase() === nativeCode) {
    return nativeAddress;
  }
  return String(tokenOption.contractAddress || "").trim();
}

function buildNativeTokenProfile(tokenOptions = [], networkConfig = null) {
  const nativeTokenOption = tokenOptions.find((item) => item.isNative);
  return {
    code: String(nativeTokenOption?.code || networkConfig?.nativeToken || "NATIVE").toUpperCase(),
    symbol: String(nativeTokenOption?.symbol || nativeTokenOption?.code || networkConfig?.nativeToken || "NATIVE").toUpperCase(),
    name: String(nativeTokenOption?.name || networkConfig?.nativeToken || "Native Token"),
    contractAddress: String(nativeTokenOption?.contractAddress || ""),
    decimals: Number(nativeTokenOption?.decimals ?? (networkConfig?.family === "tron" || networkConfig?.chain === "tron" ? 6 : 18)),
    icon: String(nativeTokenOption?.icon || ""),
  };
}

function normalizeEventAddressByChain(value, scope = {}) {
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
    return input;
  }
}

/**
 * 查询商户在共享合约中的可提现与手续费余额。
 * @param {object} input 查询参数。
 * @param {object} input.merchant 当前商户对象。
 * @param {string} [input.projectId] 项目ID（可选，空则按商户默认项目）。
 * @returns {Promise<object>}
 */
export async function getSettlementBalances({ merchant, projectId }) {
  const project = await resolveProjectContext(merchant.merchantId, projectId);
  const contractAddress = resolveContractAddress(project);
  if (!contractAddress) throw new Error("shared payment contract address is not configured");

  const merchantWallet = resolveMerchantWallet(merchant, project);
  if (!merchantWallet) throw new Error("merchant wallet address is missing");

  const tokenOptions = await listTokenOptions({
    includeInactive: false,
    chain: project?.chain,
    network: project?.network,
  });
  const networkConfig = project?.chain && project?.network
    ? await getChainNetworkConfig(project.chain, project.network, { includeInactive: true }).catch(() => null)
    : null;
  const native = buildNativeTokenProfile(tokenOptions, networkConfig);

  const nativeSummary = await callSharedContractRead({
    chain: project?.chain,
    network: project?.network,
    contractAddress,
    method: "getNativeSummary",
    args: [merchantWallet],
  });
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
      const tokenAddress = normalizeTokenAddress(token, native);
      const summary = await callSharedContractRead({
        chain: project?.chain,
        network: project?.network,
        contractAddress,
        method: "getTokenSummary",
        args: [merchantWallet, tokenAddress],
      });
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

/**
 * 创建提现记录（提交链上交易后由服务端登记）。
 * @param {object} input 入参。
 * @param {object} input.merchant 当前商户对象。
 * @param {object} input.payload 提现请求参数。
 * @returns {Promise<object>}
 */
export async function createSettlementWithdrawalRecord({ merchant, payload }) {
  const project = await resolveProjectContext(merchant.merchantId, payload.projectId);
  const contractAddress = resolveContractAddress(project);
  if (!contractAddress) throw new Error("shared payment contract address is not configured");

  const merchantWallet = resolveMerchantWallet(merchant, project);
  if (!merchantWallet) throw new Error("merchant wallet address is missing");

  const [tokenOptions, networkConfig] = await Promise.all([
    listTokenOptions({
      includeInactive: true,
      chain: project?.chain,
      network: project?.network,
    }),
    project?.chain && project?.network
      ? getChainNetworkConfig(project.chain, project.network, { includeInactive: true }).catch(() => null)
      : Promise.resolve(null),
  ]);
  const nativeTokenProfile = buildNativeTokenProfile(tokenOptions, networkConfig);

  const selectedToken = await resolveSupportedToken({
    token: payload.token,
    tokenAddress: payload.tokenAddress,
    chain: project?.chain,
    network: project?.network,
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
  const tokenAddress = normalizeTokenAddress(selectedToken, nativeTokenProfile);
  const toAddress = String(payload.toAddress || merchant.walletAddress || "").trim();
  if (!toAddress) throw new Error("toAddress is required");
  const txid = String(payload.txid || "").trim();
  if (!txid) {
    const err = new Error("txid is required");
    err.code = 3011;
    throw err;
  }

  const preview = await callSharedContractRead({
    chain: project?.chain,
    network: project?.network,
    contractAddress,
    method: "previewWithdraw",
    args: [merchantWallet, tokenAddress, amountSun],
  }).catch(() => null);
  const feeSun = stringifySun(tupleValue(preview, 1, "fee"));
  const netAmountSun = stringifySun(tupleValue(preview, 2, "netAmount"));

  const now = new Date().toISOString();
  const withdrawalId = newId("wd");
  await SettlementWithdrawalModel.create({
    withdrawalId,
    merchantId: merchant.merchantId,
    projectId: project?.projectId || "",
    chain: project?.chain || "",
    network: project?.network || "",
    walletAddress: merchantWallet,
    contractAddress,
    token: selectedToken.code,
    tokenAddress,
    tokenDecimals: Number(selectedToken.decimals || 0),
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
    chain: project?.chain || "",
    network: project?.network || "",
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

export async function upsertSettlementWithdrawalFromChainEvent({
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
  chain = "tron",
  network = "",
  family = "tron",
}) {
  const txid = String(txHash || "").trim();
  if (!merchantId || !txid) return null;

  const eventKey = `${txid}:${Number(eventIndex || 0)}`;
  const existedByEventKey = await SettlementWithdrawalModel.findOne({ eventKey }).lean().exec();
  if (existedByEventKey) return { inserted: false, updated: false, record: existedByEventKey };

  let selectedToken = null;
  try {
    selectedToken = await resolveSupportedToken({ tokenAddress, chain, network });
  } catch {
    selectedToken = null;
  }
  const normalizedTokenAddress = selectedToken?.contractAddress || String(tokenAddress || "").trim();
  const decimals = Number(selectedToken?.decimals || 6);
  const amountSun = stringifySun(grossAmountSun);
  const amount = sunToDisplay(amountSun, decimals);
  const walletAddress = normalizeEventAddressByChain(merchantAddress, { chain, network, family });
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
      chain: existingByTx.chain || chain,
      network: existingByTx.network || network,
      token: existingByTx.token || selectedToken?.code || "UNKNOWN",
      tokenAddress: existingByTx.tokenAddress || normalizedTokenAddress || "",
      tokenDecimals: existingByTx.tokenDecimals || decimals,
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
    chain,
    network,
    walletAddress,
    contractAddress: String(contractAddress || ""),
    token: selectedToken?.code || "UNKNOWN",
    tokenAddress: normalizedTokenAddress || "",
    tokenDecimals: decimals,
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

/**
 * upsertSettlementWithdrawalFromTronEvent 接口函数。
 * @param {any} payload
 * @returns {Promise<any>}
 */
export async function upsertSettlementWithdrawalFromTronEvent(payload) {
  return upsertSettlementWithdrawalFromChainEvent({
    ...payload,
    chain: payload.chain || "tron",
    network: payload.network || "",
    family: payload.family || "tron",
  });
}

/**
 * listSettlementWithdrawals 接口函数。
 * @param {any} filters
 * @param {any} merchantId
 * @returns {Promise<any>}
 */
export async function listSettlementWithdrawals(filters = {}, merchantId) {
  const query = { merchantId };
  if (filters.chain) query.chain = String(filters.chain).trim();
  if (filters.network) query.network = String(filters.network).trim();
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

/**
 * 获取日对账汇总。
 * @param {object} input 查询参数。
 * @param {string} input.merchantId 商户ID。
 * @param {string} [input.projectId] 项目ID。
 * @param {string} [input.chain] 链标识。
 * @param {string} [input.network] 网络标识。
 * @param {string} [input.dateFrom] 开始日期。
 * @param {string} [input.dateTo] 结束日期。
 * @returns {Promise<object>}
 */
export async function getDailyReconciliation({ merchantId, projectId, chain, network, dateFrom, dateTo }) {
  let scope = {
    chain: String(chain || "").trim(),
    network: String(network || "").trim(),
  };
  if ((!scope.chain || !scope.network) && projectId) {
    const project = await ProjectModel.findOne({ merchantId, projectId }).select({ chain: 1, network: 1 }).lean().exec();
    if (project) {
      scope = {
        chain: scope.chain || String(project.chain || "").trim(),
        network: scope.network || String(project.network || "").trim(),
      };
    }
  }

  const orderQuery = { merchantId };
  if (projectId) orderQuery.projectId = projectId;
  if (scope.chain) orderQuery.chain = scope.chain;
  if (scope.network) orderQuery.network = scope.network;
  const paymentQuery = { merchantId };
  if (projectId) paymentQuery.projectId = projectId;
  if (scope.chain) paymentQuery.chain = scope.chain;
  if (scope.network) paymentQuery.network = scope.network;

  const range = normalizeDateRange({ dateFrom, dateTo });
  if (range) {
    orderQuery.createdAt = range;
    paymentQuery.createdAt = range;
  }

  const [orders, payments] = await Promise.all([
    OrderModel.find(orderQuery)
      .select({ createdAt: 1, status: 1, chain: 1, network: 1 })
      .lean()
      .exec(),
    PaymentModel.find(paymentQuery)
      .select({ createdAt: 1, confirmedAt: 1, amount: 1, fee: 1, status: 1, token: 1, chain: 1, network: 1 })
      .lean()
      .exec(),
  ]);

  const [tokenOptions, networkConfig] = await Promise.all([
    listTokenOptions({ includeInactive: true, chain: scope.chain || undefined, network: scope.network || undefined }),
    scope.chain && scope.network ? getChainNetworkConfig(scope.chain, scope.network, { includeInactive: true }) : Promise.resolve(null),
  ]);
  const nativeTokenOption = tokenOptions.find((item) => item.isNative);
  const native = {
    code: String(nativeTokenOption?.code || networkConfig?.nativeToken || "NATIVE").toUpperCase(),
    contractAddress: String(nativeTokenOption?.contractAddress || ""),
    decimals: Number(nativeTokenOption?.decimals ?? (scope.chain === "tron" ? 6 : 18)),
  };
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
      || (native.contractAddress && tokenLower === String(native.contractAddress || "").toLowerCase())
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
  const scopeChainFallback = String(scope.chain || "").trim();
  const scopeNetworkFallback = String(scope.network || "").trim();

  const makeDayScopeKey = (day, chainValue, networkValue) =>
    `${day}::${String(chainValue || "").trim().toLowerCase()}::${String(networkValue || "").trim().toLowerCase()}`;

  const ensureDayOrder = (day, chainValue, networkValue) => {
    const chainText = String(chainValue || "").trim().toLowerCase() || scopeChainFallback || "-";
    const networkText = String(networkValue || "").trim().toLowerCase() || scopeNetworkFallback || "-";
    const key = makeDayScopeKey(day, chainText, networkText);
    if (!dayOrderMap.has(key)) {
      dayOrderMap.set(key, {
        date: day,
        chain: chainText,
        network: networkText,
        orderCount: 0,
        pendingOrderCount: 0,
      });
    }
    return dayOrderMap.get(key);
  };

  for (const order of orders) {
    const day = String(order.createdAt || "").slice(0, 10);
    if (!day) continue;
    const row = ensureDayOrder(day, order.chain, order.network);
    row.orderCount += 1;
    if (order.status === "pending") row.pendingOrderCount += 1;
  }

  const ensureDayToken = (day, chainValue, networkValue, tokenCode, decimals) => {
    const chainText = String(chainValue || "").trim().toLowerCase() || scopeChainFallback || "-";
    const networkText = String(networkValue || "").trim().toLowerCase() || scopeNetworkFallback || "-";
    const key = `${day}::${chainText}::${networkText}::${tokenCode}`;
    if (!dayTokenMap.has(key)) {
      dayTokenMap.set(key, {
        date: day,
        chain: chainText,
        network: networkText,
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
    const row = ensureDayToken(day, payment.chain, payment.network, tokenMeta.code, tokenMeta.decimals);
    if (payment.status === "confirmed") row.confirmedPaymentCount += 1;

    const gross = toBigIntSafe(row.grossAmountSun) + toBigIntSafe(payment.amount);
    const fee = toBigIntSafe(row.feeAmountSun) + toBigIntSafe(payment.fee);
    row.grossAmountSun = gross.toString();
    row.feeAmountSun = fee.toString();
    row.grossAmount = sunToDisplay(row.grossAmountSun, tokenMeta.decimals);
    row.feeAmount = sunToDisplay(row.feeAmountSun, tokenMeta.decimals);
  }

  for (const [, orderStats] of dayOrderMap.entries()) {
    const hasTokenRow = [...dayTokenMap.values()].some(
      (item) =>
        item.date === orderStats.date
        && String(item.chain || "") === String(orderStats.chain || "")
        && String(item.network || "") === String(orderStats.network || ""),
    );
    if (hasTokenRow) continue;
    ensureDayToken(
      orderStats.date,
      orderStats.chain,
      orderStats.network,
      native.code,
      Number(native.decimals || 6),
    );
  }

  const items = [...dayTokenMap.values()]
    .map((item) => ({
      ...item,
      token: item.token || native.code,
      orderCount: dayOrderMap.get(makeDayScopeKey(item.date, item.chain, item.network))?.orderCount || 0,
      pendingOrderCount: dayOrderMap.get(makeDayScopeKey(item.date, item.chain, item.network))?.pendingOrderCount || 0,
    }))
    .sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? -1 : 1;
      if (a.chain !== b.chain) return String(a.chain || "").localeCompare(String(b.chain || ""));
      if (a.network !== b.network) return String(a.network || "").localeCompare(String(b.network || ""));
      return String(a.token || "").localeCompare(String(b.token || ""));
    });
  const uniqueDays = new Set(items.map((item) => String(item.date || "").trim()).filter(Boolean));
  return {
    items,
    totalDays: uniqueDays.size,
  };
}
