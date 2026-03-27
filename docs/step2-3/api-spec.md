# 开放 API 规范（Shared V1）

## 1. 范围与约束

当前仅支持：

- `Tron Nile`
- 原生代币 `TRX` 与 `TRC20`（如 USDT）
- `shared` 公共合约模式
- 资金托管 + 商户手动提款
- 收款模式：`order`（按单支付）与 `payment-link`（`fixed` 固定 / `flexible` 灵活）

金额口径（重要）：

- 所有业务入参 `amount` 均视为“人类可读金额字符串”，例如 `1`、`1.5`、`12.3456`。
- 后端在创建订单、创建固定收款码、发起提现记录时，统一以数据库 `tokens.decimals` 配置为唯一标准，将 `amount` 转换为最小单位。
- 不再使用固定 `6` 位小数规则推导所有代币金额。
- 若传入小数位数超过该代币配置的 `decimals`，接口返回 `3006 invalid amount`。

运行口径（性能 / 多进程）：

- 监听器当前采用串行 `loop + sleep + backoff` 模式执行扫块，不再依赖固定 `setInterval`。
- Webhook delivery 在订单确认后先写入 `webhook_deliveries`，再异步触发投递，不阻塞扫块主路径。
- Webhook delivery 由后台 worker 持续领取 `pending / retrying / stale delivering` 任务；即使创建 delivery 的进程退出，其他 worker 也会继续消费。
- 公共接口限流状态存储在 Mongo，可适配 PM2 多进程部署。
- Webhook delivery 支持数据库领取执行，避免多进程环境重复投递同一条回调。
- 买家支付历史在返回页内项目补充信息时使用批量项目查询，不再逐条读取项目详情。

### 1.1 术语口径（与产品概览一致）

- `shared`：共享合约模式。
- `order`：按单支付，一次下单对应一次性 `paymentUrl`。
- `fixed`：固定收款，长期入口为 `checkoutUrl`，每次支付由后端新建订单并返回新的 `paymentUrl`。
- `flexible`：灵活收款，买家在收款页选择链路（项目）、币种（含原生币）与金额后创建订单。
- 监听器（Listener）与扫块器（Scanner）：监听器负责控制与状态，扫块器负责区块扫描与事件入账。
- `Webhook` 与“回调”：同一概念。
- TRX 原生币：`token=""` 表示原生 TRX。
- TRC20：`tokenAddress` 为 Tron Base58 地址（后端会转换为链上签名需要的地址格式）。

手续费规则（默认）：

- 支付手续费：`15 bps`（千五）
- 提款手续费：`15 bps`（千五）

## 2. 统一返回结构

```json
{
  "code": 0,
  "message": "ok",
  "data": {}
}
```

## 3. 商户识别（当前实现）

当前服务通过请求头识别商户（开发联调模式）：

```text
x-merchant-wallet
x-merchant-chain
```

说明：

- `/api/projects`、`/api/orders`、`/api/payment-links`、`/api/payments`、`/api/settlements`、`/api/reconciliation`、`/api/projects/*/webhook*` 需要商户请求头。
- `/api/public/payment-links/*`、`/api/tron/*`、`/api/system/*` 不需要商户请求头。

## 4. 认证接口

### 4.1 获取挑战消息
- `POST /api/auth/challenge`

### 4.2 钱包登录
- `POST /api/auth/login`

### 4.3 钱包选项
- `GET /api/wallets/options?chain=tron`

## 5. 项目接口

### 5.1 创建项目
- `POST /api/projects`

请求示例：

```json
{
  "name": "demo project",
  "mode": "shared",
  "chain": "tron",
  "network": "nile",
  "supportEmail": "support@example.com",
  "supportTelegram": "@flashpay_support"
}
```

限制说明：

- 按商户项目上限控制（字段：`merchants.projectLimit`，默认 `2`）。
- 按商户创建频率限制（默认 `60s` 内最多 `5` 次）。

### 5.2 查询项目列表
- `GET /api/projects`
- 常用 query：`page/pageSize/keyword/status`

### 5.3 查询项目详情
- `GET /api/projects/:projectId`

### 5.4 更新项目
- `PATCH /api/projects/:projectId`
- 可更新字段补充：`name / brandName / recipientAddress / supportEmail / supportTelegram`

