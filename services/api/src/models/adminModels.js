import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

const adminUserSchema = new Schema(
  {
    adminId: { type: String, required: true },
    username: { type: String, required: true },
    usernameKey: { type: String, required: true },
    passwordHash: { type: String, required: true },
    displayName: { type: String, required: true },
    status: { type: String, required: true },
    lastLoginAt: { type: String, default: "" },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);

adminUserSchema.index({ adminId: 1 }, { unique: true });
adminUserSchema.index({ usernameKey: 1 }, { unique: true });

export const AdminUserModel = createModel("AdminUser", adminUserSchema, COLLECTIONS.admins);

const adminAuditLogSchema = new Schema(
  {
    logId: { type: String, required: true },
    adminId: { type: String, required: true },
    username: { type: String, required: true },
    action: { type: String, required: true },
    targetType: { type: String, default: "" },
    targetId: { type: String, default: "" },
    status: { type: String, required: true },
    ip: { type: String, default: "" },
    userAgent: { type: String, default: "" },
    payload: { type: Schema.Types.Mixed, default: null },
    result: { type: Schema.Types.Mixed, default: null },
    createdAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);

adminAuditLogSchema.index({ logId: 1 }, { unique: true });
adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ adminId: 1, createdAt: -1 });
adminAuditLogSchema.index({ action: 1, createdAt: -1 });

export const AdminAuditLogModel = createModel("AdminAuditLog", adminAuditLogSchema, COLLECTIONS.adminAuditLogs);
