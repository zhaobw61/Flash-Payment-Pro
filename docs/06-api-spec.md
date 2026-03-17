# 开放 API 规范（Shared V1）

## 1. 范围与约束

当前仅支持：

- `Tron Nile`
- 原生代币 `TRX`
- `shared` 公共合约模式
- 资金托管 + 商户手动提款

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

### 5.2 查询项目列表
- `GET /api/projects`

### 5.3 查询项目详情
- `GET /api/projects/:projectId`

### 5.4 更新项目
- `PATCH /api/projects/:projectId`

### 5.5 禁用项目
- `POST /api/projects/:projectId/disable`

## 6. 订单与支付接口

### 6.1 创建订单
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

### 6.5 发起链上支付（后端代发）
- `POST /api/tron/contracts/shared/pay`

### 6.6 查询交易详情
- `GET /api/tron/tx/:txHash`

### 6.7 查询 serial 是否已使用
- `GET /api/tron/contracts/shared/serial-used?contractAddress=...&serialNo=...`

## 7. 监听器接口

### 7.1 启动监听
- `POST /api/tron/listener/start`

### 7.2 停止监听
- `POST /api/tron/listener/stop`

### 7.3 查询监听状态
- `GET /api/tron/listener/status`

### 7.4 读取 Tron 配置
- `GET /api/tron/config`

## 8. 支付记录接口

### 8.1 查询支付记录列表
- `GET /api/payments`

### 8.2 查询支付记录详情
- `GET /api/payments/:paymentId`

## 9. Webhook 接口

### 9.1 创建配置
- `POST /api/projects/:projectId/webhook`

### 9.2 更新配置
- `PATCH /api/projects/:projectId/webhook`

### 9.3 查询配置
- `GET /api/projects/:projectId/webhook`

### 9.4 查询投递记录
- `GET /api/projects/:projectId/webhook/deliveries`

### 9.5 重试投递
- `POST /api/projects/:projectId/webhook/deliveries/:deliveryId/retry`

## 10. 提款相关接口（本轮新增目标）

> 说明：以下接口为“本轮代码改造目标”，用于匹配最新合约托管模型。

### 10.1 查询商户合约余额
- `GET /api/tron/contracts/shared/merchant-balance?contractAddress=...&merchant=...&token=...`

### 10.2 商户提款（后端代发）
- `POST /api/tron/contracts/shared/withdraw`

请求示例：

```json
{
  "contractAddress": "TN...",
  "token": "TRX",
  "amount": "1000000"
}
```

### 10.3 查询 owner 手续费余额
- `GET /api/tron/contracts/shared/owner-fee-balance?contractAddress=...&token=...`

### 10.4 owner 提款手续费余额
- `POST /api/tron/contracts/shared/owner-withdraw-fees`

## 11. 支付页参数规范

支付页示例：

```text
/pay?chainId=3448148188&contractAddress=TN...&projectId=proj_xxx&recipient=TN...&amount=10000000&serialNo=MO-10001&deadline=1773729945&signature=0x...
```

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

## 12. 错误码建议

- `0`：成功
- `2000-2999`：商户/项目错误
- `3000-3999`：订单/支付错误
- `4000-4999`：Webhook 错误
- `5000-5999`：系统/链节点错误

示例：

- `2001`：项目不存在
- `2002`：项目已禁用
- `2004`：项目不归属当前商户
- `3001`：订单不存在或参数缺失
- `3002`：重复商户订单号
- `5001`：链上调用异常

## 13. 验收要求

- 商户可独立完成：创建项目 -> 下单 -> 支付 -> 状态确认 -> Webhook 查询
- 监听可稳定把订单从 `pending` 更新为 `confirmed`
- 支付后资金进入合约托管余额
- 支持商户提款与 owner 提手续费余额（新增目标）