### 5.5 禁用项目
- `POST /api/projects/:projectId/disable`

### 5.6 启用项目
- `POST /api/projects/:projectId/enable`
- `PATCH /api/projects/:projectId/enable`（兼容）

## 6. 订单与支付接口

### 6.1 按单支付：创建订单
- `POST /api/orders`

请求示例：

```json
{
  "projectId": "proj_xxx",
  "merchantOrderNo": "MO-10001",
  "amount": "10",
  "token": "TRX",
  "redirect": "https://merchant.example.com/pay/success"
}
```

返回重点字段：

- `mode`（固定为 `order`）
- `orderId`
- `status`
- `payParams`
- `paymentUrl`

金额说明：

- `amount`：标准化后的展示金额字符串。
- `amountSun`：按数据库代币配置 `decimals` 计算出的最小单位金额；命名沿用历史字段名，不代表所有币种都必须是 `sun` 精度。

### 6.1.1 查询订单列表
- `GET /api/orders`
- 常用 query：`projectId/status/merchantOrderNo/dateFrom/dateTo/page/pageSize`

### 6.2 查询订单详情
- `GET /api/orders/:orderId`

### 6.3 按商户订单号查询
- `GET /api/orders/by-merchant-order-no/:merchantOrderNo?projectId=...`

### 6.4 查询订单状态
- `GET /api/orders/:orderId/status`

### 6.5 发起链上支付（后端代发，调试用）
- `POST /api/tron/contracts/shared/pay`

### 6.6 查询交易详情
- `GET /api/tron/tx/:txHash`

### 6.7 查询 serial 是否已使用
- `GET /api/tron/contracts/shared/serial-used?contractAddress=...&serialNo=...`

## 7. 收款链接接口（fixed / flexible）

### 7.1 商户创建收款链接
- `POST /api/payment-links`

`fixed` 请求示例：

```json
{
  "projectId": "proj_xxx",
  "name": "苹果 10 元/斤",
  "amount": "10",
  "token": "TRX",
  "redirect": "https://merchant.example.com/pay/success"
}
```

`flexible` 请求示例：

```json
{
  "projectId": "proj_xxx",
  "projectIds": ["proj_xxx", "proj_yyy"],
  "mode": "flexible",
  "name": "多链灵活收银台",
  "redirect": "https://merchant.example.com/pay/success"
}
```

返回重点字段：

- `mode`（`fixed` 或 `flexible`）
- `paymentLinkId`
- `checkoutUrl`（固定入口，可长期复用）
- `paymentUrl`（当前等同于 `checkoutUrl`）
- `projectIds`（`flexible` 下为可选项目集合）

金额说明：

- `fixed`：`amount` 为商户输入的标准化展示金额，`amountSun` 为最小单位金额。
- `flexible`：链接本身不固化金额与代币，实际金额和代币在买家下单时确定。

### 7.2 商户查询收款链接列表
- `GET /api/payment-links?projectId=...`
- 常用 query：`status/keyword/page/pageSize`

### 7.3 买家侧读取收款链接信息（公开）
- `GET /api/public/payment-links/:paymentLinkId`

返回重点字段：

- `mode`（`fixed` 或 `flexible`）
- `paymentLinkId`
- `name`
- `amount`（`fixed` 有值）
- `token`（`fixed` 有值）
- `projectOptions`（`flexible` 返回，含 `projectId/chain/network/tokenOptions`）
- `checkoutUrl`
- `merchantSupport`
- `platformSupport`

### 7.4 买家侧基于收款链接创建新订单（公开）
- `POST /api/public/payment-links/:paymentLinkId/orders`

`fixed` 请求体示例：

```json
{}
```

`flexible` 请求体示例：

```json
{
  "projectId": "proj_xxx",
  "chain": "tron",
  "network": "nile",
  "token": "USDT",
  "tokenAddress": "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE",
  "amount": "2.25"
}
```

返回重点字段：

- `mode`（`fixed` 或 `flexible`）
- `orderId`
- `merchantOrderNo`（`fixed` 前缀 `FL-...`；`flexible` 前缀 `CL-...`）
- `paymentUrl`（本次支付的一次性链接）
- `fixedLinkId`
- `merchantSupport`
- `platformSupport`

