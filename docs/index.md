# 文档导航（2026-03，当前执行口径）

## A. 公共文档

1. `docs/common/product-overview.md`：产品范围与角色职责（Shared V1）
2. `docs/common/system-architecture.md`：系统架构草案
3. `docs/common/vercel-github-auto-deploy.md`：apps/* 的 Vercel + GitHub 自动部署说明
4. `docs/common/admin-console.md`：管理端（apps/admin）登录与功能说明

## B. Step 1 文档

1. `docs/step1/contract-design.md`：合约设计（SharedPayment 当前版）
2. `docs/step1/sharedpayment-method-guide.md`：SharedPayment 方法参数/返回/示例
3. `scripts/sync-tron-artifacts.mjs`：合约编译产物 ABI 同步脚本（api/web/merchant/admin 四端）

## C. Step 2 / Step 3 文档

1. `docs/step2-3/api-spec.md`：后端接口规范
2. `docs/step2-3/shared-v1-execution.md`：当前唯一执行清单
3. `docs/step2-3/acceptance-manual.md`：基础验收流程（含 order/fixed 双模式）
4. `docs/step2-3/step2-step3-acceptance.md`：Step2/Step3 验收细节

## D. Step 4 文档

1. `docs/step4/webhook-spec.md`：Webhook 规范
2. `docs/step4/step4-webhook-acceptance.md`：Step4 Webhook 验收手册

## E. 归档文档（非当前执行基线）

1. `docs/archive/business-flow.md`：历史全量流程草案（含冻结内容）
2. `docs/archive/backend-design.md`：后端设计草案
3. `docs/archive/frontend-planning.md`：前端规划草案
4. `docs/archive/admin-operations.md`：后台运营草案
5. `docs/archive/roadmap.md`：历史路线图（归档）
6. `docs/archive/dev-schedule.md`：历史排期（归档）

## F. 统一规则

- 若文档之间冲突，以 `docs/step2-3/shared-v1-execution.md` 为准。
- 当前只做 `Tron Nile + TRX + Shared`。
- 工厂合约 / 代理合约 / 独立合约部署不在当前执行范围。
- 提现链路口径：商户在前端钱包侧发链上提现；后端仅记录提现结果，扫块负责补偿入库。
