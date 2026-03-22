import TronWeb from "tronweb";
import mongoose from "mongoose";

import { connectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { getDefaultChainNetwork, listChainContracts, resolveChainNetworkScope } from "../src/services/ChainConfigService.js";
import {
  OrderModel,
  PaymentLinkModel,
  PaymentModel,
  ProjectModel,
  ScannerBatchModel,
  ScannerCursorModel,
  ScannerLockModel,
  SettlementWithdrawalModel,
  WebhookDeliveryModel,
} from "../src/models/index.js";

function parseArgs(argv) {
  const result = {
    from: "",
    to: "",
    chain: "",
    network: "",
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const token = String(argv[i] || "");
    if (token === "--dry-run") {
      result.dryRun = true;
      continue;
    }
    if ((token === "--from" || token === "-f") && argv[i + 1]) {
      result.from = String(argv[i + 1] || "").trim();
      i += 1;
      continue;
    }
    if ((token === "--to" || token === "-t") && argv[i + 1]) {
      result.to = String(argv[i + 1] || "").trim();
      i += 1;
      continue;
    }
    if (token === "--chain" && argv[i + 1]) {
      result.chain = String(argv[i + 1] || "").trim();
      i += 1;
      continue;
    }
    if (token === "--network" && argv[i + 1]) {
      result.network = String(argv[i + 1] || "").trim();
      i += 1;
      continue;
    }
    if (token === "--help" || token === "-h") {
      result.help = true;
      continue;
    }
  }
  return result;
}

function usage() {
  return [
    "Usage:",
    "  node services/api/scripts/replaceSharedContractAddress.mjs [--chain tron] [--network nile] [--to <NEW_ADDRESS>] [--from <OLD_ADDRESS[,OLD_ADDRESS2...]>] [--dry-run]",
    "",
    "Notes:",
    "  NEW_ADDRESS defaults to active chain_contracts(shared_payment) in config center",
    "  --from omitted => auto-detect all historical non-latest contract addresses in DB",
    "  script keeps merchants/projects documents, but updates project.contractAddress to latest",
    "  script clears old-contract related historical data: orders/payment_links/payments/settlements/webhook_deliveries/scanner_*",
    "  --dry-run only prints affected counts without writing DB",
  ].join("\n");
}

function isHex41(value) {
  return /^41[0-9a-fA-F]{40}$/.test(String(value || "").trim());
}

function isHex0x(value) {
  return /^0x[0-9a-fA-F]{40}$/.test(String(value || "").trim());
}

function normalizeAddress(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    if (isHex41(raw)) return raw.toLowerCase();
    if (isHex0x(raw)) return `41${raw.slice(2).toLowerCase()}`;
    const hex = String(TronWeb.utils.address.toHex(raw) || "").trim();
    if (isHex41(hex)) return hex.toLowerCase();
  } catch {
    // ignore
  }
  return raw;
}

function expandCandidates(address) {
  const raw = String(address || "").trim();
  const normalized = normalizeAddress(raw);
  const candidates = new Set();
  if (!raw) return [];
  candidates.add(raw);
  candidates.add(raw.toLowerCase());
  if (normalized && isHex41(normalized)) {
    candidates.add(normalized);
    candidates.add(`0x${normalized.slice(2)}`);
    try {
      const base58 = String(TronWeb.utils.address.fromHex(normalized) || "").trim();
      if (base58) {
        candidates.add(base58);
        candidates.add(base58.toLowerCase());
      }
    } catch {
      // ignore
    }
  }
  return [...candidates].filter(Boolean);
}

function splitFromArg(value) {
  return String(value || "")
    .split(",")
    .map((item) => String(item || "").trim())
    .filter(Boolean);
}

