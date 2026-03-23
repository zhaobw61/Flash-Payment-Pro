import { ok, fail } from "../utils/response.js";
import { createChallenge, verifyWalletSignature } from "../services/AuthService.js";
import { findOrCreateByWallet } from "../services/MerchantService.js";
import { issueAccessToken } from "../lib/SessionService.js";
import { getOptions } from "../lib/WalletOptionService.js";
import { resolveChainNetworkScope } from "../services/ChainConfigService.js";

/**
 * postChallenge 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postChallenge(req, res) {
  const { walletAddress, chain, purpose = "login" } = req.body || {};
  if (!walletAddress) return fail(res, 1001, "walletAddress is required");
  const scope = await resolveChainNetworkScope(chain, req.body?.network, { includeInactive: false });

  // 登录挑战消息由服务端生成，避免客户端伪造签名原文。
  return ok(res, { challenge: await createChallenge(walletAddress, scope.chain, scope.network, purpose) });
}

/**
 * postLogin 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postLogin(req, res) {
  const { walletAddress, chain, message, signature } = req.body || {};
  if (!walletAddress || !message || !signature) {
    return fail(res, 1001, "walletAddress/message/signature are required");
  }
  const scope = await resolveChainNetworkScope(chain, req.body?.network, { includeInactive: false });

  // 仅在 challenge 命中且签名有效时允许登录。
  const isValid = await verifyWalletSignature(message, signature, walletAddress, scope.chain, scope.network, "login");
  if (!isValid) return fail(res, 1001, "invalid signature");

  // 钱包地址即商户主身份，不存在则自动建档。
  const merchant = await findOrCreateByWallet(walletAddress, scope.chain);
  const accessToken = issueAccessToken(merchant);
  return ok(res, { merchant, accessToken });
}

/**
 * getWalletOptions 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getWalletOptions(req, res) {
  const scope = await resolveChainNetworkScope(req.query?.chain, req.query?.network, { includeInactive: false });
  return ok(res, getOptions(scope.chain, scope.network));
}

