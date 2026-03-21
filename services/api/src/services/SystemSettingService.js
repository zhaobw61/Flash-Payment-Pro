import { SystemSettingModel } from "../models/index.js";

const PLATFORM_SUPPORT_KEY = "platform_support";

function normalizeText(value) {
  return String(value || "").trim();
}

export async function getPlatformSupportSettings() {
  const setting = await SystemSettingModel.findOne({ key: PLATFORM_SUPPORT_KEY }).lean().exec();
  return {
    supportEmail: normalizeText(setting?.supportEmail),
    supportTelegram: normalizeText(setting?.supportTelegram),
    updatedAt: normalizeText(setting?.updatedAt),
    updatedBy: normalizeText(setting?.updatedBy),
  };
}

export async function updatePlatformSupportSettings(payload = {}, operator = "") {
  const now = new Date().toISOString();
  const next = {
    key: PLATFORM_SUPPORT_KEY,
    supportEmail: normalizeText(payload.supportEmail),
    supportTelegram: normalizeText(payload.supportTelegram),
    updatedAt: now,
    updatedBy: normalizeText(operator),
  };

  await SystemSettingModel.updateOne({ key: PLATFORM_SUPPORT_KEY }, { $set: next }, { upsert: true }).exec();
  return getPlatformSupportSettings();
}
