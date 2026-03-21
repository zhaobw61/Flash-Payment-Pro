import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

const publicRateLimitSchema = new Schema(
  {
    /** 限流键（通常为 ip+payer 组合）。 */
    key: { type: String, required: true },
    /** 当前窗口累计请求数。 */
    count: { type: Number, required: true, default: 0 },
    /** 窗口过期时间。 */
    expiresAt: { type: Date, required: true },
    /** 最后更新时间（ISO）。 */
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);

publicRateLimitSchema.index({ key: 1 }, { unique: true });
publicRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PublicRateLimitModel = createModel("PublicRateLimit", publicRateLimitSchema, COLLECTIONS.publicRateLimits);
