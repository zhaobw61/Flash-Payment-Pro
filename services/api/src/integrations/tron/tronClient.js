import TronWeb from "tronweb";
import { tronConfig } from "../../config/tron.js";

let tronWeb = null;

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function buildTronWeb() {
  const headers = tronConfig.apiKey ? { "TRON-PRO-API-KEY": tronConfig.apiKey } : undefined;

  return new TronWeb.TronWeb({
    fullHost: tronConfig.fullHost,
    privateKey: tronConfig.privateKey || undefined,
    headers,
  });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getTronWeb() {
  if (!tronWeb) {
    tronWeb = buildTronWeb();
  }
  return tronWeb;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function hasSigner() {
  return Boolean(tronConfig.privateKey);
}
