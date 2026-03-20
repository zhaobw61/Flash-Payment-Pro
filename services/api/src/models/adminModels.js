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
