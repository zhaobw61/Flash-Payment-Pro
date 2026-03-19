import TronWeb from "tronweb";
import config from "./config.js";
import { env } from "../../services/api/src/config/env.js";
import deployment from "../../contracts/tron/deployments/shared.json" with { type: "json" };
import abi from "../../contracts/tron/abis/SharedPayment.abi.json" with { type: "json" };

export const NATIVE_TOKEN_HEX = "410000000000000000000000000000000000000000";

function headers() {
  return env.tronApiKey ? { "TRON-PRO-API-KEY": env.tronApiKey } : undefined;
}

export function getContractAddress() {
  return String(config.contractAddress || deployment.addressBase58 || env.tronSharedContractAddress || "").trim();
}

export function requireConfigValue(name, value, placeholder = "填写") {
  const text = String(value || "").trim();
  if (!text || text.includes(placeholder)) {
    throw new Error(`please update ${name} in test/step6/config.js`);
  }
  return text;
}

export function createTronWeb(privateKey = "", address = "") {
  const tronWeb = new TronWeb.TronWeb({
    fullHost: env.tronFullHost,
    privateKey: privateKey || undefined,
    headers: headers(),
  });
  const fallbackAddress = String(address || config.merchantWallet || "").trim();
  if (fallbackAddress && !fallbackAddress.includes("填写")) {
    tronWeb.setAddress(fallbackAddress);
  }
  return tronWeb;
}

export async function getContract(privateKey = "", address = "") {
  const tronWeb = createTronWeb(privateKey, address);
  const contractAddress = getContractAddress();
  if (!contractAddress) throw new Error("contractAddress is missing");
  const contract = await tronWeb.contract(abi, contractAddress);
  return { tronWeb, contract, contractAddress };
}

export function nativeTokenAddress(tronWeb) {
  return tronWeb.address.fromHex(NATIVE_TOKEN_HEX);
}

export function toNumberString(value) {
  if (typeof value === "bigint") return value.toString();
  return String(value ?? "");
}
