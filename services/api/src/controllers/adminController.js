import {
  MerchantModel,
  OrderModel,
  PaymentModel,
  ProjectModel,
  ScannerBatchModel,
  SettlementWithdrawalModel,
  WebhookDeliveryModel,
} from "../models/index.js";
import { parsePagination, packPage } from "../utils/pagination.js";
import { fail, ok } from "../utils/response.js";

function buildDateQuery(filters = {}) {
  const dateFrom = String(filters.dateFrom || "").trim();
  const dateTo = String(filters.dateTo || "").trim();
  if (!dateFrom && !dateTo) return null;
  const query = {};
  if (dateFrom) query.$gte = dateFrom;
  if (dateTo) query.$lte = dateTo;
  return query;
}

function toRegex(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return null;
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function getPathValue(obj, path) {
  return String(path || "")
    .split(".")
    .filter(Boolean)
    .reduce((acc, key) => (acc && typeof acc === "object" ? acc[key] : undefined), obj);
}

async function enrichWithMerchant(items, merchantIdField = "merchantId") {
  const merchantIds = [...new Set(items.map((item) => getPathValue(item, merchantIdField)).filter(Boolean))];
  if (merchantIds.length === 0) return items;
  const merchants = await MerchantModel.find({ merchantId: { $in: merchantIds } })
    .select({ merchantId: 1, walletAddress: 1, tier: 1, status: 1 })
    .lean()
    .exec();
  const merchantMap = new Map(merchants.map((item) => [item.merchantId, item]));
  return items.map((item) => ({
    ...item,
    merchant: merchantMap.get(getPathValue(item, merchantIdField)) || null,
  }));
}

export async function getAdminDashboard(req, res) {
  const [merchantTotal, projectTotal, orderTotal, paymentTotal, pendingOrderTotal, withdrawalTotal] =
    await Promise.all([
      MerchantModel.countDocuments({}),
      ProjectModel.countDocuments({}),
      OrderModel.countDocuments({}),
      PaymentModel.countDocuments({}),
      OrderModel.countDocuments({ status: "pending" }),
      SettlementWithdrawalModel.countDocuments({}),
    ]);

  const latestBatch = await ScannerBatchModel.findOne({ recordType: "batch" })
    .sort({ createdAt: -1 })
    .lean()
    .exec();

  return ok(res, {
    merchantTotal,
    projectTotal,
    orderTotal,
    paymentTotal,
    pendingOrderTotal,
    withdrawalTotal,
    scanner: latestBatch
      ? {
          status: latestBatch.status,
          contractAddress: latestBatch.contractAddress,
          fromBlock: latestBatch.fromBlock,
          toBlock: latestBatch.toBlock,
          latestConfirmedBlock: latestBatch.latestConfirmedBlock,
          endedAt: latestBatch.endedAt,
        }
      : null,
  });
}

export async function getAdminMerchants(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const keywordRegex = toRegex(req.query?.keyword);
  const status = String(req.query?.status || "").trim();
  const query = {};
  if (status) query.status = status;
  if (keywordRegex) {
    query.$or = [{ merchantId: keywordRegex }, { walletAddress: keywordRegex }];
  }

  const [items, total] = await Promise.all([
    MerchantModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    MerchantModel.countDocuments(query),
  ]);
  return ok(res, packPage(items, total, page, pageSize));
}

export async function patchAdminMerchantProjectLimit(req, res) {
  const merchantId = String(req.params?.merchantId || "").trim();
  const projectLimit = Number(req.body?.projectLimit || 0);
  if (!merchantId) return fail(res, 1102, "merchantId is required");
  if (!Number.isFinite(projectLimit) || projectLimit < 1) {
    return fail(res, 1102, "projectLimit must be an integer >= 1");
  }

  const now = new Date().toISOString();
  const updated = await MerchantModel.findOneAndUpdate(
    { merchantId },
    { $set: { projectLimit: Math.trunc(projectLimit), updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!updated) return fail(res, 2001, "merchant not found");
  return ok(res, updated);
}

export async function getAdminProjects(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const keywordRegex = toRegex(req.query?.keyword);
  const status = String(req.query?.status || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  if (status) query.status = status;
  if (merchantId) query.merchantId = merchantId;
  if (keywordRegex) {
    query.$or = [{ projectId: keywordRegex }, { name: keywordRegex }, { contractAddress: keywordRegex }];
  }

  const [items, total] = await Promise.all([
    ProjectModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    ProjectModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

export async function postAdminProjectEnable(req, res) {
  const projectId = String(req.params?.projectId || "").trim();
  if (!projectId) return fail(res, 1102, "projectId is required");
  const now = new Date().toISOString();
  const project = await ProjectModel.findOneAndUpdate(
    { projectId },
    { $set: { status: "active", updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!project) return fail(res, 2001, "project not found");
  return ok(res, project);
}

export async function postAdminProjectDisable(req, res) {
  const projectId = String(req.params?.projectId || "").trim();
  if (!projectId) return fail(res, 1102, "projectId is required");
  const now = new Date().toISOString();
  const project = await ProjectModel.findOneAndUpdate(
    { projectId },
    { $set: { status: "disabled", updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!project) return fail(res, 2001, "project not found");
  return ok(res, project);
}

export async function getAdminOrders(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const merchantOrderNo = String(req.query?.merchantOrderNo || "").trim();
  const dateRange = buildDateQuery(req.query || {});

  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (merchantId) query.merchantId = merchantId;
  if (merchantOrderNo) query.merchantOrderNo = new RegExp(merchantOrderNo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    OrderModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    OrderModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

export async function getAdminPayments(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const txHash = String(req.query?.txHash || "").trim();
  const dateRange = buildDateQuery(req.query || {});

  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (merchantId) query.merchantId = merchantId;
  if (txHash) query.txHash = new RegExp(txHash.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    PaymentModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    PaymentModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

export async function getAdminWithdrawals(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const token = String(req.query?.token || "").trim();
  const dateRange = buildDateQuery(req.query || {});
  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (merchantId) query.merchantId = merchantId;
  if (token) query.token = token;
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    SettlementWithdrawalModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    SettlementWithdrawalModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

export async function getAdminWebhookDeliveries(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const eventType = String(req.query?.eventType || "").trim();
  const dateRange = buildDateQuery(req.query || {});
  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (eventType) query.eventType = eventType;
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    WebhookDeliveryModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    WebhookDeliveryModel.countDocuments(query),
  ]);

  const projectIds = [...new Set(items.map((item) => item.projectId).filter(Boolean))];
  const projects = await ProjectModel.find({ projectId: { $in: projectIds } })
    .select({ projectId: 1, merchantId: 1, name: 1 })
    .lean()
    .exec();
  const projectMap = new Map(projects.map((project) => [project.projectId, project]));
  const withProject = items.map((item) => ({
    ...item,
    project: projectMap.get(item.projectId) || null,
  }));

  return ok(res, packPage(await enrichWithMerchant(withProject, "project.merchantId"), total, page, pageSize));
}

export async function getAdminScannerBatches(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 50, maxPageSize: 200 });
  const query = {};
  const status = String(req.query?.status || "").trim();
  const contractAddress = String(req.query?.contractAddress || "").trim();
  const recordType = String(req.query?.recordType || "").trim();
  if (status) query.status = status;
  if (contractAddress) query.contractAddress = contractAddress;
  if (recordType) query.recordType = recordType;

  const [items, total] = await Promise.all([
    ScannerBatchModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    ScannerBatchModel.countDocuments(query),
  ]);
  return ok(res, packPage(items, total, page, pageSize));
}
