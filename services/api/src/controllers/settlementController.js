import { fail, ok } from "../utils/response.js";
import {
  createSettlementWithdrawalRecord,
  getDailyReconciliation,
  getSettlementBalances,
  listSettlementWithdrawals,
} from "../services/SettlementService.js";

/**
 * getSettlementBalancesController 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getSettlementBalancesController(req, res) {
  try {
    return ok(
      res,
      await getSettlementBalances({
        merchant: req.merchant,
        projectId: req.query.projectId,
      }),
    );
  } catch (error) {
    if (Number(error?.code) === 2001) return fail(res, 2001, error.message);
    if (Number(error?.code) === 2004) return fail(res, 2004, error.message);
    return fail(res, 5001, error.message || "failed to query settlement balances", {}, 500);
  }
}

/**
 * postSettlementWithdraw 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postSettlementWithdraw(req, res) {
  try {
    return ok(
      res,
      await createSettlementWithdrawalRecord({
        merchant: req.merchant,
        payload: req.body || {},
      }),
    );
  } catch (error) {
    if (Number(error?.code) === 2001) return fail(res, 2001, error.message);
    if (Number(error?.code) === 2004) return fail(res, 2004, error.message);
    if (Number(error?.code) === 3006) return fail(res, 3006, error.message);
    if (Number(error?.code) === 3008) return fail(res, 3008, error.message);
    if (Number(error?.code) === 3011) return fail(res, 3011, error.message);
    return fail(res, 5001, error.message || "withdraw failed", {}, 500);
  }
}

/**
 * getSettlementWithdrawals 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getSettlementWithdrawals(req, res) {
  return ok(res, await listSettlementWithdrawals(req.query || {}, req.merchant.merchantId));
}

/**
 * getDailyReconciliationController 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getDailyReconciliationController(req, res) {
  return ok(
    res,
    await getDailyReconciliation({
      merchantId: req.merchant.merchantId,
      projectId: req.query.projectId,
      chain: req.query.chain,
      network: req.query.network,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
    }),
  );
}

