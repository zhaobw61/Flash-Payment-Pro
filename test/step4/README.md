# Step4 Webhook 验收流程

适用范围：
- 网络：`Tron Nile`
- 模式：`shared`
- 目标：验证“真实投递 + 可验签 + 失败可追踪 + 可重试 + 权限正确”

## 1. 验收目标

1. 订单确认后会触发真实 HTTP Webhook 投递。
2. 商户侧可使用 `x-flash-payment-signature + x-flash-payment-timestamp` 完成验签。
3. 非 `2xx` 会记录失败状态，包含 `responseCode/errorMessage`。
4. 商户可手动重试失败投递并转为成功。
5. 重试接口具备权限校验，覆盖“项目归属 + delivery 归属”。

## 2. 前置准备

1. 已完成 Step2 + Step3，能稳定把订单从 `pending` 推到 `confirmed`。
2. API 服务已启动：

```bash
npm run dev:api
```

3. 扫块服务已启动：

```bash
npm run dev:scanner
```

4. 准备联调变量：

先编辑配置文件：

`test/step4/config.js`

```js
module.exports = {
  baseUrl: "http://127.0.0.1:3000",
  merchantWallet: "T填写你的商户钱包地址",
  wrongMerchantWallet: "T填写其他商户钱包地址",
  chain: "tron",
  projectId: "proj_xxx",
  webhookSecret: "step4-secret-001",
  successWebhookUrl: "http://127.0.0.1:8787/hook",
  failWebhookUrl: "http://127.0.0.1:8787/hook-fail",
  receiverPort: 8787,
  receiverPath: "/hook",
  deliveryId: "wh_xxx"
};
```

## 3. 启动本地回调接收服务

直接运行仓库内脚本：

```bash
node test/step4/receiver.mjs
```

默认监听 `http://127.0.0.1:8787/hook`，可通过环境变量覆盖：

通过标准：
- 能看到请求进入日志。
- `signatureOk=true`。

## 4. 配置项目 Webhook

可直接使用仓库脚本：

```bash
node test/step4/trigger.mjs config-success
```

通过标准：
- `code=0`
- 返回配置 `enabled=true`

## 5. 触发一笔已确认支付

按 Step2/Step3 再创建一笔新订单并完成链上支付，等待订单状态进入 `confirmed`。

说明：
- 这里不重复写完整下单和支付参数。
- 直接复用 `docs/14-step2-step3-流程验收手册.md` 的下单、支付、扫块确认流程。

通过标准：
- 本地回调服务收到 `payment.confirmed`。
- 验签通过，`signatureOk=true`。

## 6. 查询投递记录

可直接使用仓库脚本：

```bash
node test/step4/trigger.mjs list-deliveries
```

检查点：
- `code=0`
- 最新记录 `eventType=payment.confirmed`
- `status=success`
- `attempt=1`
- `responseCode=200`

## 7. 失败与重试验收

### 7.1 制造失败

把 webhook 地址改成错误地址，或临时关闭接收服务：

也可以直接执行：

```bash
node test/step4/trigger.mjs config-fail
```

然后再触发一笔新支付并确认。

检查点：
- 最新记录 `status=failed`
- `responseCode` 为非 2xx，或网络异常时为空
- `errorMessage` 有值

### 7.2 手动重试成功

先把 webhook 改回正常地址，再执行重试：

也可以直接执行：

```bash
node test/step4/trigger.mjs config-restore

node test/step4/trigger.mjs retry
```

检查点：
- `code=0`
- `status=success`
- `attempt` 比失败前加 `1`

## 8. 权限验收

### 8.1 非项目商户重试

使用其他商户钱包调用：

```js
node test/step4/trigger.mjs retry-wrong-merchant
```

预期：
- `code=2004`
- `message=project is not owned by current merchant`

### 8.2 delivery 不属于当前 project

在同一商户下，拿另一个项目的 `deliveryId` 调当前 `projectId` 的重试接口。

预期：
- `code=4002`
- `message=delivery not found`

## 9. Step4 通过标准

1. 真实投递成功并可验签。
2. 失败路径有记录，包含 `failed + responseCode/errorMessage`。
3. 重试可成功，并体现 `attempt` 递增。
4. 非归属商户无法重试，返回 `2004`。
5. delivery/project 不匹配不可重试，返回 `4002`。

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

## 11. 附带脚本

- `test/step4/receiver.mjs`
  - 本地 Webhook 接收服务
  - 自动校验 `x-flash-payment-signature`
  - 打印 deliveryId、eventType、signatureOk、请求体

- `test/step4/trigger.mjs`
  - `config-success`：配置成功回调地址
  - `config-fail`：配置失败回调地址
  - `config-restore`：恢复成功回调地址
  - `get-config`：查询配置
  - `list-deliveries`：查询投递记录
  - `retry`：重试指定 delivery
  - `retry-wrong-merchant`：验证非归属商户不可重试
  - `judge`：检查最近一条 delivery 是否满足成功路径通过条件

- 常用示例：

```bash
node test/step4/receiver.mjs

node test/step4/trigger.mjs config-success

node test/step4/trigger.mjs list-deliveries

node test/step4/trigger.mjs retry

node test/step4/trigger.mjs judge
```
