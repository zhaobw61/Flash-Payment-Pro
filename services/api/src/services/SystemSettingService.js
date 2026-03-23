import { SystemSettingModel } from "../models/index.js";

const PLATFORM_SUPPORT_KEY = "platform_support";

function normalizeText(value) {
  return String(value || "").trim();
}

/**
 * getPlatformSupportSettings 接口函数。
 * @returns {Promise<any>}
 */
export async function getPlatformSupportSettings() {
  const setting = await SystemSettingModel.findOne({ key: PLATFORM_SUPPORT_KEY }).lean().exec();
  return {
    supportEmail: normalizeText(setting?.supportEmail),
    supportTelegram: normalizeText(setting?.supportTelegram),
    updatedAt: normalizeText(setting?.updatedAt),
    updatedBy: normalizeText(setting?.updatedBy),
  };
}

/**
 * updatePlatformSupportSettings 接口函数。
 * @param {any} payload
 * @param {any} operator
 * @returns {Promise<any>}
 */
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