说明：

1. `fixed` 下单不接受自定义 `projectId/token/amount`。
2. `flexible` 下单必须传 `projectId/token/amount`，否则返回 `3006`（如 amount 缺失/非法）。
3. `flexible` 仅允许在 `projectOptions` 暴露的活跃项目与币种范围内下单。

### 7.5 禁用收款链接
- `POST /api/payment-links/:paymentLinkId/disable`

### 7.6 启用收款链接
- `POST /api/payment-links/:paymentLinkId/enable`
- `PATCH /api/payment-links/:paymentLinkId/enable`（兼容）

### 7.7 编辑收款链接
- `PATCH /api/payment-links/:paymentLinkId`
- 可更新字段：
  - `fixed`：`name/amount/token/tokenAddress/redirect`
  - `flexible`：`name/projectId/projectIds/redirect`

请求示例：

```json
{
  "name": "苹果 12 元/斤",
  "amount": "12",
  "token": "TRX",
  "redirect": "https://merchant.example.com/pay/success-v2"
}
```

## 8. 监听器接口

### 8.1 启动监听
- `POST /api/tron/listener/start`

### 8.2 停止监听
- `POST /api/tron/listener/stop`

### 8.3 查询监听状态
- `GET /api/tron/listener/status`

返回补充字段：

- `lastDelayMs`
- `nextRunAt`
- `lastTickStartedAt`
- `lastTickEndedAt`
- `lastTickDurationMs`
- `consecutiveFailures`

### 8.4 查询扫块批次审计记录
- `GET /api/tron/listener/batches?contractAddress=...&limit=100`

返回重点字段（每条批次记录）：

- `recordType`：`batch` 或 `lifecycle`
- `lifecycleAction`：`start/stop`（仅 lifecycle 记录）
- `fromBlock/toBlock/latestConfirmedBlock`
- `status`：`success/failed/info`
- `eventsFetched/eventsParsed/businessMatched`
- `paymentsInserted/ordersConfirmed/idempotentSkipped`
- `hasBusinessData`
- `serialNos/txHashes`（审计样本）
- `startedAt/endedAt/durationMs`
- `errorMessage`

### 8.5 读取 Tron 配置
- `GET /api/tron/config`

## 9. 支付记录接口

### 9.1 查询支付记录列表
- `GET /api/payments`
- 常用 query：`projectId/status/token/merchantOrderNo/payer/dateFrom/dateTo/page/pageSize`

### 9.2 查询支付记录详情
- `GET /api/payments/:paymentId`

### 9.3 买家查询自己的支付历史（公开）
- `POST /api/public/payments/history/challenge`
- `POST /api/public/payments/history/query`

说明：

- 当前支付历史已收口为“签名查询”模式。
- `GET /api/public/payments/history?payer=...` 不再作为可用查询方式，应返回拒绝。

`challenge` 请求示例：

```json
{
  "walletAddress": "TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj",
  "chain": "tron"
}
```

`challenge` 返回重点字段：

- `challenge`

`query` 请求示例：

```json
{
  "walletAddress": "TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj",
  "chain": "tron",
  "message": "Flash Payment payment_history\\nchain=tron\\nwallet=TK...\\nnonce=...\\nts=...",
  "signature": "0x...",
  "page": 1,
  "pageSize": 20
}
```

返回重点字段：

- `items[].paymentId`
- `items[].orderId`
- `items[].merchantOrderNo`
- `items[].txHash`
- `items[].amount`
- `items[].fee`
- `items[].token`
- `items[].payer`
- `items[].recipient`
- `items[].merchantSupport`
- `items[].platformSupport`

说明：

1. 当前签名用途为 `payment_history`，与登录 challenge 分离。
2. 查询兼容 `Base58(T...) / 41... / 0x...` 三种 Tron 地址格式。
3. 签名 challenge 为一次性消息，验签成功后立即失效，防止重放。
4. 未签名的公共查询已禁用，避免仅凭钱包地址枚举买家历史记录。
5. 公共查询限流按 `IP + payer` 共享窗口计数，状态存于 Mongo，适配 PM2 多进程。

## 10. Webhook 接口

### 10.1 创建配置
- `POST /api/projects/:projectId/webhook`

