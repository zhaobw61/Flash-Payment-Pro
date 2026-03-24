# 文档导航与生效规则（2026-03）

## 1. 文档分级（防止口径混乱）

`BASELINE（执行基线）`：

1. `docs/step2-3/shared-v1-execution.md`（唯一执行清单）
2. `docs/step2-3/api-spec.md`（接口口径）
3. `docs/step4/webhook-spec.md`（Webhook 口径）

`REFERENCE（参考说明）`：

1. `docs/common/product-overview.md`
2. `docs/common/system-architecture.md`
3. `docs/common/admin-console.md`
4. `docs/common/cross-chain-refactor-plan.md`
5. `docs/common/cross-chain-progress.md`
6. `docs/common/vercel-github-auto-deploy.md`
7. `docs/common/deploy-ubuntu-quickstart.md`
8. `docs/common/github-server-auto-deploy.md`
9. `docs/step1/contract-design.md`
10. `docs/step1/sharedpayment-method-guide.md`
11. `docs/step2-3/acceptance-manual.md`
12. `docs/step2-3/step2-step3-acceptance.md`
13. `docs/step4/step4-webhook-acceptance.md`

`ARCHIVE（历史归档，不作为开发依据）`：

1. `docs/archive/*`

## 2. 快速索引

公共文档：

1. `docs/common/product-overview.md`：产品范围与角色职责
2. `docs/common/system-architecture.md`：系统架构（当前实现 + 演进建议）
3. `docs/common/cross-chain-refactor-plan.md`：跨链重构拆分步骤
4. `docs/common/cross-chain-progress.md`：跨链重构进度追踪
5. `docs/common/latest-project-summary.md`：最新项目状态摘要
6. `docs/common/operations-manual.md`：运营/运维操作手册
7. `docs/common/deployment-manual.md`：部署与回滚手册
8. `docs/common/backend-onboarding-guide.md`：后端新人快速上手
9. `docs/common/deploy-ubuntu-quickstart.md`：Ubuntu 部署速查
10. `docs/common/github-server-auto-deploy.md`：跨电脑自动部署手册
11. `test/backend/README.md`：后端自动化回归说明
12. `test/backend/TEST_REPORT.md`：最近一次后端回归报告
13. `docs/common/vercel-github-auto-deploy.md`：`apps/*` 自动部署
14. `docs/common/admin-console.md`：管理端功能与登录

Step 1（合约）：

1. `docs/step1/contract-design.md`
2. `docs/step1/sharedpayment-method-guide.md`
3. `scripts/sync-tron-artifacts.mjs`（ABI 同步脚本）

Step 2/3（支付与监听）：

1. `docs/step2-3/shared-v1-execution.md`
2. `docs/step2-3/api-spec.md`
3. `docs/step2-3/acceptance-manual.md`
4. `docs/step2-3/step2-step3-acceptance.md`

Step 4（Webhook）：

1. `docs/step4/webhook-spec.md`
2. `docs/step4/step4-webhook-acceptance.md`

## 3. 统一规则（必须）

1. 文档冲突时，优先级：`shared-v1-execution` > `api-spec/webhook-spec` > 其他文档 > archive。
2. 当前仅做：`Tron Nile + shared + 托管收款 + TRX/TRC20 + 商户钱包链上提现`。
3. 工厂合约、代理合约、独立部署路线均不在当前执行范围。
4. 归档文档只能用于历史追溯，不能作为“现在该怎么做”的依据。

## 4. 2026-03-21 当日更新索引

1. 买家支付历史查询：见 `docs/step2-3/api-spec.md` 第 9 章新增公开历史查询接口。
2. 商户/平台联系方式：见 `docs/common/product-overview.md` 与 `docs/step2-3/api-spec.md`。
3. 管理端与商户端查询条件扩展、地址展示规则：见 `docs/common/admin-console.md`。
4. 三端地址组件与长文本复制组件显示口径：见 `docs/common/product-overview.md`。
5. 性能与 PM2 多进程口径：见 `docs/common/system-architecture.md`、`docs/common/admin-console.md` 与 `docs/step2-3/api-spec.md`。
6. API 环境变量补齐与 `.env.example` 对齐：见 `README.md` 与 `services/api/.env.example`。
7. API 运行模板与命令：见 `services/api/.env.example`、`README.md`、`services/api/README.md`。

## 5. 2026-03-22 跨链重构文档索引

1. 执行拆分：见 `docs/common/cross-chain-refactor-plan.md`。
2. 当前进度：见 `docs/common/cross-chain-progress.md`。
3. 当前结论：后续不继续沿“按链扩张 env”的方式演进，而是重构为“环境只分 test/prod，链网络配置入库，业务按 adapter 驱动”。

## 6. 2026-03-23 文档与测试更新

1. 新增后端自动化回归套件：`test/backend/full-suite.mjs`。
2. 新增后端测试说明与产物：`test/backend/README.md`、`test/backend/TEST_REPORT.md`。
3. 新增并扩写“最新总结 / 操作手册 / 部署手册 / 新人引导”四份文档。

## 7. 2026-03-24 自动部署能力更新

1. 新增服务器一键部署脚本：`scripts/ops/deploy-server.sh`。
2. 新增 GitHub Actions 工作流：`.github/workflows/deploy-server.yml`。
3. 新增跨电脑部署文档：`docs/common/github-server-auto-deploy.md`。