function uniqueNonEmpty(items) {
  return [...new Set((items || []).map((item) => String(item || "").trim()).filter(Boolean))];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  await connectDatabase(env.mongodbUri);
  const scope = args.chain || args.network
    ? await resolveChainNetworkScope(args.chain, args.network, { includeInactive: false, includeSensitive: false })
    : await getDefaultChainNetwork();
  const configuredContracts = await listChainContracts({
    includeInactive: false,
    chain: scope.chain,
    network: scope.network,
  });
  const activeSharedContract = configuredContracts.find((item) => String(item.contractType || "").trim() === "shared_payment");
  const toAddress = String(args.to || activeSharedContract?.address || "").trim();
  if (!toAddress) {
    throw new Error(
      `shared_payment active contract is empty for ${scope.chain}/${scope.network}; set it in config center or pass --to`,
    );
  }
  const normalizedTo = normalizeAddress(toAddress);
  if (!normalizedTo) throw new Error(`invalid --to address: ${toAddress}`);

  const explicitFromList = splitFromArg(args.from);
  let fromAddressesRaw = [];
  if (explicitFromList.length) {
    fromAddressesRaw = explicitFromList;
  } else {
    const [projectContracts, settlementContracts, cursorContracts, lockContracts, batchContracts] = await Promise.all([
      ProjectModel.distinct("contractAddress", { contractAddress: { $exists: true, $ne: "" } }),
      SettlementWithdrawalModel.distinct("contractAddress", { contractAddress: { $exists: true, $ne: "" } }),
      ScannerCursorModel.distinct("contractAddress", { contractAddress: { $exists: true, $ne: "" } }),
      ScannerLockModel.distinct("contractAddress", { contractAddress: { $exists: true, $ne: "" } }),
      ScannerBatchModel.distinct("contractAddress", { contractAddress: { $exists: true, $ne: "" } }),
    ]);
    fromAddressesRaw = uniqueNonEmpty([
      ...(projectContracts || []),
      ...(settlementContracts || []),
      ...(cursorContracts || []),
      ...(lockContracts || []),
      ...(batchContracts || []),
    ]);
  }

  const fromAddresses = uniqueNonEmpty(fromAddressesRaw).filter((addr) => {
    const normalized = normalizeAddress(addr);
    if (!normalized) return false;
    return normalized !== normalizedTo;
  });
  if (!fromAddresses.length) {
    console.log(
      JSON.stringify(
        {
          message: "no historical contract address detected, nothing to migrate",
          to: toAddress,
          normalizedTo,
          dryRun: args.dryRun,
        },
        null,
        2,
      ),
    );
    return;
  }

  const fromCandidates = uniqueNonEmpty(fromAddresses.flatMap((addr) => expandCandidates(addr)));
  const now = new Date().toISOString();
  const projectFilter = { contractAddress: { $in: fromCandidates } };
  const [projectDocs, cursorDocs, lockDocs, batchDocs] = await Promise.all([
    ProjectModel.find(projectFilter).select({ _id: 1, projectId: 1, contractAddress: 1 }).lean().exec(),
    ScannerCursorModel.find({ contractAddress: { $in: fromCandidates } }).lean().exec(),
    ScannerLockModel.find({ contractAddress: { $in: fromCandidates } }).lean().exec(),
    ScannerBatchModel.find({ contractAddress: { $in: fromCandidates } }).lean().exec(),
  ]);

  const affectedProjectIds = uniqueNonEmpty(projectDocs.map((doc) => doc.projectId));
  const settlementFilter = affectedProjectIds.length
    ? {
        $or: [{ contractAddress: { $in: fromCandidates } }, { projectId: { $in: affectedProjectIds } }],
      }
    : { contractAddress: { $in: fromCandidates } };

  const [orderCount, paymentLinkCount, paymentCount, settlementCount, deliveryCount] = await Promise.all([
    affectedProjectIds.length ? OrderModel.countDocuments({ projectId: { $in: affectedProjectIds } }) : Promise.resolve(0),
    affectedProjectIds.length
      ? PaymentLinkModel.countDocuments({ projectId: { $in: affectedProjectIds } })
      : Promise.resolve(0),
    affectedProjectIds.length ? PaymentModel.countDocuments({ projectId: { $in: affectedProjectIds } }) : Promise.resolve(0),
    SettlementWithdrawalModel.countDocuments(settlementFilter),
    affectedProjectIds.length
      ? WebhookDeliveryModel.countDocuments({ projectId: { $in: affectedProjectIds } })
      : Promise.resolve(0),
  ]);

  const preview = {
    from: fromAddresses,
    to: toAddress,
    chain: scope.chain,
    network: scope.network,
    normalizedTo,
    dryRun: args.dryRun,
    matchedOldContracts: fromCandidates.length,
    affected: {
      projectsToUpdate: projectDocs.length,
      affectedProjectIds: affectedProjectIds.length,
      ordersToDelete: Number(orderCount || 0),
      paymentLinksToDelete: Number(paymentLinkCount || 0),
      paymentsToDelete: Number(paymentCount || 0),
      settlementWithdrawalsToDelete: Number(settlementCount || 0),
      webhookDeliveriesToDelete: Number(deliveryCount || 0),
      scannerCursors: cursorDocs.length,
      scannerLocks: lockDocs.length,
      scannerBatches: batchDocs.length,
    },
  };
  console.log(JSON.stringify(preview, null, 2));

  if (args.dryRun) return;

  const projectWrite = await ProjectModel.updateMany(projectFilter, {
    $set: { contractAddress: toAddress, updatedAt: now },
  }).exec();
  const orderDelete = affectedProjectIds.length
    ? await OrderModel.deleteMany({ projectId: { $in: affectedProjectIds } }).exec()
    : { deletedCount: 0 };
  const paymentLinkDelete = affectedProjectIds.length
    ? await PaymentLinkModel.deleteMany({ projectId: { $in: affectedProjectIds } }).exec()
    : { deletedCount: 0 };
  const paymentDelete = affectedProjectIds.length
    ? await PaymentModel.deleteMany({ projectId: { $in: affectedProjectIds } }).exec()
    : { deletedCount: 0 };
  const webhookDeliveryDelete = affectedProjectIds.length
    ? await WebhookDeliveryModel.deleteMany({ projectId: { $in: affectedProjectIds } }).exec()
    : { deletedCount: 0 };
  const settlementDelete = await SettlementWithdrawalModel.deleteMany(settlementFilter).exec();

  const cursorDelete = await ScannerCursorModel.deleteMany({ contractAddress: { $in: fromCandidates } }).exec();
  const lockDelete = await ScannerLockModel.deleteMany({ contractAddress: { $in: fromCandidates } }).exec();
  const batchDelete = await ScannerBatchModel.deleteMany({ contractAddress: { $in: fromCandidates } }).exec();

  console.log(
    JSON.stringify(
      {
        updated: {
          projects: Number(projectWrite?.modifiedCount || 0),
        },
        deleted: {
          orders: Number(orderDelete?.deletedCount || 0),
          paymentLinks: Number(paymentLinkDelete?.deletedCount || 0),
          payments: Number(paymentDelete?.deletedCount || 0),
          settlementWithdrawals: Number(settlementDelete?.deletedCount || 0),
          webhookDeliveries: Number(webhookDeliveryDelete?.deletedCount || 0),
          scannerCursors: Number(cursorDelete?.deletedCount || 0),
          scannerLocks: Number(lockDelete?.deletedCount || 0),
          scannerBatches: Number(batchDelete?.deletedCount || 0),
        },
        reminders: [
          `脚本已按配置中心 ${scope.chain}/${scope.network} 的 shared_payment 地址（或 --to）作为新合约地址执行`,
          "请重启 API 与 scanner 进程",
          "商户与项目主体数据保留，历史订单/链接/支付/提现与扫块审计已按旧合约清理",
        ],
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(`[replaceSharedContractAddress] ${error?.message || error}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
  });
