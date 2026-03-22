import { ok } from "../utils/response.js";
import { getOptions } from "../lib/WalletOptionService.js";
import { listTokenOptions } from "../services/TokenService.js";
import { getPlatformSupportSettings } from "../services/SystemSettingService.js";
import { listChainContracts, listChainNetworks, resolveChainNetworkScope } from "../services/ChainConfigService.js";
import { listRuntimeScannerStatuses } from "../services/ScannerRegistryService.js";
import { listScannerTasks } from "../services/ScannerTaskService.js";

export async function getSystemConfig(req, res) {
  const [tokenOptions, platformSupport, chainNetworks, effectiveNetwork, contracts, scannerTasks] = await Promise.all([
    listTokenOptions({
      includeInactive: true,
      chain: req.query.chain,
      network: req.query.network,
    }),
    getPlatformSupportSettings(),
    listChainNetworks({ includeInactive: false }),
    resolveChainNetworkScope(req.query.chain, req.query.network, { includeInactive: false }),
    listChainContracts({ includeInactive: false }),
    listScannerTasks({ includeInactive: false }),
  ]);

  return ok(res, {
    chain: effectiveNetwork.chain,
    network: effectiveNetwork.network,
    chainId: effectiveNetwork.chainId,
    nativeToken: effectiveNetwork.nativeToken,
    wallets: getOptions(effectiveNetwork.chain, effectiveNetwork.network).wallets,
    contracts,
    tokenOptions,
    platformSupport,
    chainNetworks,
    scannerTasks,
  });
}

export async function getSystemTokenOptions(req, res) {
  const includeInactive = String(req.query.includeInactive || "").toLowerCase() === "true";
  return ok(res, {
    items: await listTokenOptions({
      includeInactive,
      chain: req.query.chain,
      network: req.query.network,
    }),
  });
}

export async function getSystemSupportConfig(req, res) {
  return ok(res, await getPlatformSupportSettings());
}

export async function getSystemChainNetworks(req, res) {
  const includeInactive = String(req.query.includeInactive || "").toLowerCase() === "true";
  return ok(res, {
    items: await listChainNetworks({ includeInactive }),
  });
}

export async function getSystemChainContracts(req, res) {
  const includeInactive = String(req.query.includeInactive || "").toLowerCase() === "true";
  return ok(res, {
    items: await listChainContracts({
      includeInactive,
      chain: req.query.chain,
      network: req.query.network,
    }),
  });
}

export async function getSystemScannerTasks(req, res) {
  const includeInactive = String(req.query.includeInactive || "").toLowerCase() === "true";
  return ok(res, {
    items: await listScannerTasks({
      includeInactive,
      chain: req.query.chain,
      network: req.query.network,
    }),
  });
}

export async function getSystemScannerRuntime(req, res) {
  return ok(res, {
    items: await listRuntimeScannerStatuses(),
  });
}
