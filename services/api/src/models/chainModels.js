import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

const chainNetworkSchema = new Schema(
  {
    chain: { type: String, required: true },
    family: { type: String, required: true },
    network: { type: String, required: true },
    chainId: { type: String, required: true },
    rpcUrl: { type: String, default: "" },
    apiKey: { type: String, default: "" },
    writePrivateKey: { type: String, default: "" },
    signerPrivateKey: { type: String, default: "" },
    explorerBaseUrl: { type: String, default: "" },
    nativeToken: { type: String, required: true },
    confirmations: { type: Number, default: 0 },
    status: { type: String, default: "active" },
    isDefault: { type: Boolean, default: false },
    sort: { type: Number, default: 100 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);

chainNetworkSchema.index({ chain: 1, network: 1 }, { unique: true });
chainNetworkSchema.index({ status: 1, family: 1, sort: 1, chain: 1, network: 1 });
chainNetworkSchema.index({ chain: 1, isDefault: 1 });

const chainContractSchema = new Schema(
  {
    chain: { type: String, required: true },
    network: { type: String, required: true },
    contractType: { type: String, required: true },
    address: { type: String, required: true },
    version: { type: String, default: "v1" },
    abiKey: { type: String, default: "" },
    status: { type: String, default: "active" },
    deployedAt: { type: String, default: "" },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);

chainContractSchema.index({ chain: 1, network: 1, contractType: 1 }, { unique: true });
chainContractSchema.index({ chain: 1, network: 1, status: 1, contractType: 1 });

const scannerTaskSchema = new Schema(
  {
    taskId: { type: String, required: true },
    chain: { type: String, required: true },
    network: { type: String, required: true },
    contractType: { type: String, required: true },
    contractAddress: { type: String, required: true },
    startBlock: { type: Number, default: 0 },
    confirmations: { type: Number, default: 0 },
    intervalMs: { type: Number, default: 3000 },
    batchSize: { type: Number, default: 200 },
    status: { type: String, default: "active" },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);

scannerTaskSchema.index({ taskId: 1 }, { unique: true });
scannerTaskSchema.index({ chain: 1, network: 1, status: 1, contractType: 1 });
scannerTaskSchema.index({ chain: 1, network: 1, contractAddress: 1 }, { unique: true });

export const ChainNetworkModel = createModel("ChainNetwork", chainNetworkSchema, COLLECTIONS.chainNetworks);
export const ChainContractModel = createModel("ChainContract", chainContractSchema, COLLECTIONS.chainContracts);
export const ScannerTaskModel = createModel("ScannerTask", scannerTaskSchema, COLLECTIONS.scannerTasks);
