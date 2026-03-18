import { ok } from "../utils/response.js";

export function getHealth(req, res) {
  return ok(res, {
    status: "up",
    timestamp: new Date().toISOString(),
    service: "flash-payment-api",
  });
}

