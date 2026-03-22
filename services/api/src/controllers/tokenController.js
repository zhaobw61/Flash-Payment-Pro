import { ok } from "../utils/response.js";
import { listTokenOptions } from "../services/TokenService.js";

export async function getTokenOptions(req, res) {
  const includeInactive = String(req.query.includeInactive || "").toLowerCase() === "true";
  return ok(res, {
    items: await listTokenOptions({
      includeInactive,
      chain: req.query.chain,
      network: req.query.network,
    }),
  });
}
