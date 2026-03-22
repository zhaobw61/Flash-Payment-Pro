# Step 2 + Step 3 流程验收手册（Shared V1）

## 0. 术语说明（本手册统一）

- `order`：按单支付模式，`POST /api/orders` 创建订单并返回一次性 `paymentUrl`。
- `fixed`：固定收款模式，商户维护长期 `checkoutUrl`，买家每次支付自动创建新订单。
- 监听器（Listener）：`/api/tron/listener/start|stop|status` 控制与状态接口。
- 扫块器（Scanner）：实际处理区块范围、写入支付记录与订单确认的后台进程。
- 扫块批次（ScannerBatch）：`/api/tron/listener/batches` 返回的区间扫描记录。
- `Webhook` 与“回调”：同一概念。
- TRX 原生币：`token` 传空字符串（`""`）。
- TRC20：`token` 传代币符号（如 `USDT`），并配合 `tokenAddress`（Base58）由后端转换入签名参数。

适用范围：
- 网络：`Tron Nile`
- 模式：`shared`
- 代币：`TRX + TRC20`
- 后端：`services/api`

---

## 1. 验收目标

### Step 2 验收目标
1. 下单接口返回的 `paymentRequest/payParams/signature` 与合约入参一致。
2. 使用后端返回参数可直接调用 `/api/tron/contracts/shared/pay` 上链成功。
3. 参数异常时有明确失败响应。

### Step 3 验收目标
1. 监听/扫块可将订单从 `pending` 推进到 `confirmed`。
2. 支付记录按 `txHash + eventIndex` 幂等入库，不重复入账。
3. 扫块进程重启后可续扫，不漏单。
4. 多进程场景下同一时刻仅一个 worker 扫描（锁生效）。

---

## 2. 前置准备

1. `.env` 已配置：
   - `MONGODB_URI=.../flash-payment-test?...`
   - `ADMIN_JWT_SECRET=...`
   - `ADMIN_REGISTER_KEY=...`
2. 配置中心已配置：
   - `chain_networks`：目标网络 `rpcUrl/writePrivateKey/signerPrivateKey`
   - `chain_contracts`：`shared_payment` 合约地址
   - `scanner_tasks`：对应扫描任务
3. 启动 API 与扫块服务（建议两终端）：

```bash
# 终端 A
npm run dev:api

# 终端 B
npm run dev:scanner
```

4. 启动日志应包含：
   - `[db] connected ... db=flash-payment-test ...`
   - `[startup] database connected db=flash-payment-test`

---

## 3. 通用变量（先替换再执行）

```js
const BASE = "http://localhost:3000";
const WALLET = "T你的商户钱包地址";
const CHAIN = "tron";

const merchantHeaders = {
  "Content-Type": "application/json",
  "x-merchant-wallet": WALLET,
  "x-merchant-chain": CHAIN
};
```

以下接口都需要商户请求头：
- `x-merchant-wallet`
- `x-merchant-chain`

---

## 4. Step 2 验收步骤

### 4.1 创建项目

```js
const createProjectRes = await fetch(`${BASE}/api/projects`, {
  method: "POST",
  headers: merchantHeaders,
  body: JSON.stringify({
    name: "step2-check",
    mode: "shared",
    chain: "tron",
    network: "nile"
  })
});
const createProjectData = await createProjectRes.json();
console.log(createProjectData);
```

检查返回：
1. `code=0`
2. `data.projectId` 非空
3. `data.contractAddress` 为共享合约地址

记下：`PROJECT_ID`

### 4.2 创建订单并检查签名参数

```js
const MERCHANT_ORDER_NO = "step2-001";
const createOrderRes = await fetch(`${BASE}/api/orders`, {
  method: "POST",
  headers: merchantHeaders,
  body: JSON.stringify({
    projectId: PROJECT_ID,
    merchantOrderNo: MERCHANT_ORDER_NO,
    amount: "0.1",
    token: ""
  })
});
const createOrderData = await createOrderRes.json();
console.log(createOrderData);
```

检查返回：
1. `code=0`
2. `data.paymentRequest` 包含：`projectId/recipient/token/amount/serialNo/deadline`
3. `data.payParams` 与 `data.paymentRequest` 一致
4. `data.signature` 非空
5. `data.serialNo == merchantOrderNo`

记下：
- `ORDER_ID`
- `PAYMENT_REQUEST`
- `SIGNATURE`

### 4.3 用后端参数直接上链支付

```js
const payRes = await fetch(`${BASE}/api/tron/contracts/shared/pay`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contractAddress: "共享合约地址",
    projectId: PROJECT_ID,
    recipient: "收款地址",
    token: "",
    amount: "支付最小单位金额",
    serialNo: MERCHANT_ORDER_NO,
    deadline: 1774000000,
    signature: "签名字符串",
    callValue: "支付最小单位金额"
  })
});
const payData = await payRes.json();
console.log(payData);
```

检查返回：
1. `code=0`
2. `data.txid` 非空

### 4.4 校验 serialNo 已使用

```js
const serialUsedRes = await fetch(
  `${BASE}/api/tron/contracts/shared/serial-used?contractAddress=共享合约地址&serialNo=${MERCHANT_ORDER_NO}`
);
const serialUsedData = await serialUsedRes.json();
console.log(serialUsedData);
```

