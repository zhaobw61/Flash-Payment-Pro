# 开放 API 规范（Shared V1）

## 1. 范围与约束

当前仅支持：

- `Tron Nile`
- 原生代币 `TRX`
- `shared` 公共合约模式
- 资金托管 + 商户手动提款
- 两种收款模式：`order`（按单支付）与 `fixed`（固定收款）

### 1.1 术语口径（与产品概览一致）

- `shared`：共享合约模式。
- `order`：按单支付，一次下单对应一次性 `paymentUrl`。
- `fixed`：固定收款，长期入口为 `checkoutUrl`，每次支付由后端新建订单并返回新的 `paymentUrl`。
- 监听器（Listener）与扫块器（Scanner）：监听器负责控制与状态，扫块器负责区块扫描与事件入账。
- `Webhook` 与“回调”：同一概念。
- TRX 原生币：`token=""` 表示原生 TRX。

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

- `/api/projects`、`/api/orders`、`/api/payment-links`、`/api/payments`、`/api/projects/*/webhook*` 需要商户请求头。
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
  "network": "nile"
}
```

限制说明：

- 按商户项目上限控制（字段：`merchants.projectLimit`，默认 `2`）。
- 按商户创建频率限制（默认 `60s` 内最多 `5` 次）。

### 5.2 查询项目列表
- `GET /api/projects`

### 5.3 查询项目详情
- `GET /api/projects/:projectId`

### 5.4 更新项目
- `PATCH /api/projects/:projectId`

### 5.5 禁用项目
- `POST /api/projects/:projectId/disable`

## 6. 订单与支付接口

### 6.1 按单支付：创建订单
- `POST /api/orders`

请求示例：

```json
{
  "projectId": "proj_xxx",
  "merchantOrderNo": "MO-10001",
  "amount": "10",
  "token": "TRX"
}
```

返回重点字段：

- `mode`（固定为 `order`）
- `orderId`
- `status`
- `payParams`
- `paymentUrl`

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

## 7. 固定收款接口（fixed）

### 7.1 商户创建固定收款码
- `POST /api/payment-links`

请求示例：

```json
{
  "projectId": "proj_xxx",
  "name": "苹果 10 元/斤",
  "amount": "10",
  "token": "TRX"
}
```

返回重点字段：

- `mode`（固定为 `fixed`，存储在 paymentLink）
- `paymentLinkId`
- `checkoutUrl`（固定入口，可长期复用）
- `paymentUrl`（当前等同于 `checkoutUrl`）

### 7.2 商户查询固定收款码列表
- `GET /api/payment-links?projectId=...`

### 7.3 买家侧读取固定收款信息（公开）
- `GET /api/public/payment-links/:paymentLinkId`

返回重点字段：

- `mode`（固定为 `fixed`）
- `paymentLinkId`
- `name`
- `amount`
- `token`
- `checkoutUrl`

### 7.4 买家侧基于固定收款码创建新订单（公开）
- `POST /api/public/payment-links/:paymentLinkId/orders`

返回重点字段：

- `mode`（固定为 `fixed`）
- `orderId`
- `merchantOrderNo`（系统自动生成，固定前缀 `FL-...`）
- `paymentUrl`（本次支付的一次性链接）
- `fixedLinkId`

## 8. 监听器接口

### 8.1 启动监听
- `POST /api/tron/listener/start`

### 8.2 停止监听
- `POST /api/tron/listener/stop`

### 8.3 查询监听状态
- `GET /api/tron/listener/status`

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

### 9.2 查询支付记录详情
- `GET /api/payments/:paymentId`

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

回调请求头说明（服务端投递到商户）：

- `x-flash-payment-event`：事件类型（如 `payment.confirmed`）。
- `x-flash-payment-delivery-id`：投递ID，用于幂等与追踪。
- `x-flash-payment-signature`：签名（HMAC-SHA256，对 `${timestamp}.${body}` 计算）。
- `x-flash-payment-timestamp`：毫秒时间戳（配合 `signature` 防重放）。

## 11. 提款相关接口（当前状态说明）

> 说明：当前资金与提款主链路已通过 `SharedPayment` 合约与 `test/step6` 下的 `TronWeb` 脚本完成验收。
> 以下后端接口仍属于预留接口说明，尚未作为当前最终验收主入口。

### 11.1 查询商户合约余额
- `GET /api/tron/contracts/shared/merchant-balance?contractAddress=...&merchant=...&token=...`

### 11.2 商户提款（后端代发）
- `POST /api/tron/contracts/shared/withdraw`

请求示例：

```json
{
  "contractAddress": "TN...",
  "token": "TRX",
  "amount": "1000000"
}
```

### 11.3 查询 owner 手续费余额
- `GET /api/tron/contracts/shared/owner-fee-balance?contractAddress=...&token=...`

### 11.4 owner 提款手续费余额
- `POST /api/tron/contracts/shared/owner-withdraw-fees`

## 12. 支付页参数规范

支付页示例：

```text
/pay?chainId=3448148188&contractAddress=TN...&projectId=proj_xxx&recipient=TN...&amount=10000000&serialNo=MO-10001&deadline=1773729945&signature=0x...
```

固定收款进入支付页时，额外会带：

- `flow=fixed`
- `fixedLinkId=plink_xxx`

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
- `5001`：链上调用异常

## 14. 验收要求

- 商户可独立完成：创建项目 -> 下单 -> 支付 -> 状态确认 -> Webhook 查询
- 商户可独立完成：创建固定收款码 -> 买家打开 -> 自动创建新订单 -> 支付
- 监听可稳定把订单从 `pending` 更新为 `confirmed`
- 支付后资金进入合约托管余额
- 支持商户提款与 owner 提手续费余额（新增目标）
