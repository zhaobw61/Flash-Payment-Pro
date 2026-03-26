import { ok, fail } from "../utils/response.js";
import {
  buildPayParams,
  createFixedPriceLink,
  createFlexiblePriceLink,
  disablePaymentLink,
  enablePaymentLink,
  getPaymentLink,
  listPaymentLinks,
  updatePaymentLink,
} from "../services/PaymentLinkService.js";
import {
  ensureProjectOwnership,
  ensureProjectScopeActive,
  getProjectsByIds,
} from "../services/ProjectService.js";
import { parseDisplayAmount, toSun } from "../lib/AmountService.js";
import { listTokenOptions, resolveSupportedToken } from "../services/TokenService.js";
import { createOrder, validateSerialNo } from "../services/OrderService.js";
import { signProjectPaymentRequest } from "../lib/SignatureService.js";
import { buildPayUrl } from "../lib/UrlBuilder.js";
import { getPlatformSupportSettings } from "../services/SystemSettingService.js";

function normalizeLinkMode(mode) {
  const normalized = String(mode || "").trim().toLowerCase();
  if (["flexible", "custom", "open"].includes(normalized)) return "flexible";
  return "fixed";
}

function normalizeProjectIds(primaryProjectId, projectIds = []) {
  const values = new Set();
  const primary = String(primaryProjectId || "").trim();
  if (primary) values.add(primary);
  if (Array.isArray(projectIds)) {
    for (const item of projectIds) {
      const value = String(item || "").trim();
      if (value) values.add(value);
    }
  }
  return [...values];
}

function createBizError(code, message) {
  const err = new Error(message);
  err.bizCode = code;
  return err;
}

function matchChainNetwork(project, chain, network) {
  const projectChain = String(project?.chain || "").trim().toLowerCase();
  const projectNetwork = String(project?.network || "").trim().toLowerCase();
  const targetChain = String(chain || "").trim().toLowerCase();
  const targetNetwork = String(network || "").trim().toLowerCase();
  if (!targetChain || projectChain !== targetChain) return false;
  if (targetNetwork && projectNetwork !== targetNetwork) return false;
  return true;
}

function normalizeTokenOption(item = {}) {
  return {
    code: String(item.code || "").trim(),
    symbol: String(item.symbol || item.code || "").trim(),
    name: String(item.name || item.symbol || item.code || "").trim(),
    contractAddress: String(item.contractAddress || "").trim(),
    decimals: Number(item.decimals || 0),
    isNative: Boolean(item.isNative),
  };
}

async function ensureOwnedActiveProject(projectId, merchantId) {
  const owned = await ensureProjectOwnership(projectId, merchantId);
  if (owned === null) throw createBizError(2001, `project not found: ${projectId}`);
  if (owned === false) throw createBizError(2004, `project is not owned by current merchant: ${projectId}`);
  if (owned.status !== "active") throw createBizError(2002, `project disabled: ${projectId}`);
  try {
    await ensureProjectScopeActive(owned);
  } catch (scopeError) {
    throw createBizError(2002, scopeError?.message || "project chain/network disabled");
  }
  return owned;
}

async function ensureOwnedActiveProjects(projectIds, merchantId) {
  const result = [];
  for (const projectId of projectIds) {
    result.push(await ensureOwnedActiveProject(projectId, merchantId));
  }
  return result;
}

async function resolveActiveProjectsForLink(link) {
  const projectIds = normalizeProjectIds(link.projectId, link.projectIds);
  const projects = await getProjectsByIds(projectIds);
  const projectById = new Map(projects.map((item) => [item.projectId, item]));
  const activeProjects = [];
  for (const projectId of projectIds) {
    const project = projectById.get(projectId);
    if (!project) continue;
    if (project.merchantId !== link.merchantId || project.status !== "active") continue;
    try {
      await ensureProjectScopeActive(project);
      activeProjects.push(project);
    } catch {
      // 过滤被禁用链路项目，避免对外暴露不可支付选项。
    }
  }
  return activeProjects;
}

async function buildFlexibleProjectOptions(projects = []) {
  const options = [];
  for (const project of projects) {
    const tokenOptions = await listTokenOptions({
      includeInactive: false,
      chain: project.chain,
      network: project.network,
    });
    options.push({
      projectId: project.projectId,
      name: project.name || "",
      chain: project.chain,
      network: project.network,
      tokenOptions: tokenOptions.map(normalizeTokenOption),
    });
  }
  return options;
}