### 10.2 更新配置
- `PATCH /api/projects/:projectId/webhook`

### 10.3 查询配置
- `GET /api/projects/:projectId/webhook`

### 10.4 查询投递记录
- `GET /api/projects/:projectId/webhook/deliveries`

### 10.5 重试投递
- `POST /api/projects/:projectId/webhook/deliveries/:deliveryId/retry`

### 10.6 发送测试回调
- `POST /api/projects/:projectId/webhook/test`

回调请求头说明（服务端投递到商户）：

- `x-flash-payment-event`：事件类型（如 `payment.confirmed`）。
- `x-flash-payment-delivery-id`：投递ID，用于幂等与追踪。
- `x-flash-payment-signature`：签名（HMAC-SHA256，对 `${timestamp}.${body}` 计算）。
- `x-flash-payment-timestamp`：毫秒时间戳（配合 `signature` 防重放）。

Webhook 执行口径补充：

1. 监听器在确认订单后仅负责写 delivery 记录并异步触发投递。
2. delivery 执行前需先在数据库领取，状态会进入 `delivering`。
3. 同一条 delivery 在多进程环境下只允许一个 worker 领取执行。
4. 若执行进程异常退出，领取超时后允许其他 worker 接手。

## 11. 提现与对账接口（当前执行口径）

提现交易由商户在前端钱包侧直接发起，后端不代发交易。  
后端接口仅用于记录提现结果与查询账务，扫块器会对 `MerchantWithdrawn` 事件做补偿入库。

### 11.1 查询可提余额
- `GET /api/settlements/balances`
- query：`projectId`（可选）

### 11.2 记录提现交易（商户链上发起后调用）
- `POST /api/settlements/withdraw`

请求示例：

```json
{
  "txid": "24ed92e7...",
  "projectId": "proj_xxx",
  "token": "TRX",
  "amount": "10",
  "amountSun": "10000000",
  "toAddress": "T..."
}
```

说明：
- `txid` 必填。
- `amount` 或 `amountSun` 至少一个必填。
- 若该交易已被扫块入库，接口会按幂等规则合并，不重复写记录。

### 11.3 查询提现记录
- `GET /api/settlements/withdrawals`
- query：`projectId/status/token/source/txid/toAddress/dateFrom/dateTo/page/pageSize`

### 11.4 按日对账汇总
- `GET /api/reconciliation/daily`
- query：`projectId/dateFrom/dateTo`

## 12. 支付页参数规范

支付页示例：

```text
/pay?chainId=3448148188&contractAddress=TN...&projectId=proj_xxx&recipient=TN...&amount=10000000&serialNo=MO-10001&deadline=1773729945&signature=0x...
```

固定收款进入支付页时，额外会带：

- `flow=fixed`
- `fixedLinkId=plink_xxx`

支付页还会带辅助支持信息：

- `merchantSupportEmail`
- `merchantSupportTelegram`
- `platformSupportEmail`
- `platformSupportTelegram`

参数说明：

- `chainId`：固定 `3448148188`
- `contractAddress`：共享合约地址
- `projectId`：项目标识
- `recipient`：商户收款地址（用于合约内部记账）
- `amount`：链上最小单位（sun）
- `serialNo`：订单号
- `deadline`：签名过期时间
- `token`：可选；空值或不传表示 `TRX`（原生币）
- `signature`：后端签名

## 12.1 系统支持信息接口

### 12.1.1 获取平台联系方式（公开）
- `GET /api/system/support`

