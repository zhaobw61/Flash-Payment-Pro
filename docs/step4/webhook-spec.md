# Webhook 规范

## 1. 设计目标

Webhook 用于把平台内支付、项目与风控相关事件实时通知给商户系统。

要求：

- 异步投递
- 可签名验证
- 可重试
- 可追踪
- 可手动重发

## 2. 事件类型

首期至少支持：

- `payment.confirmed`
- `payment.failed`
- `project.created`
- `webhook.disabled`

后续可扩展：

- `payment.pending`
- `payment.expired`
- `project.disabled`

## 3. 回调地址配置

Webhook 为项目级配置，支持：

- 单个主回调地址
- 配置事件类型白名单
- 配置超时时间
- 配置签名密钥

## 4. 请求格式

### 4.1 方法与 Header

- 方法：`POST`
- `Content-Type: application/json`
- `X-Webhook-Event`
- `X-Webhook-Timestamp`
- `X-Webhook-Nonce`
- `X-Webhook-Signature`

### 4.2 Payload 结构

```json
{
  "eventId": "wh_123",
  "eventType": "payment.confirmed",
  "occurredAt": "2026-03-17T10:00:00Z",
  "merchantId": "m_001",
  "projectId": "p_001",
  "data": {}
}
```

## 5. `payment.confirmed` 载荷

建议最小字段：

```json
{
  "eventId": "wh_123",
  "eventType": "payment.confirmed",
  "occurredAt": "2026-03-17T10:00:00Z",
  "merchantId": "m_001",
  "projectId": "p_001",
  "data": {
    "orderId": "o_001",
    "merchantOrderNo": "ORDER-1001",
    "chain": "bsc",
    "token": "0xToken",
    "amount": "1000000",
    "status": "confirmed",
    "txHash": "0xabc",
    "payer": "0xpayer",
    "confirmations": 12
  }
}
```

## 6. 签名算法

建议签名原文：

```text
timestamp + "." + nonce + "." + rawBody
```

签名方式建议：

- `HMAC-SHA256`

平台使用项目级 `secret` 生成签名，商户使用相同 `secret` 验证。

## 7. 成功判定

平台默认以下条件视为成功：

- HTTP 状态码为 `2xx`

如需更严格标准，可后续增加响应体约定，但首期不强依赖。

## 8. 重试策略

建议采用指数退避或固定阶梯：

- 第 1 次：立即发送
- 第 2 次：1 分钟后
- 第 3 次：5 分钟后
- 第 4 次：15 分钟后
- 第 5 次：1 小时后
- 第 6 次：6 小时后

达到最大重试次数后：

- 标记为 `failed`
- 记录告警
- 支持后台手动重发

## 9. 幂等要求

商户需基于以下字段做幂等处理：

- `eventId`

平台内部也需保证：

- 同一事件不会重复创建多个 delivery 结果
- 手动重发保留新的 attempt 记录，但不改变事件主标识

## 10. 禁用规则

Webhook 可在以下情况下自动禁用：

- 连续多次签名验证失败
- 连续长时间超时
- 返回明确不可用状态码

禁用后平台应触发：

- `webhook.disabled`
- 后台告警
- 商户平台提示

## 11. 监控与日志

平台需要记录：

- 请求头摘要
- 请求体摘要
- 响应码
- 响应体摘要
- 重试次数
- 最终状态

## 12. 验收标准

- 商户可以验证签名、识别事件、处理重试
- 平台可以查看每次投递明细
- 失败回调支持自动重试和人工重发
