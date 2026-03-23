import { ok } from "../utils/response.js";

/**
 * getHealth 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {any}
 */
export function getHealth(req, res) {
  return ok(res, {
    status: "up",
    timestamp: new Date().toISOString(),
    service: "flash-payment-api",
  });
}


