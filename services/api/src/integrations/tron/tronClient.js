import TronWeb from "tronweb";
import { tronConfig } from "../../config/tron.js";

let tronWeb = null;

function buildTronWeb() {
  const headers = tronConfig.apiKey ? { "TRON-PRO-API-KEY": tronConfig.apiKey } : undefined;

  return new TronWeb.TronWeb({
    fullHost: tronConfig.fullHost,
    privateKey: tronConfig.privateKey || undefined,
    headers,
  });
}

export function getTronWeb() {
  if (!tronWeb) {
    tronWeb = buildTronWeb();
  }
  return tronWeb;
}

export function hasSigner() {
  return Boolean(tronConfig.privateKey);
}

