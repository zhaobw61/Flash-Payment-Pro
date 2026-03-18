# 开发周期表（归档）

## 执行切换说明（当前生效）

- 本文档为历史全量排期（8 周全范围）。
- 当前实际开发按 `docs/12-shared-v1-execution.md` 执行（Shared + TRX + Tron Nile 最小闭环）。
- 独立部署合约、后台复杂运营、多链扩展暂不进入当前迭代。
- 文档导航见 `docs/00-docs-index.md`。

## 1. 目标与周期

本排期面向 `Tron Nile v1`，目标是在 8 周内交付可运行的测试网版本，完成以下闭环：

- 商户钱包登录
- 项目创建
- 普通商户公共合约收款
- VIP 商户独立合约部署与收款
- 支付链接与定价二维码
- `/pay` 支付页
- 链上监听入账
- Webhook 回调
- 后台审核与异常处理

首期范围：

- 网络：`Tron Nile`
- 代币：`TRX`
- 前后端链库：`TronWeb`

## 2. 角色分工建议

- 合约：公共合约、工厂合约、独立合约模板、事件与测试
- 后端：认证、项目、订单、支付链接、监听、Webhook、后台接口
- 前端官网：品牌官网、支付页、移动端钱包拉起
- 前端商户端：项目、订单、支付记录、支付链接、Webhook
- 前端后台：审核、费率、异常订单、回调重发

## 2.1 合约并行开发主线

合约不是只在支付页联调时开始，而是从第 1 周就要并行推进。首期合约主线拆分如下：

- 第 1 周：合约仓库、编译、部署脚本、网络配置
- 第 2 周：事件与结构体冻结
- 第 3 周：公共合约接口与费率逻辑
- 第 4 周：公共合约签名验签与订单唯一性
- 第 5 周：公共合约支付联调
- 第 6 周：监听事件与回放测试
- 第 7 周：工厂合约与独立合约模板
- 第 8 周：VIP 部署联调与测试网验收

## 3. 第 1 周：项目骨架与基础设施

### 3.1 后端任务

- 初始化 `services/api`
- 建立目录：
  - `src/routes`
  - `src/controllers`
  - `src/services`
  - `src/models`
  - `src/middlewares`
  - `src/utils`
  - `src/config`
- 实现基础文件：
  - `src/app.js`
  - `src/server.js`
  - `src/config/env.js`
  - `src/config/database.js`
  - `src/config/tron.js`
  - `src/utils/response.js`
  - `src/utils/errors.js`
  - `src/middlewares/errorHandler.js`
  - `src/middlewares/requestLogger.js`
- 实现接口：
  - `GET /health`
  - `GET /api/system/config`

### 3.2 前端任务

- 初始化 `apps/web`
- 初始化 `apps/merchant`
- 初始化 `apps/admin`
- 建立公共能力：
  - 响应式断点
  - 颜色变量
  - 按钮样式
  - 表单样式
  - 卡片与弹窗样式
  - 空状态与错误状态组件

### 3.3 合约任务

- 初始化 `contracts/tron`
- 建立目录：
  - `contracts/tron/contracts`
  - `contracts/tron/scripts`
  - `contracts/tron/test`
  - `contracts/tron/abis`
- 建立配置文件：
  - 编译配置
  - `Tron Nile` 网络配置
  - 部署账号配置
- 建立基础脚本：
  - `deploySharedContract`
  - `deployFactoryContract`
  - `verifyDeploymentConfig`
- 确认合约产物输出规则：
  - ABI 输出目录
  - 部署地址记录格式
  - 合约版本命名

### 3.4 页面任务

- 官网首页框架
- 商户端登录页框架
- 后台登录页框架
- 支付页框架 `/pay`

### 3.5 验收

- 三个前端应用可独立启动
- 后端服务可启动
- 基础响应式布局可用
- 合约工程可编译
- 可连接 `Tron Nile` 测试配置

## 4. 第 2 周：钱包登录与 TronWeb 接入

### 4.1 后端接口任务

- `POST /api/auth/challenge`
- `POST /api/auth/login`
- `GET /api/wallets/options?chain=tron`

### 4.2 后端函数任务

- `AuthService.createChallenge(walletAddress, chain)`
- `AuthService.verifyTronSignature(message, signature, walletAddress)`
- `MerchantService.findOrCreateByWallet(walletAddress, chain)`
- `SessionService.issueAccessToken(merchant)`
- `WalletOptionService.getOptions(chain)`

### 4.3 前端函数任务

