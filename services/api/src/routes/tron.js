import { Router } from "express";
import {
  getFactoryProject,
  getListener,
  getSharedSerialUsed,
  getTronConfig,
  getTxInfo,
  postFactoryCreateProject,
  postSharedPay,
  postStartListener,
  postStopListener,
} from "../controllers/tronController.js";

const router = Router();

// 接口用途：读取 Tron 集成配置。
// 传参说明：无。
router.get("/api/tron/config", getTronConfig);

// 接口用途：启动 Tron 链上事件监听任务。
// 传参说明：请求体：contractAddress(可选，未传则用环境配置地址)。
router.post("/api/tron/listener/start", postStartListener);
// 接口用途：停止 Tron 链上事件监听任务。
// 传参说明：请求体：无。
router.post("/api/tron/listener/stop", postStopListener);
// 接口用途：查询 Tron 监听器运行状态。
// 传参说明：无。
router.get("/api/tron/listener/status", getListener);

// 接口用途：调用共享合约 pay 方法发起链上支付。
// 传参说明：请求体：contractAddress/token/amount/serialNo/deadline/signature(必填)、callValue/feeLimit(可选)。
router.post("/api/tron/contracts/shared/pay", postSharedPay);
// 接口用途：查询共享合约某 serialNo 是否已使用。
// 传参说明：查询参数：contractAddress(必填)、serialNo(必填)。
router.get("/api/tron/contracts/shared/serial-used", getSharedSerialUsed);

// 接口用途：调用工厂合约创建项目合约。
// 传参说明：请求体：factoryAddress/projectId/name/admin/signer(必填)、feeLimit(可选)。
router.post("/api/tron/contracts/factory/create-project", postFactoryCreateProject);
// 接口用途：读取工厂合约中的项目地址绑定。
// 传参说明：查询参数：factoryAddress(必填)、projectId(必填)。
router.get("/api/tron/contracts/factory/project", getFactoryProject);

// 接口用途：查询链上交易详情与回执。
// 传参说明：路径参数：txHash。
router.get("/api/tron/tx/:txHash", getTxInfo);

export default router;
