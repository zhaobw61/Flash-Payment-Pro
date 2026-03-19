# 后端服务设计

> 文档状态：后端设计草案（非当前执行基线）。

## 1. 技术栈

- `Node.js`
- `Express`
- `MongoDB`
- `PM2`

首期默认采用单体服务架构，但代码层面按模块拆分，后续可扩展为独立服务。

首期链范围固定为：

- `Tron Nile`

首期链库固定为：

- `TronWeb`

## 2. 核心模块

### 2.1 认证与商户模块

负责：

- 钱包挑战消息生成
- 钱包签名验证
- 商户资料管理
- 商户状态与权限管理

### 2.2 项目模块

负责：

- 创建项目
- 选择收款模式
- 绑定链配置
- 管理 Webhook 和 API Key

### 2.3 订单模块

负责：

- 创建支付订单
- 维护订单状态
- 查询订单与支付记录
- 读取商户链上托管余额与提款状态（Shared 模式）

### 2.4 支付识别模块

负责：

- 接收链监听结果
- 完成项目与订单匹配
- 执行入账逻辑
- 触发 Webhook 任务
- 记录支付手续费与提款手续费元数据

### 2.5 Webhook 模块

负责：

- 管理项目级回调地址
- 回调签名
- 异步投递
- 重试与日志

### 2.6 后台运营模块

负责：

- 审核商户和项目
- 手工补单
- 重发 Webhook
- 管理费率与链参数

## 3. 数据模型

## 3.1 Merchant

建议字段：

- `_id`
- `walletAddress`
- `walletChain`
- `name`
- `contactName`
- `contactEmail`
- `status`
- `tier`
- `defaultChain`
- `roles`
- `createdAt`
- `updatedAt`

## 3.2 Project

建议字段：

- `_id`
- `merchantId`
- `projectId`
- `name`
- `chain`
- `network`
- `mode`
- `status`
- `contractAddress`
- `signerAddress`
- `feeRate`
- `feeMode`
- `webhookEnabled`
- `webhookUrl`
- `supportedTokens`
- `brandName`
- `apiCredentialId`
- `createdAt`
- `updatedAt`

## 3.3 Order

建议字段：

- `_id`
- `merchantId`
- `projectId`
- `merchantOrderNo`
- `chain`
- `token`
- `amount`
- `displayAmount`
- `currencyDecimals`
- `status`
- `paymentLinkId`
- `extraData`
- `expiredAt`
- `createdAt`
- `updatedAt`

支付状态最少包括：

- `pending`
- `confirmed`
- `failed`
- `expired`

## 3.4 PaymentRecord

建议字段：

- `_id`
- `merchantId`
- `projectId`
- `orderId`
- `chain`
- `txHash`
- `blockNumber`
- `confirmations`
- `payerAddress`
- `contractAddress`
- `token`
- `amount`
- `fee`
- `logIndex`
- `rawEvent`
- `status`
- `detectedAt`
- `confirmedAt`

## 3.5 WebhookEndpoint

建议字段：

- `_id`
- `merchantId`
- `projectId`
- `url`
- `secret`
- `status`
- `eventTypes`
- `timeoutMs`

## 3.6 WebhookDelivery

建议字段：

- `_id`
- `merchantId`
- `projectId`
- `eventType`
- `payload`
- `signature`
- `attempt`
- `responseCode`
- `responseBodyDigest`
- `status`
- `nextRetryAt`
- `deliveredAt`

## 3.7 ApiCredential

建议字段：

- `_id`
- `merchantId`
- `projectId`
- `apiKey`
- `apiSecretHash`
- `status`
- `lastUsedAt`

## 3.8 PaymentLink

建议字段：

- `_id`
- `merchantId`
- `projectId`
- `name`
- `chain`
- `network`
- `mode`
- `amount`
- `token`
- `redirect`
- `brand`
- `lang`
- `inWallet`
- `status`
- `createdAt`
- `updatedAt`

## 4. 请求认证与签名

### 4.1 商户后台登录

采用钱包签名认证。

首期要求：

- `Tron Nile`
- `TronLink`
- `TokenPocket`
- 后端使用 `TronWeb` 做地址校验与验签辅助

### 4.2 开放 API

建议采用 `API Key + timestamp + nonce + signature` 模式，服务端验证：

- 时间窗
- 随机数是否重复
- 签名是否匹配
- 项目是否可用

## 5. 链监听与入账设计

### 5.1 监听方式

按链独立实现适配器：

- `TronListener`
- `BscListener`（预留）

首期只启用：

- `TronListener`

职责：

- 拉取新区块
- 订阅或扫描目标合约事件
- 产出统一支付事件对象

`TronListener` 首期要求：

- 扫描 `Tron Nile` 目标合约事件
- 统一转换 `TRX` 支付事件
- 当前仅支持公共合约（shared）模式

### 5.2 入账主流程

1. 监听器收到链上事件
2. 统一转换为平台内部事件对象
3. 根据合约地址或 `projectId` 匹配项目
4. 根据 `merchantOrderNo` 匹配订单
5. 幂等写入 `PaymentRecord`
6. 更新 `Order.status`
7. 创建 `WebhookDelivery`

Shared V1 额外说明：

- 监听确认后只更新订单与支付记录，不做“自动转商户钱包”
- 商户资金保留在合约内，需商户发起提款交易

### 5.3 对账机制

需要具备定时补偿逻辑：

- 扫描确认中订单
- 对比链上最新确认数
- 重建漏掉的支付记录
- 输出异常记录供后台处理

## 6. 幂等与异常处理

### 6.1 幂等键

建议以以下组合作为幂等依据：

- `chain + txHash + logIndex`

如果链能力受限，则退化为：

- `chain + txHash + projectId`

### 6.2 异常分类

- 订单不存在
- 项目不存在
- 合约未注册
- 回调失败
- 链节点异常
- 支付金额不匹配
- 钱包网络不匹配
- 地址格式不合法

## 7. 支付链接与二维码服务

后端需要提供支付链接生成能力，用于商户定义固定价格商品和专属收款二维码。

核心职责：

- 生成支付参数
- 生成签名
- 返回支付 URL
- 记录支付链接模板
- 允许商户禁用或更新旧链接

### 6.3 处理原则

- 主链路只做必要入账逻辑
- 所有非关键延迟处理使用异步任务
- 所有异常都保留审计和可重试入口

## 8. PM2 进程规划

建议拆分为以下进程：

- `api-server`
- `chain-listener-tron`
- `chain-listener-bsc`
- `webhook-worker`
- `reconcile-worker`

首期可以先在同一服务中实现，部署时再按 PM2 进程拆分。

## 9. 验收标准

- 可完成商户注册、项目创建、下单、支付确认、回调投递全链路
- 首期支持 `Tron Nile` 的监听与确认规则
- 支持订单、支付记录、Webhook 投递查询
- 支持“支付入合约托管 + 商户手动提款”资金流
- 支持后台重发回调与人工补单
- 支持支付链接生成与二维码收款场景
