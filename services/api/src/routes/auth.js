import { Router } from "express";
import { getWalletOptions, postChallenge, postLogin } from "../controllers/authController.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

// 接口用途：生成钱包登录挑战消息。
// 传参说明：请求体：walletAddress(必填)、chain(可选，默认 tron)。
router.post("/api/auth/challenge", asyncHandler(postChallenge));
// 接口用途：校验钱包签名并登录/注册商户。
// 传参说明：请求体：walletAddress(必填)、message(必填)、signature(必填)、chain(可选，默认 tron)。
router.post("/api/auth/login", asyncHandler(postLogin));
// 接口用途：查询指定链可用钱包列表。
// 传参说明：查询参数：chain(可选，默认 tron)。
router.get("/api/wallets/options", asyncHandler(getWalletOptions));

export default router;
