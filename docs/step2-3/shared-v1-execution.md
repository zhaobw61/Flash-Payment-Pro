# Shared V1 分步执行清单（当前唯一执行版）

## 1. 目标与边界（先冻结）

当前开发只做一条最小可交付主链路：

- 网络：`Tron Nile`
- 代币：`TRX + TRC20`
- 模式：`shared`（公共合约）
- 范围：合约 + `services/api` + 监听 + Webhook

术语口径（执行阶段统一）：

- `order`：按单支付，一次性 `paymentUrl`。
- `fixed`：固定收款，长期 `checkoutUrl` + 每次新建订单。
- 监听器（Listener）：`/api/tron/listener/*` 控制面。
- 扫块器（Scanner）：实际执行扫块与入账的后台进程。
- `Webhook` 与“回调”同义。

本阶段明确不做：

- 独立部署合约（工厂/代理/专属合约）
- 后台复杂运营能力（人工补单、审核流扩展）
- 多链（`BSC`、`Tron Mainnet`）

---

## 2. 分步开发（每步完成后再进入下一步）

当前状态（2026-03-19）：

- Step 1：已完成
- Step 2：已完成
- Step 3：已完成
- Step 4：已完成
- Step 5：已完成
- Step 6：进行中

### Step 1：合约可部署、可支付

目标：

- `SharedPayment` 合约可编译、可部署到 `Tron Nile`
- `pay(...)`、签名验签、`serialNo` 防重放、托管记账逻辑可用
- `withdrawTRX/withdrawToken` 商户提款可用
- `ownerWithdrawTRXFees/ownerWithdrawTokenFees` 合约创作者提款可用
- 不包含 `ownerWithdrawAllTRX/ownerWithdrawAllToken` 紧急全量提取方法
- 支付手续费与提款手续费默认均为 `15 bps`（千五）

完成标准：

- 成功部署并记录地址
- 至少 1 笔链上支付成功，事件字段可被后端稳定解析
- 支付后商户余额在合约内增加，商户可手动提款

---

### Step 2：后端下单与签名参数对齐

目标：

- 订单接口输出的支付参数与合约入参 1:1 对齐
- 后端签名规则与合约验签规则一致

完成标准：

- 使用后端生成的参数可直接触发链上支付成功
- 参数变更有明确校验与错误提示

---

### Step 3：链上监听与入账幂等

目标：

- 监听 `PaymentReceived` 与 `MerchantWithdrawn` 事件
- 增加“定时扫块”兜底任务（建议每 `3s` 扫描一次）
- 订单状态从 `pending` 到 `confirmed`
- 支付记录按 `txHash + eventIndex` 幂等写入
- 提现记录支持“接口写入 + 扫块补偿”双通道幂等入库
- 服务重启后可从“上次游标”继续连续扫描，避免漏单

完成标准：

- 同一事件重复扫描不重复入账
- 订单、支付记录状态一致
- 监听服务重启后不丢失重启期间交易
- 多进程部署（如 PM2）下不重复处理同一事件

Step 3 实施约束（强制）：

- 监听器与扫块器解耦：扫块器作为**独立进程/独立服务**运行，不与主 API 进程绑定。
- 扫块游标持久化：数据库记录 `last_scanned_block`（按 `chain + network + contractAddress` 维度）。
- 连续扫块：每轮从 `last_scanned_block + 1` 扫到 `latest_confirmed_block`，中间不跳块。
- 扫块批次审计落库：每一轮扫块必须写入 `scanner_batches`，记录 `fromBlock/toBlock/status` 与时间信息。
- 生命周期审计落库：监听器启动/停止必须写入 `scanner_batches`（`recordType=lifecycle`，`lifecycleAction=start/stop`）。
- 业务关联可追踪：每一轮扫块必须记录业务统计（`businessMatched/paymentsInserted/ordersConfirmed/withdrawalsRecorded/idempotentSkipped/hasBusinessData`），并保留 `serialNos/txHashes` 审计样本。
- 事件幂等键：统一使用 `chain + contractAddress + txHash + eventIndex`。
- 数据库唯一约束：支付记录表必须对幂等键建唯一索引，接口层仅做补充防抖，不能替代 DB 约束。
- 订单状态更新必须基于幂等写入成功后再执行（先写支付记录，再改订单）。
- 多实例并发控制：扫块任务需加分布式锁（如 DB 乐观锁 / Redis 锁），同一合约同一时刻只允许一个 worker 扫描。

---

### Step 4：Webhook 真实投递闭环

目标：

- 支付确认后真实 HTTP 投递
- 签名头与重试状态可追踪

完成标准：

- 商户回调接口可验签
- 非 2xx 可记录失败并支持重试

Step 4 实施约束（强制）：

- 配置隔离：Webhook 配置按 `projectId` 存储，且仅项目所属商户可读写。
- 触发时机：仅在订单确认后触发 `payment.confirmed` 事件投递。
- 记录完整：每次投递必须落库 `deliveryId/projectId/eventType/attempt/status/responseCode/errorMessage`。
- 重试鉴权：`POST /api/projects/:projectId/webhook/deliveries/:deliveryId/retry` 必须校验“商户归属 + delivery 属于 project”。
- 签名头：统一使用 `x-flash-payment-signature + x-flash-payment-timestamp`。
- 失败可追踪：非 2xx 与网络异常必须记录为 `failed`，并保留失败信息。

---

### Step 5：端到端联调脚本

目标：

- 从创建项目/订单到链上支付、监听确认、Webhook 投递形成一键联调路径

完成标准：

- 在测试环境可稳定复现完整闭环
- 输出联调记录（输入参数、交易哈希、回调结果）

---

### Step 6：发布前最小验收

目标：

- 对 `shared + TRX/TRC20 + Nile` 做最小发布验收

完成标准：

- 支付成功、重复单号失败、过期签名失败、无效签名失败
- 支付资金进入合约托管、商户提款成功、owner 手续费提款成功
- 监听稳定、Webhook 可追踪
- 文档、合约地址、ABI 一致

当前执行说明：

- Step 6 已作为当前阶段正式启动。
- 具体验收清单与记录模板见 `test/step6/README.md`。

---

## 3. 当前执行规则

- 未完成当前 Step 前，不进入下一 Step。
- 新需求默认先放入待办，不插入当前 Step。
- 所有“范围扩大”变更（如恢复独立部署合约能力）必须单独评审后再排期。
- Step 2 与 Step 3 的具体验收操作，见 `docs/step2-3/step2-step3-acceptance.md`。
