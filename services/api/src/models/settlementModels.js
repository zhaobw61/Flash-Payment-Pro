import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

const settlementWithdrawalSchema = new Schema(
  {
    withdrawalId: { type: String, required: true },
    merchantId: { type: String, required: true },
    projectId: { type: String, default: "" },
    chain: { type: String, required: true },
    network: { type: String, required: true },
    walletAddress: { type: String, required: true },
    contractAddress: { type: String, required: true },
    token: { type: String, required: true },
    tokenAddress: { type: String, required: true },
    tokenDecimals: { type: Number, required: true },
    amount: { type: String, required: true },
    amountSun: { type: String, required: true },
    toAddress: { type: String, required: true },
    status: { type: String, required: true },
    txid: { type: String, default: "" },
    eventKey: { type: String },
    source: { type: String, default: "api" },
    errorMessage: { type: String, default: "" },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
    finishedAt: { type: String, default: "" },
  },
  BASE_SCHEMA_OPTIONS,
);

settlementWithdrawalSchema.index({ withdrawalId: 1 }, { unique: true });
settlementWithdrawalSchema.index({ merchantId: 1, chain: 1, network: 1, createdAt: -1 });
settlementWithdrawalSchema.index({ txid: 1 });
settlementWithdrawalSchema.index({ eventKey: 1 }, { unique: true, sparse: true });

export const SettlementWithdrawalModel = createModel(
  "SettlementWithdrawal",
  settlementWithdrawalSchema,
  COLLECTIONS.settlements,
);