返回示例：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "email": "platform@example.com",
    "telegram": "@flashpay_platform"
  }
}
```

支付成功后的页面行为：

- 若存在 `redirect` 参数（或固定收款码配置了跳转地址并写入支付参数），买家页展示 5 秒倒计时按钮并自动跳转到该地址，同时支持手动点击立即跳转。
- 若无 `redirect`，买家页默认倒计时后跳转到站点首页 `/`。
- 交易提交后（已拿到 `txid`）立即支付按钮隐藏，页面改为“等待链上确认”状态，防止重复提交交易。

## 13. 错误码建议

- `0`：成功
- `2000-2999`：商户/项目错误
- `3000-3999`：订单/支付错误
- `4000-4999`：Webhook 错误
- `5000-5999`：系统/链节点错误

示例：

- `2001`：项目不存在
- `2002`：项目已禁用
- `2004`：项目不归属当前商户
- `2008`：超出商户项目数量上限
- `2010`：创建项目请求过于频繁
- `3001`：订单不存在或参数缺失
- `3002`：重复商户订单号
- `3008`：不支持的代币
- `5001`：链上调用异常

## 14. 系统配置与代币选项接口

### 14.1 系统配置
- `GET /api/system/config`
- 返回链配置、监听配置、合约地址、`tokenOptions`。

### 14.2 系统代币列表
- `GET /api/system/tokens?includeInactive=true|false`

### 14.3 兼容代币列表接口
- `GET /api/tokens/options?includeInactive=true|false`

## 15. 验收要求

- 商户可独立完成：创建项目 -> 下单 -> 支付 -> 状态确认 -> Webhook 查询
- 商户可独立完成：创建固定收款链接 -> 买家打开 -> 自动创建新订单 -> 支付
- 商户可独立完成：创建灵活收款链接 -> 买家选择链路/币种/金额 -> 创建订单 -> 支付
- 监听可稳定把订单从 `pending` 更新为 `confirmed`
- 支付后资金进入合约托管余额
- 支持商户提款与 owner 提手续费余额（新增目标）

## 16. 管理端 API（新增）

鉴权方式：`Authorization: Bearer <admin_jwt>`。

登录与会话：

- `POST /api/admin/auth/register`（仅手动调用，需 `x-admin-register-key`）
- `POST /api/admin/auth/login`
- `GET /api/admin/auth/me`

运营查询：

- `GET /api/admin/dashboard/overview`
- `GET /api/admin/merchants?page=&pageSize=&keyword=&status=`
- `GET /api/admin/merchants/:merchantId`
- `PATCH /api/admin/merchants/:merchantId/project-limit`
- `PATCH /api/admin/merchants/:merchantId/tier`
- `POST /api/admin/merchants/:merchantId/reset-create-rate`
- `POST /api/admin/merchants/:merchantId/enable`
- `POST /api/admin/merchants/:merchantId/disable`
- `GET /api/admin/projects?page=&pageSize=&keyword=&status=&merchantId=`
- `POST /api/admin/projects/:projectId/enable`
- `POST /api/admin/projects/:projectId/disable`
- `GET /api/admin/payment-links?page=&pageSize=&merchantId=&projectId=&status=&keyword=`
- `POST /api/admin/payment-links/:paymentLinkId/enable`
- `POST /api/admin/payment-links/:paymentLinkId/disable`
- `GET /api/admin/orders?page=&pageSize=&merchantId=&projectId=&status=&merchantOrderNo=`
- `GET /api/admin/payments?page=&pageSize=&merchantId=&projectId=&status=&txHash=`
- `GET /api/admin/settlements/withdrawals?page=&pageSize=&merchantId=&projectId=&status=&token=`
- `GET /api/admin/webhook-deliveries?page=&pageSize=&projectId=&status=&eventType=`
- `POST /api/admin/webhook-deliveries/:deliveryId/retry`
- `GET /api/admin/scanner/batches?page=&pageSize=&recordType=&status=&contractAddress=`
- `GET /api/admin/tokens?includeInactive=true|false`
- `PATCH /api/admin/tokens/:code`
- `GET /api/admin/audit-logs?page=&pageSize=&adminId=&action=&targetType=&dateFrom=&dateTo=`

### 16.1 管理端代币配置更新参数

`PATCH /api/admin/tokens/:code` 可更新字段：

- `name`
- `symbol`
- `icon`
- `status`（`active` / `inactive`）
- `sort`（整数，>=0）
- `contractAddress`
- `decimals`（整数，>=0）

约束：

- `TRX` 不允许被设置为 `inactive`。

### 16.2 管理员操作审计（落库）

以下管理动作会写入审计日志（`admin_audit_logs`）：

- 商户：启用、禁用、项目上限调整、等级调整、频控重置
- 项目：启用、禁用
- Webhook：投递重试
- 代币：配置更新

审计记录核心字段：

- `logId`
- `adminId` / `username`
- `action`
- `targetType` / `targetId`
- `status`
- `ip` / `userAgent`
- `payload` / `result`
- `createdAt`
