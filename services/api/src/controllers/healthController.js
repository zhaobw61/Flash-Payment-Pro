import { ok } from "../utils/response.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getHealth(req, res) {
  return ok(res, {
    status: "up",
    timestamp: new Date().toISOString(),
    service: "flash-payment-api",
  });
}
