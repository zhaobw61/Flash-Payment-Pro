# Webhook 规范（Shared V1 生效版）

## 1. 适用范围

1. 网络：`Tron Nile`
2. 模式：`shared`
3. 触发来源：订单确认、手工测试回调
4. 口径来源：`services/api/src/services/WebhookService.js`

## 2. 事件类型（当前实现）

1. `payment.confirmed`：订单确认后触发。
2. `webhook.test`：商户手工触发测试投递（`POST /api/projects/:projectId/webhook/test`）。

说明：
1. 文档中出现的其他事件类型（如 `payment.failed`）当前版本未启用。
2. 如需新增事件，必须先更新 `api-spec` 与本文件，再落代码。

## 3. 配置接口

1. `POST /api/projects/:projectId/webhook`：创建/覆盖配置。
2. `PATCH /api/projects/:projectId/webhook`：更新配置。
3. `GET /api/projects/:projectId/webhook`：查询配置（`secret` 脱敏返回）。

配置字段：

1. `url: string` 回调地址。
2. `secret: string` 签名密钥（可为空）。
3. `enabled: boolean` 是否启用。

## 4. 投递请求格式

请求方法：`POST`  
`Content-Type: application/json`

请求头（当前实现）：

1. `x-flash-payment-event`
2. `x-flash-payment-delivery-id`
3. `x-flash-payment-signature`（仅当配置了 `secret` 时发送）
4. `x-flash-payment-timestamp`（仅当配置了 `secret` 时发送）

Payload 结构：

```json
{
  "id": "wh_xxx",
  "eventType": "payment.confirmed",
  "payload": {},
  "createdAt": "2026-03-20T10:00:00.000Z"
}
```

## 5. 签名算法（当前实现）

签名明文：

```text
${timestamp}.${body}
```

签名算法：

1. `HMAC-SHA256`
2. 输出小写 16 进制字符串

伪代码：

```js
const body = JSON.stringify(payload);
const timestamp = String(Date.now());
const canonical = `${timestamp}.${body}`;
const signature = hmacSha256(secret, canonical); // hex
```

## 6. 成功/失败判定

成功：

1. 商户回调返回 HTTP `2xx`
2. delivery 状态更新为 `success`

失败：

1. 非 `2xx` 或网络异常
2. delivery 状态更新为 `failed`
3. 记录 `responseCode` 和 `errorMessage`

## 7. 重试规则（当前实现）

当前为“手动重试”模式：

1. `POST /api/projects/:projectId/webhook/deliveries/:deliveryId/retry`
2. 每次重试 `attempt + 1`
3. 状态先标记 `retrying`，随后根据结果更新为 `success/failed`

权限校验：

1. 必须是项目归属商户
2. `deliveryId` 必须属于当前 `projectId`

## 8. 投递记录查询

1. 商户侧：`GET /api/projects/:projectId/webhook/deliveries`
2. 管理端侧：`GET /api/admin/webhook-deliveries`

常用字段：

1. `deliveryId`
2. `projectId`
3. `eventType`
4. `attempt`
5. `status`
6. `responseCode`
7. `errorMessage`
8. `createdAt`

## 9. 商户验签示例

```js
import crypto from "crypto";

function verify({ timestamp, signature, rawBody, secret }) {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
```

## 10. 与历史文档差异（避免混用）

1. 当前不使用 `X-Webhook-*` 头，统一使用 `x-flash-payment-*`。
2. 当前签名不含 `nonce`，只使用 `timestamp + body`。
3. 当前未启用自动重试队列，仅提供手动重试入口。