检查返回：`data.used=true`

### 4.5 Step 2 通过标准

1. 后端下单返回签名参数完整且可直接上链成功。
2. 同一 `serialNo` 再支付应失败（防重放生效）。
3. 缺失必填参数时接口返回明确错误码与错误信息。

---

## 5. Step 3 验收步骤

### 5.1 监听器状态检查

```js
const statusRes = await fetch(`${BASE}/api/tron/listener/status`);
const statusData = await statusRes.json();
console.log(statusData);
```

检查返回：
1. `running=true`
2. `latestError` 为空
3. `lastScannedBlock` 持续增长（有链上活动时）

### 5.2 支付后订单确认与入账

重复 Step 2 再创建一笔新订单并支付，随后查询：

```js
const orderStatusRes = await fetch(`${BASE}/api/orders/${ORDER_ID}/status`, {
  headers: {
    "x-merchant-wallet": WALLET,
    "x-merchant-chain": CHAIN
  }
});
const orderStatusData = await orderStatusRes.json();
console.log(orderStatusData);
```

检查返回：
1. `status=confirmed`
2. `latestPayment` 非空，含 `txHash`
3. `latestPayment.status=confirmed`

### 5.3 幂等校验（不重复入账）

对同一笔交易（同 `txHash + eventIndex`）：
1. 重启扫块进程一次；
2. 再次查询支付列表：

```js
const paymentListRes = await fetch(`${BASE}/api/payments?projectId=${PROJECT_ID}`, {
  headers: {
    "x-merchant-wallet": WALLET,
    "x-merchant-chain": CHAIN
  }
});
const paymentListData = await paymentListRes.json();
console.log(paymentListData);
```

检查点：
1. 同一交易只出现一条支付记录。
2. 不出现重复 `paymentId`/重复业务入账。

### 5.4 重启恢复校验（续扫不漏单）

1. 记录当前监听状态 `lastScannedBlock`。
2. 停止扫块服务（或 `POST /api/tron/listener/stop`）。
3. 在停机期间完成一笔链上支付。
4. 重启扫块服务（或 `POST /api/tron/listener/start`）。
5. 轮询 `GET /api/orders/:orderId/status`。

通过标准：
1. 停机期间支付最终被补扫入账。
2. 订单最终变更为 `confirmed`。
3. `latestError` 为空或可恢复。

### 5.5 扫块批次审计校验（新增，必须执行）

```js
const batchesRes = await fetch(
  `${BASE}/api/tron/listener/batches?contractAddress=共享合约地址&limit=50`
);
const batchesData = await batchesRes.json();
console.log(batchesData);
```

检查点（必须满足）：
1. 返回中同时存在 `recordType=batch` 与 `recordType=lifecycle` 的记录。
2. `lifecycle` 记录中可看到 `lifecycleAction=start/stop`（至少有 `start`）。
3. `batch` 记录的区块范围连续推进：后一条 `fromBlock` 不应小于前一条的 `toBlock + 1`（允许少量重扫，但不允许长期跳空）。
4. `batch` 记录包含业务字段：`businessMatched/paymentsInserted/ordersConfirmed/idempotentSkipped/hasBusinessData`。
5. 存在支付时，至少一条 `batch` 记录应出现 `hasBusinessData=true`，且 `serialNos/txHashes` 有审计样本。

### 5.6 多进程锁校验（PM2 场景）

1. 启动多个 scanner 实例（或 PM2 cluster）。
2. 观察状态/日志：
   - 仅一个实例持有锁并实际扫块；
   - 其他实例应显示未持锁，不处理同一批事件。

通过标准：
1. 无重复入账。
2. 锁竞争时系统稳定，无崩溃循环。

---

## 6. 数据库抽检（可选）

使用 `mongosh` 抽检：

1. `orders` 中目标订单 `status=confirmed`
2. `payments` 中事件幂等键唯一（同交易仅一条）
3. `scanner_cursors` 有对应 `key` 且区块高度推进
4. `scanner_batches` 可看到每轮扫块记录（含 lifecycle 与 batch）
5. `scanner_locks` 锁记录符合预期（过期会自动清理）

---

## 7. 常见失败与排查

1. 现象：创建成功但“看不到入库”
   - 排查：确认日志显示 `db=flash-payment-test`，并确认查看的是同一库。

2. 现象：`/api/projects` 列表为空
   - 排查：`GET /api/projects` 需要与创建时相同 `x-merchant-wallet`。

3. 现象：订单长期 `pending`
   - 排查：scanner 是否运行、`/api/tron/listener/status` 是否报错、合约地址是否正确。

4. 现象：重复入账
   - 排查：`payments` 唯一索引是否存在；是否误改幂等键逻辑。

---

## 8. 验收记录模板（建议落库/归档）

1. 验收日期：
2. 环境：
3. API 版本/Commit：
4. 项目ID：
5. 订单ID列表：
6. 交易哈希列表：
7. Step 2 结果：通过/不通过
8. Step 3 结果：通过/不通过
9. 问题清单与修复单号：
