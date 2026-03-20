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
4. 触发 Webhook 投递并记录 delivery。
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

## 4. 关键数据域

1. 商户与项目：`merchants`、`projects`
2. 交易域：`orders`、`payments`、`payment_links`
3. 回调域：`webhooks`、`webhook_deliveries`
4. 提现域：`settlement_withdrawals`
5. 扫块域：`scanner_cursors`、`scanner_locks`、`scanner_batches`

## 5. 安全与稳定性原则

1. 订单与支付记录必须幂等。
2. Webhook 必须可追踪、可重试、可验签。
3. 扫块必须可续扫、可审计、可核对业务字段。
4. 商户提现交易不走后端代发，降低私钥托管风险。

## 6. 演进建议（非当前范围）

1. 多链扩展（主网与其他链）按适配器拆分 scanner。
2. Webhook 自动重试队列与退避策略可后续加入。
3. 指标与告警系统接入（扫块失败率、回调失败率、堆积量）。