function selectProjectForFlexibleLink(projects, payload = {}, defaultProjectId = "") {
  const targetProjectId = String(payload.projectId || "").trim();
  if (targetProjectId) {
    const project = projects.find((item) => item.projectId === targetProjectId);
    if (project) return project;
  }

  const chain = String(payload.chain || "").trim();
  const network = String(payload.network || "").trim();
  if (chain) {
    const project = projects.find((item) => matchChainNetwork(item, chain, network));
    if (project) return project;
  }

  const defaultProject = projects.find((item) => item.projectId === defaultProjectId);
  return defaultProject || projects[0] || null;
}

async function buildLinkPaymentResult({
  flowMode,
  link,
  project,
  order,
  selectedToken,
}) {
  const payParams = await buildPayParams(project, {
    amount: order.amount,
    amountSun: order.amountSun,
    displayAmount: order.amount,
    merchantOrderNo: order.merchantOrderNo,
    token: selectedToken.code,
    tokenAddress: selectedToken.contractAddress,
    tokenDecimals: selectedToken.decimals,
    recipient: link.recipient || project.recipientAddress,
    redirect: order.redirect,
    brand: link.brand || project.brandName,
    lang: link.lang || "zh",
    inWallet: Boolean(link.inWallet),
  });
  const signature = await signProjectPaymentRequest(project, payParams);
  const platformSupport = await getPlatformSupportSettings();
  const paymentRequest = {
    projectId: payParams.projectId,
    recipient: payParams.recipient,
    token: payParams.token,
    amount: payParams.amount,
    serialNo: payParams.serialNo,
    deadline: payParams.deadline,
  };
  const paymentUrl = buildPayUrl({
    ...payParams,
    signature,
    fixedLinkId: link.paymentLinkId,
    flow: flowMode,
    merchantSupportEmail: project.supportEmail || "",
    merchantSupportTelegram: project.supportTelegram || "",
    platformSupportEmail: platformSupport.supportEmail || "",
    platformSupportTelegram: platformSupport.supportTelegram || "",
  });

  return {
    mode: flowMode,
    orderId: order.orderId,
    merchantOrderNo: order.merchantOrderNo,
    projectId: order.projectId,
    chain: order.chain,
    network: order.network,
    token: order.token,
    tokenAddress: order.tokenAddress,
    tokenDecimals: order.tokenDecimals,
    amount: order.amount,
    amountSun: order.amountSun,
    paymentRequest,
    payParams,
    signature,
    paymentUrl,
    fixedLinkId: link.paymentLinkId,
    checkoutUrl: link.checkoutUrl,
    merchantSupport: {
      email: String(project.supportEmail || ""),
      telegram: String(project.supportTelegram || ""),
    },
    platformSupport,
  };
}

function newLinkSerialNo(paymentLinkId, prefix = "FL") {
  const random = Math.floor(Math.random() * 100000);
  return `${prefix}-${paymentLinkId}-${Date.now()}-${random}`;
}

async function createUniqueLinkSerialNo(projectId, paymentLinkId, prefix) {
  for (let i = 0; i < 5; i += 1) {
    const serialNo = newLinkSerialNo(paymentLinkId, prefix);
    if (await validateSerialNo(projectId, serialNo)) return serialNo;
  }
  throw new Error("failed to allocate serialNo for payment link order");
}

