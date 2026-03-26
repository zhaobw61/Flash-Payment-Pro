# Flash Payment 最新项目总结（2026-03-23）

## 1. 项目当前状态（结论版）

当前项目已从“单链参数散落在 env”的实现，切换为“配置中心驱动的多链多网络架构”：

1. 服务端 `.env` 已极简化，仅保留运行基础项（数据库、管理员密钥、日志等）。
2. 链网络、合约、扫描任务、链私钥等均通过 Mongo 配置中心管理。
3. 支付主链路（项目 -> 订单/固定链接 -> 支付确认 -> webhook -> 提现）已统一按 `chain/network` 执行。
4. Tron 链路已完整可用；EVM 侧已完成适配骨架、扫描任务骨架与依赖（`ethers`）接入。

## 2. 配置中心化落地结果

核心集合：

1. `chain_networks`：链网络配置（rpc、apiKey、nativeToken、confirmations、默认网络等）。
2. `chain_contracts`：链上业务合约（含 `shared_payment`）。
3. `scanner_tasks`：扫块任务配置（起始块、批大小、间隔、确认数等）。

当前影响：

1. 部署和运行不再区分 `nile/mainnet` 独立 env 文件。
2. 通过配置中心可在单实例服务内同时支持多链多网络并行任务。
3. Scanner 与 API 进程已通过任务注册机制解耦，支持 PM2 多进程部署策略。

## 3. 业务与数据一致性现状

1. 下单金额精度按数据库代币精度统一换算。
2. 商户端、管理端、Web 端支付记录均补充了币种与金额显示规则。
3. 支付历史公开查询已支持 challenge + 签名校验 + 限流。
4. 提现记录已支持商户/管理员维度追踪。
5. Webhook 已具备异步队列、失败重试、投递记录。

## 4. 工程与脚本现状

根命令已清理为“按能力”组织：

1. 运行类：`dev:*`、`start:*`、`pm2:*`
2. 诊断类：`status`、`doctor`、`verify:shared-contract`
3. 质量类：`check:*`、`check:all`
4. 测试类：`test:backend`（新增自动化全量后端回归）

## 5. 今日补齐项（本次交付）

1. 新增并扩充文档：
   - `docs/common/latest-project-summary.md`
   - `docs/common/operations-manual.md`
   - `docs/common/deployment-manual.md`
   - `docs/common/backend-onboarding-guide.md`
2. 后端 controller/service 导出函数补齐 JSDoc，并修复 destructuring 注释格式问题。
3. 新增自动化后端回归：
   - `test/backend/full-suite.mjs`
   - `test/backend/README.md`
   - `test/backend/TEST_REPORT.md`（执行后生成）

## 6. 当前剩余重点（非阻塞）

1. EVM 支付与提现链路继续从“骨架”推进到“生产可用”。
2. 补齐更多链（BSC/ETH）真实网络配置模板与批量初始化脚本。
3. 持续扩展回归场景（异常链上回执、重试风暴、并发订单压测）。

## 7. 2026-03-24 新增：跨电脑无缝部署能力

1. 新增服务器统一部署脚本：`scripts/ops/deploy-server.sh`（拉代码、安装、构建、重启、健康检查一体化）。
2. 新增 GitHub Actions 工作流：`.github/workflows/deploy-server.yml`（push main 自动部署，支持手动触发）。
3. 新增文档：`docs/common/github-server-auto-deploy.md`（含 Secrets/Variables 配置与回滚步骤）。
4. 部署环境新增关键配置：`PUBLIC_WEB_BASE_URL`，用于后端返回完整支付/收款链接。

## 8. 2026-03-26 新增：灵活金额/链币收款链接

1. 支付链接新增 `mode=fixed|flexible`，其中 `flexible` 支持买家自主选择链路（项目）、币种（含原生币）和任意金额。
2. 后端新增灵活模式公开下单能力：`POST /api/public/payment-links/:paymentLinkId/orders` 在灵活模式下接收 `projectId/token/amount` 参数创建真实订单。
3. 商户端“固定收款”升级为“收款链接管理”，支持创建/编辑灵活模式链接并配置可选项目集合。
4. 买家页 `/fixed-pay/:paymentLinkId` 升级为通用收款页：固定模式保持原行为，灵活模式新增链路/币种/金额选择后再进入签名支付。
