import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

const systemSettingSchema = new Schema(
  {
    key: { type: String, required: true },
    supportEmail: { type: String, default: "" },
    supportTelegram: { type: String, default: "" },
    updatedAt: { type: String, required: true },
    updatedBy: { type: String, default: "" },
  },
  BASE_SCHEMA_OPTIONS,
);

systemSettingSchema.index({ key: 1 }, { unique: true });

export const SystemSettingModel = createModel("SystemSetting", systemSettingSchema, COLLECTIONS.systemSettings);