/**
 * postPaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postPaymentLink(req, res) {
  const payload = req.body || {};
  const mode = normalizeLinkMode(payload.mode);
  if (!payload.projectId || !payload.name || (mode === "fixed" && !payload.amount)) {
    return fail(res, 3004, "projectId/name are required, fixed mode requires amount");
  }

  let project;
  try {
    project = await ensureOwnedActiveProject(payload.projectId, req.merchant.merchantId);
  } catch (error) {
    return fail(res, Number(error?.bizCode || 2002), error?.message || "project chain/network disabled");
  }

  try {
    if (mode === "fixed") {
      const selectedToken = await resolveSupportedToken({
        token: payload.token,
        tokenAddress: payload.tokenAddress,
        chain: project.chain,
        network: project.network,
      });

      const amount = parseDisplayAmount(payload.amount, selectedToken.decimals);
      const amountSun = toSun(payload.amount, selectedToken.decimals);
      if (!amount || !amountSun) return fail(res, 3006, "invalid amount");

      return ok(
        res,
        await createFixedPriceLink(
          {
            ...payload,
            mode,
            amount,
            amountSun,
            token: selectedToken.code,
            tokenAddress: selectedToken.contractAddress,
            tokenDecimals: selectedToken.decimals,
          },
          project,
          req.merchant.merchantId,
        ),
      );
    }

    const projectIds = normalizeProjectIds(payload.projectId, payload.projectIds);
    await ensureOwnedActiveProjects(projectIds, req.merchant.merchantId);
    return ok(
      res,
      await createFlexiblePriceLink(
        {
          ...payload,
          mode,
          projectIds,
        },
        project,
        req.merchant.merchantId,
      ),
    );
  } catch (error) {
    const message = String(error?.message || "");
    if (message.includes("unsupported token")) {
      return fail(res, 3008, error.message || "unsupported token");
    }
    if (Number(error?.bizCode)) {
      return fail(res, Number(error.bizCode), error.message || "project chain/network disabled");
    }
    return fail(res, 3007, error.message || "failed to create payment link");
  }
}

/**
 * getPaymentLinkList 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPaymentLinkList(req, res) {
  return ok(res, await listPaymentLinks(req.query || {}, req.merchant.merchantId));
}

/**
 * getPaymentLinkDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPaymentLinkDetail(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, link);
}

/**
 * postDisablePaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postDisablePaymentLink(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, await disablePaymentLink(req.params.paymentLinkId));
}

/**
 * postEnablePaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postEnablePaymentLink(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, await enablePaymentLink(req.params.paymentLinkId));
}

/**
 * patchPaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchPaymentLink(req, res) {
  const payload = req.body || {};
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");

  const mode = normalizeLinkMode(link.mode);
  if (payload.mode !== undefined && normalizeLinkMode(payload.mode) !== mode) {
    return fail(res, 3004, "payment link mode cannot be changed");
  }

  const patch = {};
  if (payload.name !== undefined) {
    const name = String(payload.name || "").trim();
    if (!name) return fail(res, 3004, "name cannot be empty");
    patch.name = name;
  }
  if (payload.redirect !== undefined) {
    patch.redirect = String(payload.redirect || "").trim();
  }

  try {
    if (mode === "fixed") {
      let selectedToken = null;
      try {
        selectedToken = await resolveSupportedToken({
          token: payload.token !== undefined ? payload.token : link.token,
          tokenAddress: payload.tokenAddress !== undefined ? payload.tokenAddress : link.tokenAddress,
          chain: link.chain,
          network: link.network,
        });
      } catch (error) {
        if (payload.token !== undefined || payload.tokenAddress !== undefined) {
          return fail(res, 3008, error.message || "unsupported token");
        }
      }

      if (payload.amount !== undefined) {
        const amount = parseDisplayAmount(payload.amount, selectedToken?.decimals);
        const amountSun = toSun(payload.amount, selectedToken?.decimals);
        if (!amount || !amountSun) return fail(res, 3006, "invalid amount");
        patch.amount = amount;
        patch.amountSun = amountSun;
      }

      const hasTokenPatch = payload.token !== undefined || payload.tokenAddress !== undefined;
      if (hasTokenPatch) {
        patch.token = selectedToken.code;
        patch.tokenAddress = selectedToken.contractAddress;
        patch.tokenDecimals = selectedToken.decimals;
      }
    } else {
      if (payload.amount !== undefined || payload.token !== undefined || payload.tokenAddress !== undefined) {
        return fail(res, 3004, "flexible mode does not accept fixed amount/token updates");
      }
      const nextProjectId = String(payload.projectId !== undefined ? payload.projectId : link.projectId).trim();
      const nextProjectIds = normalizeProjectIds(nextProjectId, payload.projectIds !== undefined ? payload.projectIds : link.projectIds);
      if (nextProjectIds.length === 0) return fail(res, 3004, "projectIds cannot be empty");
      await ensureOwnedActiveProjects(nextProjectIds, req.merchant.merchantId);
      patch.projectId = nextProjectId;
      patch.projectIds = nextProjectIds;
    }
  } catch (error) {
    if (Number(error?.bizCode)) {
      return fail(res, Number(error.bizCode), error.message || "project chain/network disabled");
    }
    return fail(res, 3007, error.message || "failed to update payment link");
  }

  if (Object.keys(patch).length === 0) {
    return ok(res, link);
  }
  return ok(res, await updatePaymentLink(req.params.paymentLinkId, patch));
}

/**
 * getPublicPaymentLinkDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPublicPaymentLinkDetail(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.status !== "active") return fail(res, 3004, "payment link not found");

  const mode = normalizeLinkMode(link.mode);
  const activeProjects = await resolveActiveProjectsForLink(link);
  if (activeProjects.length === 0) return fail(res, 3004, "payment link not found");
  const primaryProject = activeProjects.find((item) => item.projectId === link.projectId) || activeProjects[0];
  const platformSupport = await getPlatformSupportSettings();

  if (mode === "fixed") {
    let selectedToken;
    try {
      selectedToken = await resolveSupportedToken({
        token: link.token,
        tokenAddress: link.tokenAddress,
        chain: primaryProject.chain,
        network: primaryProject.network,
      });
    } catch (error) {
      return fail(res, 3008, error.message || "unsupported token");
    }

    return ok(res, {
      mode: "fixed",
      paymentLinkId: link.paymentLinkId,
      projectId: primaryProject.projectId,
      chain: primaryProject.chain,
      network: primaryProject.network,
      name: link.name,
      amount: link.amount,
      amountSun: link.amountSun,
      token: selectedToken.code,
      tokenAddress: selectedToken.contractAddress,
      tokenDecimals: selectedToken.decimals,
      brand: link.brand,
      lang: link.lang,
      inWallet: link.inWallet,
      recipient: link.recipient || primaryProject.recipientAddress,
      checkoutUrl: link.checkoutUrl,
      merchantSupport: {
        email: String(primaryProject.supportEmail || ""),
        telegram: String(primaryProject.supportTelegram || ""),
      },
      platformSupport,
    });
  }

  const projectOptions = await buildFlexibleProjectOptions(activeProjects);
  return ok(res, {
    mode: "flexible",
    paymentLinkId: link.paymentLinkId,
    projectId: primaryProject.projectId,
    projectIds: projectOptions.map((item) => item.projectId),
    name: link.name,
    brand: link.brand,
    lang: link.lang,
    inWallet: link.inWallet,
    redirect: link.redirect || "",
    checkoutUrl: link.checkoutUrl,
    projectOptions,
    merchantSupport: {
      email: String(primaryProject.supportEmail || ""),
      telegram: String(primaryProject.supportTelegram || ""),
    },
    platformSupport,
  });
}

/**
 * postPublicPaymentLinkOrder 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postPublicPaymentLinkOrder(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.status !== "active") return fail(res, 3004, "payment link not found");

  const mode = normalizeLinkMode(link.mode);
  const activeProjects = await resolveActiveProjectsForLink(link);
  if (activeProjects.length === 0) return fail(res, 3004, "payment link not found");
  const primaryProject = activeProjects.find((item) => item.projectId === link.projectId) || activeProjects[0];
  const payload = req.body || {};

  if (mode === "fixed") {
    let selectedToken;
    try {
      selectedToken = await resolveSupportedToken({
        token: link.token,
        tokenAddress: link.tokenAddress,
        chain: primaryProject.chain,
        network: primaryProject.network,
      });
    } catch (error) {
      return fail(res, 3008, error.message || "unsupported token");
    }

    const merchantOrderNo = await createUniqueLinkSerialNo(primaryProject.projectId, link.paymentLinkId, "FL");
    const order = await createOrder(
      {
        projectId: primaryProject.projectId,
        chain: primaryProject.chain,
        network: primaryProject.network,
        merchantOrderNo,
        amount: link.amount,
        amountSun: link.amountSun,
        token: selectedToken.code,
        tokenAddress: selectedToken.contractAddress || "",
        tokenDecimals: Number(selectedToken.decimals || 0),
        redirect: link.redirect || "",
      },
      link.merchantId,
    );

    return ok(
      res,
      await buildLinkPaymentResult({
        flowMode: "fixed",
        link,
        project: primaryProject,
        order,
        selectedToken,
      }),
    );
  }

  const selectedProject = selectProjectForFlexibleLink(activeProjects, payload, primaryProject.projectId);
  if (!selectedProject) return fail(res, 3004, "selected chain/network is not available");

  let selectedToken;
  try {
    selectedToken = await resolveSupportedToken({
      token: payload.token,
      tokenAddress: payload.tokenAddress,
      chain: selectedProject.chain,
      network: selectedProject.network,
    });
  } catch (error) {
    return fail(res, 3008, error.message || "unsupported token");
  }

  const amountRaw = String(payload.amount || "").trim();
  if (!amountRaw) return fail(res, 3006, "amount is required in flexible mode");
  const amount = parseDisplayAmount(amountRaw, selectedToken.decimals);
  const amountSun = toSun(amountRaw, selectedToken.decimals);
  if (!amount || !amountSun) return fail(res, 3006, "invalid amount");

  const merchantOrderNo = await createUniqueLinkSerialNo(selectedProject.projectId, link.paymentLinkId, "CL");
  const order = await createOrder(
    {
      projectId: selectedProject.projectId,
      chain: selectedProject.chain,
      network: selectedProject.network,
      merchantOrderNo,
      amount,
      amountSun,
      token: selectedToken.code,
      tokenAddress: selectedToken.contractAddress || "",
      tokenDecimals: Number(selectedToken.decimals || 0),
      redirect: link.redirect || "",
    },
    link.merchantId,
  );

  return ok(
    res,
    await buildLinkPaymentResult({
      flowMode: "flexible",
      link,
      project: selectedProject,
      order,
      selectedToken,
    }),
  );
}