- `connectTronLink()`
- `connectTokenPocket()`
- `getCurrentTronAddress()`
- `getCurrentTronChainId()`
- `signChallenge(message)`
- `switchToNileNetwork()`

### 4.4 合约任务

- 冻结公共支付结构体
  - `PaymentRequest`
- 冻结独立合约支付结构体
  - `DedicatedPaymentRequest`
- 冻结工厂部署参数
  - `projectId`
  - `name`
  - `admin`
  - `signer`
- 冻结公共合约支付事件
- 冻结独立合约支付事件
- 冻结工厂部署事件
- 输出首版 ABI 草案

### 4.5 商户端页面操作项

- 登录页
  - 选择链
  - 展示可用钱包
  - 连接钱包
  - 获取 challenge
  - 发起签名
  - 登录成功跳转控制台
- 网络错误提示
- 钱包未安装提示

### 4.6 官网页面操作项

- 首页接入区块
  - 展示 `TronLink`
- 展示 `TokenPocket`
- 展示 `Tron Nile` 首期环境说明

### 4.7 验收

- `TronLink` 可登录
- `TokenPocket` 可登录
- 非 `Tron Nile` 网络有明确提示
- 合约结构体、事件、ABI 草案冻结

## 5. 第 3 周：商户、项目与费率管理

### 5.1 后端接口任务

- `POST /api/projects`
- `GET /api/projects`
- `GET /api/projects/:projectId`
- `PATCH /api/projects/:projectId`
- `POST /api/projects/:projectId/disable`
- `POST /api/projects/:projectId/credentials`
- `POST /api/projects/:projectId/credentials/rotate`
- `GET /api/projects/:projectId/credentials`
- `POST /admin/projects/:projectId/review`

### 5.2 后端函数任务

- `ProjectService.createProject(payload, merchant)`
- `ProjectService.updateProject(projectId, payload)`
- `ProjectService.disableProject(projectId)`
- `ProjectService.validateProjectMode(merchantTier, mode)`
- `FeeService.resolveMerchantDefaultRate(merchantId)`
- `FeeService.resolveProjectRate(projectId)`
- `CredentialService.create(projectId, actor)`
- `CredentialService.rotate(projectId, actor)`
- `CredentialService.getStatus(projectId)`
- `ReviewService.reviewProject(projectId, action, reason)`

### 5.3 数据模型任务

- `Merchant`
  - `walletAddress`
  - `walletChain`
  - `tier`
  - `status`
- `Project`
  - `projectId`
  - `mode`
  - `network`
  - `feeRate`
  - `brandName`
  - `signerAddress`
  - `contractAddress`

### 5.4 合约任务

- 实现公共合约基础状态变量
  - `projectRegistry` 或项目配置读取接口
  - `paymentFeeRate`
  - `withdrawFeeRate`
  - `merchantBalances`
  - `ownerFeeBalances`
  - `paused`
- 实现公共合约管理函数
  - `setPaymentFeeRate(...)`
  - `setWithdrawFeeRate(...)`
  - `withdrawTRX(amount)`
  - `withdrawToken(token, amount)`
  - `ownerWithdrawTRXFees(amount, to)`
  - `ownerWithdrawTokenFees(token, amount, to)`
  - `ownerWithdrawAllTRX(to)`（pause 后）
  - `ownerWithdrawAllToken(token, to)`（pause 后）
  - `previewWithdraw(merchant, token, amount)`
  - `emergencyTokenRecover(token, to, amount)`（pause 后）
  - `pause()`
  - `unpause()`
- 实现项目配置读取函数
  - `getProjectConfig(...)`
- 定义首版错误类型
  - `InvalidAmount`
  - `InvalidSignature`
  - `ExpiredDeadline`
  - `SerialNoUsed`
  - `ProjectPaused`

### 5.5 商户端页面操作项

- 项目列表页
  - 查看项目状态
  - 查看模式
  - 查看费率
- 创建项目页
  - 输入项目名称
  - 选择 `shared` / `dedicated`
  - 设置品牌名
  - 设置 Webhook 地址
  - 设置费率
- 项目详情页
  - 查看合约地址
- 查看 signer
- 查看费率
- API 凭证设置页
  - 创建 API Key
  - 轮换 API Key
  - 查看最近轮换时间
- 禁用项目

### 5.6 后台页面操作项

- 项目审核页
  - 通过
  - 拒绝
  - 查看审核备注
- 费率配置页
  - 设置平台默认费率
  - 设置商户默认费率

