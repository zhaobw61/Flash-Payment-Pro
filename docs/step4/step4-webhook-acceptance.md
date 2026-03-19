# Step4（Webhook）流程验收手册（Shared V1）

适用范围：
- 网络：`Tron Nile`
- 模式：`shared`
- 目标：验证“真实投递 + 可验签 + 失败可追踪 + 可重试 + 权限正确”

---

## 1. 验收目标

1. 订单确认后会触发真实 HTTP Webhook 投递。
2. 商户侧可使用 `x-flash-payment-signature + x-flash-payment-timestamp` 完成验签。
3. 非 `2xx` 会记录失败状态（含 `responseCode/errorMessage`）。
4. 商户可手动重试失败投递并转为成功。
5. 重试接口具备权限校验（项目归属 + delivery 归属）。

---

## 2. 前置准备

1. 已完成 Step2 + Step3，能稳定把订单从 `pending` 推到 `confirmed`。
2. API 服务已启动：

```bash
npm run dev:api
```

3. 准备变量（先替换）：

```js
const BASE = "http://localhost:3000";
const WALLET = "T你的商户钱包地址";
const CHAIN = "tron";
const PROJECT_ID = "proj_xxx";
const WEBHOOK_SECRET = "step4-secret-001";

const merchantHeaders = {
  "Content-Type": "application/json",
  "x-merchant-wallet": WALLET,
  "x-merchant-chain": CHAIN
};
```

---

## 3. 启动本地回调接收服务（验签）

新建一个本地服务（例如 `http://127.0.0.1:8787/hook`）：

```js
import crypto from "crypto";
import express from "express";

const app = express();
const SECRET = "step4-secret-001";
const PORT = 8787;

app.use(express.raw({ type: "application/json" }));

function hmac(message) {
  return crypto.createHmac("sha256", SECRET).update(message).digest("hex");
}

app.post("/hook", (req, res) => {
  const timestamp = req.header("x-flash-payment-timestamp") || "";
  const signature = req.header("x-flash-payment-signature") || "";
  const deliveryId = req.header("x-flash-payment-delivery-id") || "";
  const eventType = req.header("x-flash-payment-event") || "";
  const rawBody = req.body.toString("utf8");

  const expected = hmac(`${timestamp}.${rawBody}`);
  const ok =
    expected.length === signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));

  console.log("[webhook]", {
    deliveryId,
    eventType,
    timestamp,
    signatureOk: ok
  });

  if (!ok) return res.status(401).json({ ok: false, message: "invalid signature" });
  return res.status(200).json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Webhook receiver listening: http://127.0.0.1:${PORT}/hook`);
});
```

通过标准：
1. 能看到请求进入日志。
2. `signatureOk=true`。

---

## 4. 配置项目 Webhook

```js
const saveWebhookRes = await fetch(`${BASE}/api/projects/${PROJECT_ID}/webhook`, {
  method: "POST",
  headers: merchantHeaders,
  body: JSON.stringify({
    url: "http://127.0.0.1:8787/hook",
    secret: WEBHOOK_SECRET,
    enabled: true
  })
});
const saveWebhookData = await saveWebhookRes.json();
console.log(saveWebhookData);
```

通过标准：
1. `code=0`
2. 返回配置 `enabled=true`

---

## 5. 触发一笔已确认支付

按 Step2/Step3 再创建一笔新订单并完成链上支付，等订单到 `confirmed`。  
（这里不重复写完整下单/支付参数，直接复用 `docs/step2-3/step2-step3-acceptance.md`）

通过标准：
1. 本地回调服务收到 `payment.confirmed`。
2. 验签通过（`signatureOk=true`）。

---

## 6. 查询投递记录（成功路径）

```js
const listRes = await fetch(`${BASE}/api/projects/${PROJECT_ID}/webhook/deliveries`, {
  headers: {
    "x-merchant-wallet": WALLET,
    "x-merchant-chain": CHAIN
  }
});
const listData = await listRes.json();
console.log(listData);
```

检查点：
1. `code=0`
2. 最新记录 `eventType=payment.confirmed`
3. `status=success`
4. `attempt=1`
5. `responseCode=200`

---

## 7. 失败与重试验收

### 7.1 制造失败

把 webhook 地址改成会返回 `500` 的地址（或临时关掉接收服务）：

```js
await fetch(`${BASE}/api/projects/${PROJECT_ID}/webhook`, {
  method: "PATCH",
  headers: merchantHeaders,
  body: JSON.stringify({
    url: "http://127.0.0.1:8787/hook-fail",
    enabled: true
  })
});
```

然后再触发一笔新支付并确认。

检查点（查 deliveries）：
1. 最新记录 `status=failed`
2. `responseCode` 为非 2xx（或网络异常时为空）
3. `errorMessage` 有值

### 7.2 手动重试成功

先把 webhook 改回可用地址，再重试：

```js
// 改回正常地址
await fetch(`${BASE}/api/projects/${PROJECT_ID}/webhook`, {
  method: "PATCH",
  headers: merchantHeaders,
  body: JSON.stringify({
    url: "http://127.0.0.1:8787/hook",
    enabled: true
  })
});

// 假设 DELIVERY_ID 来自上一步失败记录
const retryRes = await fetch(
  `${BASE}/api/projects/${PROJECT_ID}/webhook/deliveries/${DELIVERY_ID}/retry`,
  {
    method: "POST",
    headers: {
      "x-merchant-wallet": WALLET,
      "x-merchant-chain": CHAIN
    }
  }
);
const retryData = await retryRes.json();
console.log(retryData);
```

检查点：
1. `code=0`
2. `status=success`
3. `attempt` 比失败前 +1

---

## 8. 权限验收（必须）

### 8.1 非项目商户重试

使用其他商户钱包调用：

```js
const wrongMerchantRetryRes = await fetch(
  `${BASE}/api/projects/${PROJECT_ID}/webhook/deliveries/${DELIVERY_ID}/retry`,
  {
    method: "POST",
    headers: {
      "x-merchant-wallet": "T其他商户钱包",
      "x-merchant-chain": "tron"
    }
  }
);
const wrongMerchantRetryData = await wrongMerchantRetryRes.json();
console.log(wrongMerchantRetryData);
```

预期：
1. `code=2004`
2. `message=project is not owned by current merchant`

### 8.2 delivery 不属于 project

在同一商户下，拿另一个项目的 `deliveryId` 调当前 `projectId`：

预期：
1. `code=4002`
2. `message=delivery not found`

---

## 9. Step4 通过标准（最终）

1. 真实投递成功并可验签。
2. 失败路径有记录（`failed + responseCode/errorMessage`）。
3. 重试可成功并体现 `attempt` 递增。
4. 非归属商户无法重试（`2004`）。
5. delivery/project 不匹配不可重试（`4002`）。

---

## 10. 验收记录模板

1. 验收日期：
2. 环境（本地/测试）：
3. 项目ID：
4. 成功投递 deliveryId：
5. 失败投递 deliveryId：
6. 重试后状态：
7. 验签结果：
8. 权限校验结果：
9. 结论：通过/不通过
