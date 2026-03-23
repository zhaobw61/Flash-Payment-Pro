import { issueAdminAccessToken } from "../lib/AdminSessionService.js";
import { authenticateAdmin, createAdminUser, getAdminById } from "../services/AdminUserService.js";
import { env } from "../config/env.js";
import { fail, ok } from "../utils/response.js";

function toSafeAdminProfile(admin) {
  return {
    adminId: admin.adminId,
    username: admin.username,
    displayName: admin.displayName,
    status: admin.status,
    lastLoginAt: admin.lastLoginAt || "",
  };
}

/**
 * postAdminLogin 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminLogin(req, res) {
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");
  if (!username || !password) {
    return fail(res, 1102, "username/password are required");
  }

  const admin = await authenticateAdmin(username, password);
  if (!admin) return fail(res, 1103, "username or password is incorrect", {}, 401);

  const accessToken = issueAdminAccessToken(admin);
  return ok(res, {
    accessToken,
    tokenType: "Bearer",
    admin: toSafeAdminProfile(admin),
  });
}

/**
 * postAdminRegister 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminRegister(req, res) {
  const registerKey = String(req.headers["x-admin-register-key"] || "").trim();
  if (!registerKey || registerKey !== env.adminRegisterKey) {
    return fail(res, 1104, "admin register key is invalid", {}, 401);
  }

  try {
    const created = await createAdminUser({
      username: req.body?.username,
      password: req.body?.password,
      displayName: req.body?.displayName,
    });
    return ok(res, created);
  } catch (error) {
    if (Number(error?.code) === 1102) return fail(res, 1102, error.message || "username/password are required");
    if (Number(error?.code) === 1105) return fail(res, 1105, error.message || "admin username already exists");
    if (Number(error?.code) === 5002) return fail(res, 5002, error.message || "admin password must be at least 8 characters");
    return fail(res, 5001, error.message || "failed to create admin", {}, 500);
  }
}

/**
 * getAdminMe 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminMe(req, res) {
  const admin = await getAdminById(req.admin?.adminId);
  if (!admin || admin.status !== "active") {
    return fail(res, 1101, "admin token is invalid", {}, 401);
  }
  return ok(res, toSafeAdminProfile(admin));
}

/**
 * postAdminLogout 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminLogout(req, res) {
  return ok(res, { loggedOut: true });
}