### 5.7 验收

- 普通商户只能选公共模式
- VIP 商户可选独立合约模式
- 项目费率可单独配置
- API 凭证可创建与轮换
- 公共合约费率与暂停能力完成

## 6. 第 4 周：订单系统与支付链接

### 6.1 后端接口任务

- `POST /api/orders`
- `GET /api/orders`
- `GET /api/orders/:orderId`
- `GET /api/orders/by-merchant-order-no/:merchantOrderNo`
- `POST /api/payment-links`
- `GET /api/payment-links`
- `GET /api/payment-links/:paymentLinkId`
- `POST /api/payment-links/:paymentLinkId/disable`

### 6.2 后端函数任务

- `OrderService.createOrder(payload)`
- `OrderService.validateSerialNo(projectId, serialNo)`
- `OrderService.getOrderByMerchantSerialNo(projectId, serialNo)`
- `PaymentLinkService.createFixedPriceLink(payload)`
- `PaymentLinkService.buildPayParams(project, orderOrLink)`
- `SignatureService.signPaymentRequest(params, signer)`
- `UrlBuilder.buildPayUrl(params)`
- `QRCodeService.buildPayload(paymentUrl)`
- `AmountService.parseDisplayAmount(amount)`
- `AmountService.toSun(amount)`

### 6.3 数据模型任务

- `Order`
  - `merchantOrderNo`
  - `status`
  - `displayAmount`
  - `amount`
  - `expiredAt`
- `PaymentLink`
  - `name`
  - `amount`
  - `token`
  - `redirect`
  - `brand`
  - `lang`
  - `inWallet`
  - `status`

### 6.4 合约任务

- 实现公共合约支付函数
  - `pay(request, signature)` 或等价函数
- 实现签名验证函数
  - `_hashPaymentRequest(...)`
  - `_verifyPaymentSignature(...)`
- 实现订单唯一性记录
  - `isSerialNoUsed(...)`
  - `_markSerialNoUsed(...)`
- 实现平台手续费计算
  - `_calculateFee(amount, rate)`
- 输出支付事件字段
  - `projectId`
  - `serialNo`
  - `payer`
  - `amount`
  - `fee`
  - `token`

### 6.5 商户端页面操作项

- 支付链接列表页
  - 查看状态
  - 复制链接
  - 查看二维码
  - 禁用链接
- 创建支付链接页
  - 输入定价名称
  - 输入金额
  - 设置 `redirect`
  - 设置 `brand`
- 设置 `lang`
- 设置 `in_wallet`
- 支付链接详情页
  - 查看 URL 参数
  - 预览二维码
  - 下载二维码

### 6.6 验收

- 可生成固定金额支付链接
- 可生成定价二维码
- `amount` 使用人类可读格式
- 公共合约 `pay(...)` 可本地测试通过

## 7. 第 5 周：支付页与 TRX 支付流程

### 7.1 前端页面任务

- `apps/web` 支付页 `/pay`
- 订单结果页
- 移动端唤起钱包页

### 7.2 前端函数任务

- `parsePayQuery(search)`
- `validatePayParams(query)`
- `resolveWalletOptionsByChain(chainId)`
- `connectWalletForPay(chainId)`
- `submitSharedPayment(payload)`
- `submitDedicatedPayment(payload)`
- `pollOrderStatus(orderId)`
- `handleRedirectAfterSuccess(redirect)`

### 7.3 支付页操作项

- 解析 `chainId`
- 展示项目品牌
- 展示金额
- 展示订单号
- 选择钱包
- 提示当前网络
- 提示当前支付的是 `TRX`
- 点击支付
- 支付中加载状态
- 支付成功提示
- 支付失败提示
- 成功后跳转 `redirect`

### 7.4 合约任务

- 公共合约支付函数
  - `pay(...)`
- 独立合约支付函数
  - `pay(...)`
- 统一支付事件
- 平台抽佣事件字段

### 7.5 合约测试任务

- `pay` 成功测试
- 重复 `serialNo` 失败测试
- 过期 `deadline` 失败测试
- 无效签名失败测试
- 金额为 0 失败测试
- 暂停状态支付失败测试

### 7.6 验收

- 扫码可打开支付页
- 连接钱包后可支付 `TRX`
- 成功后页面状态正确
- 公共合约支付相关测试通过

## 8. 第 6 周：链监听、支付记录与入账

### 8.1 后端接口任务

- `GET /api/payments`
- `GET /api/payments/:paymentId`
- `GET /api/orders/:orderId/status`

