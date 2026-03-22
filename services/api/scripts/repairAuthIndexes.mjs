import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { ChallengeModel, MerchantModel } from "../src/models/index.js";

const TARGET_CHALLENGE_INDEX_NAME = "walletAddress_1_chain_1_network_1_purpose_1";
const TARGET_CHALLENGE_INDEX_KEY = {
  walletAddress: 1,
  chain: 1,
  network: 1,
  purpose: 1,
};

function maskMongoUri(uri) {
  return String(uri || "").replace(/\/\/([^:@/]+):([^@/]+)@/, "//***:***@");
}

function isSameIndexKey(actual, expected) {
  const actualEntries = Object.entries(actual || {});
  const expectedEntries = Object.entries(expected || {});
  if (actualEntries.length !== expectedEntries.length) return false;
  return expectedEntries.every(([key, value]) => actual[key] === value);
}

async function dropLegacyChallengeIndexes() {
  const indexes = await ChallengeModel.collection.indexes();
  let dropped = 0;

  for (const item of indexes) {
    const name = String(item?.name || "").trim();
    if (!name || name === "_id_") continue;

    const key = item?.key || {};
    const isWalletScoped = Object.prototype.hasOwnProperty.call(key, "walletAddress");
    if (!isWalletScoped) continue;

    const isTarget = isSameIndexKey(key, TARGET_CHALLENGE_INDEX_KEY) && item?.unique === true;
    if (isTarget) continue;

    await ChallengeModel.collection.dropIndex(name);
    dropped += 1;
    // eslint-disable-next-line no-console
    console.log(`[repair-auth-indexes] dropped legacy challenge index ${name}`);
  }

  if (dropped === 0) {
    // eslint-disable-next-line no-console
    console.log("[repair-auth-indexes] no legacy challenge indexes to drop");
  }
}

async function ensureTargetIndexes() {
  await MerchantModel.createIndexes();
  await ChallengeModel.collection.createIndex(TARGET_CHALLENGE_INDEX_KEY, {
    name: TARGET_CHALLENGE_INDEX_NAME,
    unique: true,
  });
  // eslint-disable-next-line no-console
  console.log("[repair-auth-indexes] ensured merchant/challenge indexes");
}

async function main() {
  const mongoUri = String(env.mongodbUri || "").trim();
  if (!mongoUri) {
    throw new Error("MONGODB_URI is required");
  }

  // eslint-disable-next-line no-console
  console.log(`[repair-auth-indexes] connecting ${maskMongoUri(mongoUri)}`);
  await mongoose.connect(mongoUri);

  try {
    await dropLegacyChallengeIndexes();
    await ensureTargetIndexes();
    // eslint-disable-next-line no-console
    console.log("[repair-auth-indexes] done");
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("[repair-auth-indexes] failed", error);
  process.exit(1);
});
