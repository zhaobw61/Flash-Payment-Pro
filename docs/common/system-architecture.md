# 系统架构（当前实现 + 演进建议）

## 1. 文档状态

1. 本文是 `REFERENCE`（参考文档），用于说明“现在怎么跑”和“后面怎么演进”。
2. 若与执行清单冲突，以 `docs/step2-3/shared-v1-execution.md` 为准。

## 2. 当前已实现架构（2026-03）

仓库结构：

```text
/
├── apps/
│   ├── web/         # 买家支付页 + 联调页
│   ├── merchant/    # 商户端
│   └── admin/       # 管理端
├── services/
│   └── api/         # Express API + 监听控制面
├── contracts/
│   └── tron/        # SharedPayment 合约
└── docs/
```

当前链路：

1. 商户创建项目/订单/固定收款码（API）。
2. 买家通过 `/pay` 或 `/fixed-pay/:paymentLinkId` 支付。
3. 链上事件由 scanner 处理，写入支付记录并确认订单。
4. 写入 Webhook delivery 记录，并异步触发回调投递。
5. 商户在钱包侧发起提现，后端记录并由扫块补偿。

## 3. 进程模型（建议生产口径）

1. `api` 进程：HTTP 接口、鉴权、配置、查询。
2. `scanner` 进程：扫块、事件解析、入账幂等。

推荐启动方式：

```bash
node services/api/src/server.js
node services/api/src/scanner.js
```

说明：

1. 开发阶段可单机运行，但生产建议 API 与 scanner 分离。
2. 扫块完整性以 `scanner_batches` 与游标状态为准。
3. scanner 主循环当前采用串行 `loop + sleep + backoff`，不再使用固定 `setInterval` 触发。
4. 监听器运行状态额外暴露 `lastDelayMs / nextRunAt / lastTickDurationMs / consecutiveFailures`，便于管理端观测退避与故障恢复。

## 3.1 PM2 多进程执行口径（当前实现）

1. 扫块由 `scanner_locks` 控制数据库锁，同一时刻仅一个 worker 持有某合约扫描权限。
2. 扫块游标与批次审计分别落在 `scanner_cursors / scanner_batches`，跨进程共享。
3. 公共限流使用 Mongo 集合 `public_rate_limits` 保存窗口计数，多个 PM2 worker 共用同一份限流状态。
4. Webhook delivery 支持数据库领取执行：同一条 delivery 只有一个 worker 能抢到并发起 HTTP 投递。
5. API 与 scanner 进程都会启动 delivery worker，持续领取 `pending / retrying / stale delivering` 任务，避免 delivery 仅依赖创建它的那个进程。
6. 领取超时后允许其他 worker 重新接手，避免投递进程异常退出后任务永久卡死。

## 4. 关键数据域

1. 商户与项目：`merchants`、`projects`
2. 交易域：`orders`、`payments`、`payment_links`
3. 回调域：`webhooks`、`webhook_deliveries`
4. 提现域：`settlement_withdrawals`
5. 限流域：`public_rate_limits`
6. 扫块域：`scanner_cursors`、`scanner_locks`、`scanner_batches`

## 5. 安全与稳定性原则

1. 订单与支付记录必须幂等。
2. Webhook 必须可追踪、可重试、可验签。
3. Webhook 不应阻塞扫块主路径；监听器当前仅负责入库与异步触发 delivery。
4. Webhook 投递需要请求超时与领取超时协同配置，避免慢回调造成重复投递窗口。
5. 扫块必须可续扫、可审计、可核对业务字段。
6. 商户提现交易不走后端代发，降低私钥托管风险。
7. 金额换算统一以数据库 `tokens.decimals` 配置为唯一标准，不使用固定 6 位精度假设。

## 6. 演进建议（非当前范围）

1. 已确认后续按“跨链平台”直接重构，不再沿“每条链一套 env”的方式继续扩张。
2. 详细拆分步骤见 `docs/common/cross-chain-refactor-plan.md`。
3. 当前执行进度见 `docs/common/cross-chain-progress.md`。
4. 多链扩展将通过 adapter 与多任务 scanner 落地，扫描任务需按 `chain + network + contractType + contractAddress` 独立运行。
5. Webhook 自动重试队列与更完整退避策略可在跨链重构稳定后继续增强。
6. 指标与告警系统接入（扫块失败率、回调失败率、堆积量）仍建议后续补齐。
