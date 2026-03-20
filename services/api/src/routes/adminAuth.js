import { Router } from "express";
import { getAdminMe, postAdminLogin, postAdminLogout, postAdminRegister } from "../controllers/adminAuthController.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import { attachAdmin } from "../middlewares/adminAuth.js";

const router = Router();

// 接口用途：管理员账号密码登录，返回 JWT 访问令牌。
// 传参说明：body: username/password(均必填)。
router.post("/api/admin/auth/login", asyncHandler(postAdminLogin));
// 接口用途：管理员注册（仅后端手工调用，不接入前端页面）。
// 传参说明：header: x-admin-register-key；body: username/password/displayName。
router.post("/api/admin/auth/register", asyncHandler(postAdminRegister));
// 接口用途：获取当前管理员信息。
// 鉴权说明：Authorization: Bearer <admin_jwt>。
router.get("/api/admin/auth/me", asyncHandler(attachAdmin), asyncHandler(getAdminMe));
router.post("/api/admin/auth/logout", asyncHandler(postAdminLogout));

export default router;
