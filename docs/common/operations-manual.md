# Flash Payment 操作手册（运营/运维）

## 1. 日常巡检（建议每日至少 2 次）

### 1.1 基础健康检查

1. 服务健康：`GET /health`
2. 配置快照：`GET /api/system/config`
3. 扫描运行态：`GET /api/system/scanner-runtime`

### 1.2 命令行巡检

```bash
npm run status
npm run doctor
npm run check:api
```

### 1.3 关键集合巡检

1. `chain_networks`：必须至少有一个 `status=active` 且 `isDefault=true` 的网络。
2. `chain_contracts`：每个启用网络应存在 `contractType=shared_payment`。
3. `scanner_tasks`：每个活跃合约应存在可运行任务（地址非零地址）。
4. `token_options`：需有 native token + 业务 token（如 USDT）并配置正确精度。

## 2. 商户侧操作 SOP

### 2.1 新商户接入

1. 商户钱包登录。
2. 创建项目（填写品牌、收款地址、客服联系方式）。
3. 创建 API 凭证（并安全保存）。
4. 配置 webhook 地址并执行测试投递。

### 2.2 线上问题排查

1. 下单失败：检查项目状态、代币配置、金额精度。
2. 灵活收款创建订单失败：检查 `projectOptions` 是否为空、所选项目是否仍为 active、`amount` 是否为正数且精度合法。
3. 支付未确认：检查 scanner runtime、scanner batch、链上交易状态。
4. 回调失败：检查 webhook delivery 列表与错误码，必要时重试。
5. 提现失败：核对可提余额、手续费余额、txHash 与链上回执。

## 3. 管理端操作 SOP

### 3.1 运营侧

1. 查看商户/项目/订单/支付增长趋势（dashboard）。
2. 对异常商户做启停、限额、等级调整。
3. 审核提现与异常订单处理。

### 3.2 技术侧

1. 修改平台联系方式（用于全端浮窗客服入口）。
2. 审核 token 配置、代币精度、是否启用。
3. 审核 scanner 批次异常并定位合约或 RPC 问题。

## 4. 扫块与回调运维指南

### 4.1 扫块异常快速定位

1. 先看 `GET /api/system/scanner-runtime` 是否有任务心跳。
2. 再看 `GET /api/admin/scanner/batches` 最近批次错误。
3. 最后查配置中心中任务 `startBlock/confirmations/intervalMs` 是否异常。

### 4.2 webhook 异常快速定位

1. 查 delivery 的响应码、超时、重试次数。
2. 对第三方不可达场景先标记告警，避免无限重试堆积。
3. 恢复后执行精确重试，不做全量盲重放。

## 5. 变更发布值班规范

1. 发布前：执行 `npm run doctor` + `npm run test:backend`。
2. 发布前（支付链接专项）：执行 `npm run test:backend:webhook-types`，确认普通单/固定单/灵活单回调链路正常。
3. 发布中：先 API 后 Scanner，观察 5-10 分钟错误率。
4. 发布后：抽样验证创建订单、固定收款、灵活收款（链路/币种/金额选择）、查询状态、webhook 到达、提现记录。
5. 回滚条件：支付确认率异常、订单失败率突增、scanner 心跳中断。

## 6. 应急处理策略

1. 订单创建问题：可临时降级到 TRX，保支付可用。
2. RPC 故障：切换配置中心 `rpcUrl` 到备用节点后重启 scanner。
3. 合约重部署：先执行地址迁移脚本，再清理旧任务数据并重扫。
