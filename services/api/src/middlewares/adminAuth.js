import { verifyAdminAccessToken } from "../lib/AdminSessionService.js";
import { getAdminById } from "../services/AdminUserService.js";
import { fail } from "../utils/response.js";

function extractBearerToken(authHeader) {
  const raw = String(authHeader || "").trim();
  if (!raw.toLowerCase().startsWith("bearer ")) return "";
  return raw.slice(7).trim();
}

export async function attachAdmin(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) return fail(res, 1101, "admin bearer token is required", {}, 401);

  const verified = verifyAdminAccessToken(token);
  if (!verified.valid) return fail(res, 1101, "admin token is invalid", {}, 401);

  const admin = await getAdminById(verified.payload?.sub);
  if (!admin || admin.status !== "active") {
    return fail(res, 1101, "admin token is invalid", {}, 401);
  }

  req.admin = {
    adminId: admin.adminId,
    username: admin.username,
    displayName: admin.displayName,
  };
  next();
}