### 8.2 后端函数任务

- `TronListener.start()`
- `TronListener.scanBlocks(fromBlock, toBlock)`
- `TronListener.fetchContractEvents(contractAddresses)`
- `TronParser.parseSharedPaymentEvent(rawEvent)`
- `TronParser.parseDedicatedPaymentEvent(rawEvent)`
- `PaymentMatcher.matchProjectByEvent(event)`
- `PaymentMatcher.matchOrderBySerialNo(event)`
- `PaymentRecordService.upsert(event)`
- `OrderService.markDetected(orderId, paymentId)`
- `OrderService.markConfirmed(orderId, paymentId)`
- `ConfirmService.refreshConfirmations(txHash)`
- `ReconcileService.scanPendingOrders()`

### 8.3 数据模型任务

- `PaymentRecord`
  - `txHash`
  - `blockNumber`
  - `confirmations`
  - `logIndex`
  - `fee`
  - `rawEvent`

### 8.4 合约任务

- 确认事件字段与监听解析一致
- 补充事件索引字段
- 编写事件回放测试用例
- 产出监听联调样例交易
- 输出正式 ABI 到后端、前端消费目录

### 8.5 商户端页面操作项

- 订单列表页
  - 按项目筛选
  - 按订单号筛选
  - 查看状态
- 订单详情页
  - 查看交易哈希
  - 查看确认数
  - 查看手续费
- 支付记录页
  - 按时间筛选
  - 按状态筛选
  - 按交易哈希检索

### 8.6 验收

- 监听器能扫描 `Tron Nile`
- 支付成功后写入支付记录
- 订单状态可更新为 `confirmed`
- 后端按正式 ABI 成功解析事件

## 9. 第 7 周：Webhook 与异常补偿

### 9.1 后端接口任务

- `POST /api/projects/:projectId/webhook`
- `PATCH /api/projects/:projectId/webhook`
- `GET /api/projects/:projectId/webhook`
- `GET /api/projects/:projectId/webhook/deliveries`
- `POST /api/projects/:projectId/webhook/deliveries/:deliveryId/retry`
- `POST /admin/webhook/deliveries/:deliveryId/retry`
- `POST /admin/orders/:orderId/manual-reconcile`

### 9.2 后端函数任务

- `WebhookService.saveConfig(projectId, payload)`
- `WebhookService.buildPayload(order, payment)`
- `WebhookService.signPayload(payload, secret)`
- `WebhookWorker.deliver(deliveryId)`
- `WebhookWorker.scheduleRetry(deliveryId)`
- `WebhookWorker.markSuccess(deliveryId, response)`
- `WebhookWorker.markFailed(deliveryId, response)`
- `ManualReconcileService.reconcileByOrder(orderId)`
- `ManualReconcileService.reconcileByTxHash(txHash)`

### 9.3 合约任务

- 实现工厂合约
  - `createProject(projectId, name, admin, signer)`
  - `getProject(projectId)`
- 实现独立合约模板
  - `initialize(projectId, name, creator, admin, signer)`
  - `pay(request, signature)`
- 实现工厂部署事件
  - `ProjectCreated`
- 实现独立合约支付事件
- 保证独立合约事件字段与公共合约兼容

### 9.4 商户端页面操作项

- Webhook 配置页
  - 设置 URL
  - 设置签名密钥
  - 启用 / 禁用
- 回调记录页
  - 查看响应码
  - 查看失败原因
  - 手动重发

### 9.5 后台页面操作项

- Webhook 异常页
  - 查看失败任务
  - 手动重发
- 异常订单页
  - 输入 `txHash`
  - 重新匹配订单
  - 执行人工补单

### 9.6 验收

- 支付确认后可发送 Webhook
- Webhook 失败可自动重试
- 后台可人工补单
- 工厂与独立合约模板可部署到 `Tron Nile`

## 10. 第 8 周：VIP 独立合约与上线准备

### 10.1 合约任务

- 工厂合约
  - `createProject(projectId, name, admin, signer)`
  - `getProject(projectId)`
- 独立合约模板
  - `initialize(projectId, name, creator, admin, signer)`
  - `pay(...)`
- 部署事件
  - `ProjectCreated`
- 部署脚本
  - `deployFactoryContract()`
  - `deployDedicatedTemplate()`
  - `deployDedicatedProject(projectId, ...)`
- 合约测试
  - 工厂创建项目成功
  - 重复 `projectId` 失败
  - 独立合约支付成功
  - 工厂查询项目地址成功
  - 费率设置成功

