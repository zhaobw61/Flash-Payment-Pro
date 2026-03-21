import { fail } from "../utils/response.js";
import { PublicRateLimitModel } from "../models/index.js";

export function createPublicRateLimit({ windowMs = 60_000, max = 30 } = {}) {
  return async function publicRateLimit(req, res, next) {
    const now = Date.now();
    const payer = String(req.query?.payer || req.body?.payer || "").trim().toLowerCase();
    const forwarded = String(req.headers["x-forwarded-for"] || "")
      .split(",")[0]
      .trim();
    const ip = String(req.ip || forwarded || req.socket?.remoteAddress || "unknown").trim();
    const key = `${ip}:${payer || "anonymous"}`;

    const nowDate = new Date(now);
    const nextExpiresAt = new Date(now + windowMs);
    const updatedAt = new Date(now).toISOString();

    const current = await PublicRateLimitModel.findOneAndUpdate(
      { key },
      [
        {
          $set: {
            key,
            count: {
              $cond: [
                { $lte: [{ $ifNull: ["$expiresAt", new Date(0)] }, nowDate] },
                1,
                { $add: [{ $ifNull: ["$count", 0] }, 1] },
              ],
            },
            expiresAt: {
              $cond: [
                { $lte: [{ $ifNull: ["$expiresAt", new Date(0)] }, nowDate] },
                nextExpiresAt,
                { $ifNull: ["$expiresAt", nextExpiresAt] },
              ],
            },
            updatedAt,
          },
        },
      ],
      { upsert: true, new: true, lean: true },
    ).exec();

    if (Number(current?.count || 0) > max) {
      return fail(res, 4291, "too many requests, please retry later", {}, 429);
    }
    return next();
  };
}
