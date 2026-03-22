import { Router } from "express";
import {
  getListener,
  getListenerTasks,
  getListenerBatches,
  getSharedSerialUsed,
  getTronConfig,
  getTxInfo,
  postSharedPay,
  postStartListener,
  postStopListener,
} from "../controllers/tronController.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

// 接口用途：读取 Tron 专区配置（仅用于 Tron 调试/控制台）。
// 传参说明：query: network(可选，不传时使用当前默认 Tron 网络)。
router.get("/api/tron/config", asyncHandler(getTronConfig));

// 接口用途：启动 Tron 专区监听任务（调试入口，非主扫描路径）。
// 传参说明：请求体支持 task 参数模型：taskId/chain/network/contractType/contractAddress/startBlock/confirmations/intervalMs/batchSize/maxBatchesPerTick。
router.post("/api/tron/listener/start", asyncHandler(postStartListener));
// 接口用途：停止 Tron 专区监听任务（调试入口）。
// 传参说明：请求体支持 task 过滤模型：taskId/taskKey/chain/network/contractType/contractAddress；不传则停止全部 Tron 运行态任务。
router.post("/api/tron/listener/stop", asyncHandler(postStopListener));
// 接口用途：查询单条 Tron 专区监听器运行状态（兼容旧语义）。
// 传参说明：query 支持 taskId/taskKey/chain/network/contractType/contractAddress 过滤。
router.get("/api/tron/listener/status", asyncHandler(getListener));
// 接口用途：查询 Tron 专区监听器运行任务列表（推荐）。
// 传参说明：query 支持 taskId/taskKey/chain/network/contractType/contractAddress 过滤。
router.get("/api/tron/listener/tasks", asyncHandler(getListenerTasks));
// 接口用途：查询扫块批次审计记录。
// 传参说明：query: chain/network/contractAddress/status/recordType(可选)、limit(可选，默认100，最大500)。
router.get("/api/tron/listener/batches", asyncHandler(getListenerBatches));

// 接口用途：调用共享合约 pay 方法发起链上支付。
// 传参说明：请求体：contractAddress/projectId/recipient/token/amount/serialNo/deadline/signature(必填)、callValue/feeLimit(可选)。
router.post("/api/tron/contracts/shared/pay", asyncHandler(postSharedPay));
// 接口用途：查询共享合约某 serialNo 是否已使用。
// 传参说明：查询参数：serialNo(必填)、contractAddress(可选，不传时按 chain/network 的共享合约配置读取)、chain/network(可选)。
router.get("/api/tron/contracts/shared/serial-used", asyncHandler(getSharedSerialUsed));

// 接口用途：查询链上交易详情与回执。
// 传参说明：路径参数：txHash。
router.get("/api/tron/tx/:txHash", asyncHandler(getTxInfo));

export default router;
