import { fail } from "../utils/response.js";

const buckets = new Map();

function cleanup(now) {
  for (const [key, item] of buckets.entries()) {
    if (item.expiresAt <= now) buckets.delete(key);
  }
}

export function createPublicRateLimit({ windowMs = 60_000, max = 30 } = {}) {
  return function publicRateLimit(req, res, next) {
    const now = Date.now();
    cleanup(now);
    const payer = String(req.query?.payer || req.body?.payer || "").trim().toLowerCase();
    const forwarded = String(req.headers["x-forwarded-for"] || "")
      .split(",")[0]
      .trim();
    const ip = String(req.ip || forwarded || req.socket?.remoteAddress || "unknown").trim();
    const key = `${ip}:${payer || "anonymous"}`;
    const current = buckets.get(key);
    if (!current || current.expiresAt <= now) {
      buckets.set(key, { count: 1, expiresAt: now + windowMs });
      return next();
    }
    if (current.count >= max) {
      return fail(res, 4291, "too many requests, please retry later", {}, 429);
    }
    current.count += 1;
    return next();
  };
}
