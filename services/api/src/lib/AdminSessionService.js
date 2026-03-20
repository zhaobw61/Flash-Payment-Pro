import { env } from "../config/env.js";
import { signJwt, verifyJwt } from "./jwt.js";

export function issueAdminAccessToken(admin) {
  return signJwt(
    {
      type: "admin",
      sub: admin.adminId,
      username: admin.username,
      role: "admin",
    },
    {
      secret: env.adminJwtSecret,
      expiresInSec: env.adminJwtExpiresSec,
    },
  );
}

export function verifyAdminAccessToken(token) {
  const result = verifyJwt(token, { secret: env.adminJwtSecret });
  if (!result.valid) return result;
  if (result.payload?.type !== "admin") {
    return { valid: false, reason: "token type invalid" };
  }
  return result;
}
