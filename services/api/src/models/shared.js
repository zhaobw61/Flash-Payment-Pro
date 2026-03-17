import mongoose from "mongoose";

/** 暴露 Schema 构造器给各业务模型使用。 */
export const { Schema } = mongoose;

/** 公共 Schema 选项：关闭版本号，避免多余 __v 字段。 */
export const BASE_SCHEMA_OPTIONS = { versionKey: false, strict: true };

/**
 * 按名称注册或复用 Mongoose Model。
 * @param {string} name 模型名。
 * @param {import("mongoose").Schema} schema Schema 定义。
 * @param {string} collection 集合名。
 * @returns {import("mongoose").Model<any>}
 */
export function createModel(name, schema, collection) {
  return mongoose.models[name] || mongoose.model(name, schema, collection);
}