### 10.2 后端接口任务

- `POST /admin/merchants/:merchantId/review`
- `POST /admin/projects/:projectId/review`
- `POST /api/projects/:projectId/deploy-contract`

### 10.3 后端函数任务

- `DedicatedContractService.deployProjectContract(project)`
- `DedicatedContractService.bindProjectContract(projectId, contractAddress)`
- `DedicatedContractService.getProjectContract(projectId)`
- `ReviewService.reviewMerchant(merchantId, action, reason)`
- `DeployQueueService.enqueueDedicatedDeploy(projectId)`

### 10.4 后台页面操作项

- 商户审核页
  - 审核通过
  - 审核拒绝
- 项目审核页
  - 审核 VIP 项目
  - 触发合约部署
- 系统日志页
  - 查看部署日志
  - 查看监听异常日志
- 费率统计页
  - 查看平台手续费
  - 查看商户手续费

### 10.5 运维任务

- `PM2` 配置
- 环境变量分离
- `Tron Nile` 节点配置
- MongoDB 备份脚本
- 日志轮转
- 告警接入

### 10.6 验收

- VIP 项目可以部署独立合约
- 后台具备审核、补单、重发回调能力
- 测试环境可部署运行
- 工厂合约和独立合约测试通过

## 11. P0 / P1 / P2 优先级

### 11.1 P0

- 钱包登录
- 项目创建
- 订单创建
- 支付链接
- 支付页
- 公共合约支付
- 链监听
- Webhook
- 基础后台审核

### 11.2 P1

- VIP 独立合约部署
- 品牌参数
- 定价二维码管理
- 手续费统计
- 异常补单

### 11.3 P2

- `TRC20`
- `Tron Mainnet`
- `BSC`
- 提现
- 多语言完善
- 高级风控

## 12. 交付件清单

每周至少输出以下交付件：

- 可运行代码
- 更新后的接口文档
- 更新后的页面清单
- 联调记录
- 验收结论

最终上线前需具备：

- 测试环境地址
- 测试商户账号
- 测试支付链接
- 测试 Webhook 地址
- 合约地址清单

## 13. 里程碑与周闸门

每周末需要完成一次“周闸门”评审，未通过则下周优先补齐，不进入新范围。

- `W1` 闸门：三端应用 + 后端 + 合约工程可启动，`Tron Nile` 网络配置可用
- `W2` 闸门：钱包登录链路可用，签名校验通过，ABI 草案冻结
- `W3` 闸门：项目、费率、审核、API 凭证可用，权限边界正确
- `W4` 闸门：订单与支付链接可生成，公共合约签名验签通过
- `W5` 闸门：`/pay` 支付页完成支付闭环，核心合约用例全部通过
- `W6` 闸门：监听入账稳定，确认数逻辑与幂等更新通过
- `W7` 闸门：Webhook 自动重试、人工补单、重发回调可执行
- `W8` 闸门：VIP 独立合约部署完成，验收脚本与上线清单完整

## 14. 关键依赖与风险应对

关键依赖：

- `Tron Nile` 节点稳定性与限流策略
- 钱包扩展可用性（`TronLink`、`TokenPocket`）
- 合约 ABI 冻结后前后端同步机制
- 回调目标服务稳定性与商户签名验签实现质量

风险应对：

- 节点波动：保留主备 RPC，监听器支持断点续扫
- 钱包兼容差异：登录与支付页分别维护降级提示
- ABI 漂移：合约变更需触发后端解析与前端参数双向校验
- 回调失败：统一进入重试队列并暴露后台人工重发入口
- 串单/重复入账：`projectId + serialNo + txHash + logIndex` 幂等约束

## 15. 测试与发布检查清单

核心测试清单（发布阻断项）：

- 公共合约支付成功、重复单号失败、过期签名失败、无效签名失败
- 钱包登录成功率、错误网络拦截、签名校验失败提示
- 订单与支付链接参数校验、金额转换（`amount <-> sun`）一致性
- 监听回放测试、分叉回滚重算、重复事件幂等
- Webhook 成功、超时、5xx、签名失败、最大重试后人工处理
- VIP 项目独立合约部署与支付链路端到端验收

发布前检查：

- 合约地址、ABI、版本号与文档一致
- 后端环境变量、密钥、白名单来源可追溯
- 监控告警、日志轮转、备份恢复演练完成
- 测试商户、测试支付链接、测试回调地址可复现演示
