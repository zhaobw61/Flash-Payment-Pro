import { AdminUserModel } from "../models/index.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { newId } from "../utils/id.js";

function nowIso() {
  return new Date().toISOString();
}

function normalizeUsername(username) {
  return String(username || "").trim().toLowerCase();
}

function ensurePasswordStrength(password) {
  const raw = String(password || "");
  if (raw.length < 8) {
    const error = new Error("admin password must be at least 8 characters");
    error.code = 5002;
    throw error;
  }
}

/**
 * 创建管理员账号。
 * @param {object} payload 创建参数。
 * @param {string} payload.username 管理员用户名。
 * @param {string} payload.password 管理员密码（最少 8 位）。
 * @param {string} [payload.displayName] 展示名称。
 * @returns {Promise<object>} 已创建管理员（脱敏字段）。
 */
export async function createAdminUser({ username, password, displayName }) {
  const user = normalizeUsername(username);
  const pwd = String(password || "");
  const name = String(displayName || "").trim() || "系统管理员";

  if (!user || !pwd) {
    const error = new Error("username/password are required");
    error.code = 1102;
    throw error;
  }

  ensurePasswordStrength(pwd);

  const exists = await AdminUserModel.findOne({ usernameKey: user }).lean().exec();
  if (exists) {
    const error = new Error("admin username already exists");
    error.code = 1105;
    throw error;
  }

  const now = nowIso();
  const admin = {
    adminId: newId("adm"),
    username: user,
    usernameKey: user,
    passwordHash: hashPassword(pwd),
    displayName: name,
    status: "active",
    lastLoginAt: "",
    createdAt: now,
    updatedAt: now,
  };

  await AdminUserModel.create(admin);
  return {
    adminId: admin.adminId,
    username: admin.username,
    displayName: admin.displayName,
    status: admin.status,
    createdAt: admin.createdAt,
  };
}

/**
 * 校验管理员用户名密码。
 * @param {string} username 用户名。
 * @param {string} password 密码。
 * @returns {Promise<object|null>} 认证成功返回管理员信息。
 */
export async function authenticateAdmin(username, password) {
  const key = normalizeUsername(username);
  const rawPassword = String(password || "");
  if (!key || !rawPassword) return null;

  const admin = await AdminUserModel.findOne({ usernameKey: key }).lean().exec();
  if (!admin || admin.status !== "active") return null;
  if (!verifyPassword(rawPassword, admin.passwordHash)) return null;

  const now = nowIso();
  await AdminUserModel.updateOne(
    { adminId: admin.adminId },
    { $set: { lastLoginAt: now, updatedAt: now } },
  ).exec();

  return {
    ...admin,
    lastLoginAt: now,
    updatedAt: now,
  };
}

/**
 * 根据 adminId 查询管理员。
 * @param {string} adminId 管理员ID。
 * @returns {Promise<object|null>}
 */
export async function getAdminById(adminId) {
  const id = String(adminId || "").trim();
  if (!id) return null;
  return AdminUserModel.findOne({ adminId: id }).lean().exec();
}
