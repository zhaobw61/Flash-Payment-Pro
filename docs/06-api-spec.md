# 开放 API 规范

## 1. 设计原则

- 面向商户服务端调用
- 所有接口返回统一结构
- 所有写操作要求签名验证
- 所有列表接口支持分页
- 支付链接参数兼容支付页直连

首期范围：

- `Tron Nile`
- 原生代币 `TRX`
- `TronWeb` 相关地址与参数规范

## 2. 认证方式

开放 API 使用：

- `API Key`
- `timestamp`
- `nonce`
- `signature`

请求头建议如下：

```text
X-API-KEY
X-TIMESTAMP
X-NONCE
X-SIGNATURE
```

## 3. 返回结构

```json
{
  "code": 0,
  "message": "ok",
  "data": {}
}
```

分页结构建议：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "items": [],
    "page": 1,
    "pageSize": 20,
    "total": 100
  }
}
```

## 4. 商户接口

### 4.1 获取挑战消息

- `POST /api/auth/challenge`
- 用于生成钱包签名挑战消息

请求示例：

```json
{
  "walletAddress": "Txxx-or-0x123",
  "chain": "tron"
}
```

### 4.2 钱包登录 / 注册

- `POST /api/auth/login`
- 验证钱包签名并返回登录态

### 4.3 获取钱包选项

- `GET /api/wallets/options?chain=tron`

返回建议：

- `chain`
- `network`
- `wallets`

## 5. 项目接口

### 5.1 创建项目

- `POST /api/projects`

请求字段建议：

- `name`
- `chain`
- `network`
- `mode`
- `webhookUrl`
- `supportedTokens`
- `feeRate`
- `brandName`

### 5.2 查询项目列表

- `GET /api/projects`

### 5.3 查询项目详情

- `GET /api/projects/:projectId`

### 5.4 更新项目配置

- `PATCH /api/projects/:projectId`

### 5.5 禁用项目

- `POST /api/projects/:projectId/disable`

## 6. API 凭证接口

### 6.1 创建凭证

- `POST /api/projects/:projectId/credentials`

### 6.2 轮换凭证

- `POST /api/projects/:projectId/credentials/rotate`

### 6.3 查询凭证状态

- `GET /api/projects/:projectId/credentials`

## 7. 订单接口

### 7.1 创建支付订单

- `POST /api/orders`

请求字段建议：

- `projectId`
- `merchantOrderNo`
- `token`
- `amount`
- `extraData`
- `expiredAt`
- `redirect`
- `lang`

返回字段建议：

- `orderId`
- `status`
- `chain`
- `contractAddress`
- `payParams`
- `paymentUrl`

### 7.2 查询订单详情

- `GET /api/orders/:orderId`

### 7.3 按商户订单号查询

- `GET /api/orders/by-merchant-order-no/:merchantOrderNo`

### 7.4 查询订单列表

- `GET /api/orders`

## 8. 支付链接接口

### 8.1 创建支付链接

- `POST /api/payment-links`

请求字段建议：

- `projectId`
- `name`
- `amount`
- `token`
- `redirect`
- `brand`
- `lang`
- `inWallet`

返回字段建议：

- `paymentLinkId`
- `paymentUrl`
- `qrCodePayload`
- `mode`

### 8.2 查询支付链接列表

- `GET /api/payment-links`

### 8.3 查询支付链接详情

- `GET /api/payment-links/:paymentLinkId`

### 8.4 禁用支付链接

- `POST /api/payment-links/:paymentLinkId/disable`

## 9. 支付页参数规范

支付页示例：

```text
/pay?chainId=3448148188&projectId=xxx&amount=0.01&serialNo=ORDER001&deadline=1735689600&signature=0x...&redirect=https%3A%2F%2Fexample.com&brand=demo&in_wallet=1&lang=zh
```

参数约定：

- `chainId`：首期使用 `3448148188`
- `projectId`：项目标识
- `amount`：人类可读金额，例如 `0.01`
- `serialNo`：项目内唯一订单号
- `deadline`：签名过期时间
- `signature`：项目签名者生成的签名
- `token`：可选，首期默认 `TRX`
- `redirect`：支付成功后跳转地址
- `brand`：品牌名称
- `in_wallet`：移动端优先展示打开钱包
- `lang`：页面语言

## 10. 支付记录接口

### 8.1 查询支付记录列表

- `GET /api/payments`

支持按以下条件筛选：

- `projectId`
- `merchantOrderNo`
- `txHash`
- `status`
- `chain`

### 8.2 查询支付详情

- `GET /api/payments/:paymentId`

## 11. Webhook 接口

### 9.1 配置 Webhook

- `POST /api/projects/:projectId/webhook`

### 9.2 更新 Webhook

- `PATCH /api/projects/:projectId/webhook`

### 9.3 查询 Webhook 配置

- `GET /api/projects/:projectId/webhook`

### 9.4 查询回调记录

- `GET /api/projects/:projectId/webhook/deliveries`

### 9.5 重发回调

- `POST /api/projects/:projectId/webhook/deliveries/:deliveryId/retry`

## 12. 后台接口

### 10.1 审核商户

- `POST /admin/merchants/:merchantId/review`

### 10.2 审核项目

- `POST /admin/projects/:projectId/review`

### 10.3 人工补单

- `POST /admin/orders/:orderId/manual-reconcile`

### 10.4 重发任意回调

- `POST /admin/webhook/deliveries/:deliveryId/retry`

## 13. 错误码规范

建议统一错误码区间：

- `0`：成功
- `1000-1999`：认证与权限错误
- `2000-2999`：商户与项目错误
- `3000-3999`：订单与支付错误
- `4000-4999`：Webhook 错误
- `5000-5999`：系统与链节点错误

示例：

- `1001`：签名无效
- `1002`：API Key 不存在
- `2001`：项目不存在
- `2002`：项目已禁用
- `3001`：订单不存在
- `3002`：支付金额不匹配
- `3003`：钱包网络不匹配
- `3004`：支付链接已失效
- `4001`：Webhook 地址不可用
- `5001`：链节点异常

## 14. 验收标准

- 接口覆盖商户接入、项目管理、订单、支付、Webhook、后台
- 字段命名和错误码可供前后端直接联调
- 支持商户使用 API 独立完成下单、查询和回调管理
- 支持商户生成专属支付链接与二维码
