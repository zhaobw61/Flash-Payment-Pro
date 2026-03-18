import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

const tokenOptionSchema = new Schema(
  {
    code: { type: String, required: true },
    symbol: { type: String, required: true },
    name: { type: String, required: true },
    chain: { type: String, required: true },
    network: { type: String, required: true },
    contractAddress: { type: String, default: "" },
    decimals: { type: Number, required: true },
    icon: { type: String, default: "" },
    isNative: { type: Boolean, default: false },
    status: { type: String, default: "active" },
    sort: { type: Number, default: 100 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);

tokenOptionSchema.index({ chain: 1, network: 1, code: 1 }, { unique: true });
tokenOptionSchema.index({ chain: 1, network: 1, status: 1, sort: 1 });

export const TokenOptionModel = createModel("TokenOption", tokenOptionSchema, COLLECTIONS.tokens);
