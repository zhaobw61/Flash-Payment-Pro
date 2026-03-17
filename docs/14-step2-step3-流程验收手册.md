# Step 2 + Step 3 流程验收手册（Shared V1）

适用范围：
- 网络：`Tron Nile`
- 模式：`shared`
- 代币：`TRX`（`token` 为空字符串表示原生币）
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
   - `TRON_SHARED_CONTRACT_ADDRESS=...`
   - `TRON_PRIVATE_KEY=...`
   - `TRON_SIGNER_PRIVATE_KEY=...`
2. 启动 API 与扫块服务（建议两终端）：

```bash
# 终端 A
npm run dev:api

# 终端 B
npm run dev:scanner
```

3. 启动日志应包含：
   - `[db] connected ... db=flash-payment-test ...`
   - `[startup] database connected db=flash-payment-test`

---

## 3. 通用变量（先替换再执行）

```bash
BASE=http://localhost:3000
WALLET=T你的商户钱包地址
CHAIN=tron
```

以下接口都需要商户请求头：
- `x-merchant-wallet: $WALLET`
- `x-merchant-chain: $CHAIN`

---

## 4. Step 2 验收步骤

### 4.1 创建项目

```bash
curl -s -X POST "$BASE/api/projects" \
  -H "Content-Type: application/json" \
  -H "x-merchant-wallet: $WALLET" \
  -H "x-merchant-chain: $CHAIN" \
  -d '{"name":"step2-check","mode":"shared","chain":"tron","network":"nile"}'
```

检查返回：
1. `code=0`
2. `data.projectId` 非空
3. `data.contractAddress` 为共享合约地址

记下：`PROJECT_ID`

### 4.2 创建订单并检查签名参数

```bash
MERCHANT_ORDER_NO=step2-001

curl -s -X POST "$BASE/api/orders" \
  -H "Content-Type: application/json" \
  -H "x-merchant-wallet: $WALLET" \
  -H "x-merchant-chain: $CHAIN" \
  -d "{
    \"projectId\":\"$PROJECT_ID\",
    \"merchantOrderNo\":\"$MERCHANT_ORDER_NO\",
    \"amount\":\"0.1\",
    \"token\":\"\"
  }"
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

```bash
curl -s -X POST "$BASE/api/tron/contracts/shared/pay" \
  -H "Content-Type: application/json" \
  -d "{
    \"contractAddress\":\"共享合约地址\",
    \"projectId\":\"$PROJECT_ID\",
    \"recipient\":\"收款地址\",
    \"token\":\"\",
    \"amount\":\"支付最小单位金额\",
    \"serialNo\":\"$MERCHANT_ORDER_NO\",
    \"deadline\":到期时间戳,
    \"signature\":\"签名字符串\",
    \"callValue\":\"支付最小单位金额\"
  }"
```

检查返回：
1. `code=0`
2. `data.txid` 非空

### 4.4 校验 serialNo 已使用

```bash
curl -s "$BASE/api/tron/contracts/shared/serial-used?contractAddress=共享合约地址&serialNo=$MERCHANT_ORDER_NO"
```

检查返回：`data.used=true`

### 4.5 Step 2 通过标准

1. 后端下单返回签名参数完整且可直接上链成功。
2. 同一 `serialNo` 再支付应失败（防重放生效）。
3. 缺失必填参数时接口返回明确错误码与错误信息。

---

## 5. Step 3 验收步骤

### 5.1 监听器状态检查

```bash
curl -s "$BASE/api/tron/listener/status"
```

检查返回：
1. `running=true`
2. `latestError` 为空
3. `lastScannedBlock` 持续增长（有链上活动时）

### 5.2 支付后订单确认与入账

重复 Step 2 再创建一笔新订单并支付，随后查询：

```bash
curl -s "$BASE/api/orders/$ORDER_ID/status" \
  -H "x-merchant-wallet: $WALLET" \
  -H "x-merchant-chain: $CHAIN"
```

检查返回：
1. `status=confirmed`
2. `latestPayment` 非空，含 `txHash`
3. `latestPayment.status=confirmed`

### 5.3 幂等校验（不重复入账）

对同一笔交易（同 `txHash + eventIndex`）：
1. 重启扫块进程一次；
2. 再次查询支付列表：

```bash
curl -s "$BASE/api/payments?projectId=$PROJECT_ID" \
  -H "x-merchant-wallet: $WALLET" \
  -H "x-merchant-chain: $CHAIN"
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

### 5.5 多进程锁校验（PM2 场景）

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
4. `scanner_locks` 锁记录符合预期（过期会自动清理）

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

