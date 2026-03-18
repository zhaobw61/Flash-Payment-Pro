import { ok } from "../utils/response.js";
import { tronConfig } from "../config/tron.js";
import { listTokenOptions } from "../services/TokenService.js";

export async function getSystemConfig(req, res) {
  const tokenOptions = await listTokenOptions({ includeInactive: true });

  return ok(res, {
    chain: tronConfig.chain,
    network: tronConfig.network,
    chainId: tronConfig.chainId,
    nativeToken: tronConfig.nativeToken,
    wallets: ["TronLink", "TokenPocket"],
    contracts: tronConfig.contracts,
    listener: tronConfig.listener,
    tokenOptions,
  });
}

export async function getSystemTokenOptions(req, res) {
  const includeInactive = String(req.query.includeInactive || "").toLowerCase() === "true";
  return ok(res, {
    items: await listTokenOptions({ includeInactive }),
  });
}

