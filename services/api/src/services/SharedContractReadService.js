import { ethers } from "ethers";
import { getSharedPaymentAbi } from "../integrations/tron/abiLoader.js";
import { getTronWeb } from "../integrations/tron/tronClient.js";
import { getChainNetworkConfig } from "./ChainConfigService.js";

function normalizeFamily(networkConfig = {}) {
  const family = String(networkConfig.family || networkConfig.chain || "").trim().toLowerCase();
  if (["eth", "ethereum", "bsc", "evm"].includes(family)) return "evm";
  return family;
}

async function callSharedReadOnTron(networkConfig, contractAddress, method, args = []) {
  const fullHost = String(networkConfig?.rpcUrl || "").trim();
  if (!fullHost) {
    throw new Error(`rpcUrl is not configured for ${String(networkConfig?.chain || "").trim()}/${String(networkConfig?.network || "").trim()}`);
  }
  const tronWeb = getTronWeb({
    fullHost,
    apiKey: String(networkConfig?.apiKey || "").trim(),
  });
  const contract = await tronWeb.contract(getSharedPaymentAbi(), contractAddress);
  const fn = contract?.[method];
  if (typeof fn !== "function") throw new Error(`shared method not found: ${method}`);
  return fn(...args).call();
}

async function callSharedReadOnEvm(networkConfig, contractAddress, method, args = []) {
  const rpcUrl = String(networkConfig?.rpcUrl || "").trim();
  if (!rpcUrl) {
    throw new Error(`rpcUrl is not configured for ${String(networkConfig?.chain || "").trim()}/${String(networkConfig?.network || "").trim()}`);
  }
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const contract = new ethers.Contract(contractAddress, getSharedPaymentAbi(), provider);
  const fn = contract?.[method];
  if (typeof fn !== "function") throw new Error(`shared method not found: ${method}`);
  return fn(...args);
}

/**
 * callSharedContractRead 接口函数。
 * @param {any} param1
 * @param {any} network
 * @param {any} contractAddress
 * @param {any} method
 * @param {any} args
 * @returns {Promise<any>}
 */
export async function callSharedContractRead({ chain, network, contractAddress, method, args = [] }) {
  const chainText = String(chain || "").trim();
  const networkText = String(network || "").trim();
  const addressText = String(contractAddress || "").trim();
  if (!chainText || !networkText) throw new Error("chain and network are required");
  if (!addressText) throw new Error("contractAddress is required");
  if (!method) throw new Error("method is required");

  const networkConfig = await getChainNetworkConfig(chainText, networkText, { includeInactive: true });
  if (!networkConfig) throw new Error(`chain network is not configured: ${chainText}/${networkText}`);

  const family = normalizeFamily(networkConfig);
  if (family === "tron") {
    return callSharedReadOnTron(networkConfig, addressText, method, args);
  }
  if (family === "evm") {
    return callSharedReadOnEvm(networkConfig, addressText, method, args);
  }

  throw new Error(`shared contract read is not implemented for chain family: ${family || "unknown"}`);
}

