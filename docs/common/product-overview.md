# 产品概览（Shared V1 当前执行版）

## 0. 术语与命名（统一口径）

- `shared`：共享合约模式（当前唯一启用模式）。
- `order`：按单支付模式，每次下单生成一次性 `paymentUrl`。
- `fixed`：固定收款模式，长期入口为 `checkoutUrl`，每次支付生成新订单与一次性 `paymentUrl`。
- `flexible`：灵活收款模式，买家在收款页选择链路（项目）、币种和金额后创建订单。
- 监听器（Listener）：对外暴露 `start/stop/status` 的监听控制能力。
- 扫块器（Scanner）：执行区块扫描与事件处理的后台进程（可独立部署）。
- 扫块批次（ScannerBatch）：`scanner_batches` 中 `recordType=batch` 的区块扫描记录。
- 生命周期记录（Lifecycle）：`scanner_batches` 中 `recordType=lifecycle` 的启动/停止记录。
- 支付记录（PaymentRecord）：链上事件入库后的业务支付明细，幂等键为 `txHash + eventIndex`。
- `Webhook`：商户回调通知；文档中的“回调”与 `Webhook` 为同一概念。
- TRX 原生币约定：`token` 传空字符串（`""`）表示原生 TRX。

## 1. 产品目标

Flash Payment 是一个面向商户的链上支付基础设施，当前阶段目标是跑通一条最小可交付主链路：

- 链：`Tron Nile`
- 代币：`TRX`、`USDT(TRC20)`（已支持）
- 模式：`shared` 公共合约
- 资金模型：买家支付后先进入合约托管，商户手动提款

我们当前优先保证“能稳定收款、能稳定确认、能稳定通知、能稳定提款”。

操作细节：

1. 运维先完成合约部署并在配置中心登记 `chain_contracts(shared_payment)` 地址。
2. 商户侧通过项目接口创建 `shared` 项目，后端自动绑定共享合约地址。
3. 联调按“下单 -> 支付 -> 监听确认 -> Webhook -> 提款”顺序执行，不跨步。
4. 合约重部署后需同步执行地址迁移脚本，保证项目与扫块游标地址一致。

## 2. 当前定位

平台提供统一的收款接入能力，而不是单商户自建脚本。平台负责：

- 商户与项目管理
- 下单与签名参数生成
- 固定金额收款码（长期复用入口）
- 灵活金额/链币收款链接（买家自主选择链路、币种、金额）
- 链上支付识别与订单确认
- Webhook 回调投递与重试
- 商户提款流程与手续费规则落地

操作细节：

1. 商户管理在 `/api/projects`、`/api/orders`、`/api/payments` 完成。
2. 链上确认由监听器服务处理，状态写回订单与支付记录。
3. 回调失败进入 `delivery` 记录，支持人工重试接口。

## 3. 当前核心角色

### 3.1 商户管理员

- 创建项目
- 生成支付订单和支付链接
- 查看订单、支付记录、Webhook 状态
- 发起合约提款

操作细节：

1. 在商户后台创建项目并配置 Webhook。
2. 通过订单接口生成支付链接并用于业务收款。
3. 定期查看合约内余额并执行提款。

### 3.2 商户开发者

- 对接下单 API
- 对接支付页/钱包拉起
- 对接回调验签与业务入账

操作细节：

1. 接入创建订单接口，保存 `orderId` 与 `merchantOrderNo` 映射。
2. 支付成功后轮询订单状态或接收 Webhook 做业务确认。
3. 对回调做签名校验并实现幂等处理。

### 3.3 支付用户（买家）

- 通过钱包完成链上支付
- 查询自己钱包的支付历史

操作细节：

1. 打开支付链接页面确认金额和订单号。
2. 使用 TronLink 扫码或点击“立即支付”发起链上交易。
3. 支付完成后回到商户页面查看结果。
4. 在 Web 端“我的支付记录”页连接 TronLink 后，可通过签名 challenge 查询当前钱包历史支付记录。
5. 买家支付历史不再支持仅凭钱包地址公开读取，必须通过钱包签名证明地址归属。

### 3.4 合约创作者（Owner）

- 管理合约参数（签名人、费率、暂停开关）
- 提取合约内累计手续费余额

操作细节：

1. 维护签名地址与手续费参数（支付费、提款费）。
2. 在异常场景可执行 `pause/unpause` 控制风险。
3. 定期提取手续费余额并对账。

## 4. 资金与手续费模型

### 4.1 支付阶段

买家调用 `pay(...)` 后：

- 资金进入合约
- 支付手续费按 `paymentFeeRate` 计算（默认 `15 bps`，即千五）
- 支付净额记入商户在合约内的余额
- 手续费记入 owner 手续费余额

> 重要：不再“支付后立即转商户钱包”。

操作细节：

1. 前端传入展示金额字符串，后端按数据库代币配置中的 `decimals` 统一转换为最小单位。
2. 监听事件时记录 `amount` 与 `fee`，用于账务追踪。
3. 订单状态确认不依赖提款是否完成。

### 4.2 提款阶段（商户）

商户调用 `withdrawTRX(amount)` 或 `withdrawToken(token, amount)`：

- 从商户合约余额扣减提款金额
- 提款手续费按 `withdrawFeeRate` 计算（默认 `15 bps`，即千五）
- 净额打款给商户钱包
- 提款手续费进入 owner 手续费余额

操作细节：

1. 商户先查询自己在合约中的可提余额。
2. 提款金额建议小于等于可用余额，避免链上回滚。
3. 提款交易成功后更新商户内部资金台账。

### 4.3 提现与记账闭环（当前执行口径）

当前提现链路按“链上优先、后端记账、扫块补偿”执行：

1. 商户在商户端通过钱包直接调用合约 `withdrawTRX/withdrawToken` 发起提现交易。
2. 商户端拿到 `txid` 后调用后端 `POST /api/settlements/withdraw` 写提现记录（业务台账）。
3. 扫块器同步解析链上 `MerchantWithdrawn` 事件，若接口记录缺失可自动补偿入库。

操作细节：

1. 后端不代发提现交易，避免托管商户私钥风险。
2. 记录接口与扫块补偿使用交易哈希和事件键幂等，避免重复入账。
3. 提现是否成功以链上结果为准，接口仅承担业务记录与检索职责。

### 4.4 合约方法说明

按角色划分的主要方法如下：

商户侧：

- `withdrawTRX(amount)`：提取商户 TRX 托管余额（按提款费率扣费）
- `withdrawToken(token, amount)`：提取商户代币托管余额（按提款费率扣费）
- `getMyMerchantBalance(token)`：查询调用者自己的托管余额
- `getMerchantPaymentFeeRate(merchant)`：查询商户支付费率（含覆盖标记与生效值）
- `getMerchantWithdrawFeeRate(merchant)`：查询商户提现费率（含覆盖标记与生效值）
- `getNativeSummary(merchant)`：查询商户 TRX 余额、owner TRX 手续费余额、合约 TRX 总余额
- `previewWithdraw(merchant, token, amount)`：提款前预估（可提余额/手续费/到账额/是否充足）

管理员（owner）侧：

- `ownerWithdrawTRXFees(amount, to)`：提取 TRX 手续费余额
- `ownerWithdrawTokenFees(token, amount, to)`：提取代币手续费余额
- `emergencyTokenRecover(token, to, amount)`：误转代币应急提取（需先 `pause`）

查询与风控辅助：

- `getMerchantBalance(merchant, token)`：查询任意商户托管余额
- `getOwnerFeeBalance(token)`：查询手续费余额
- `getTotalNativeBalance()`：查询合约当前 TRX 总余额
- `getTotalTokenBalance(token)`：查询合约当前指定代币总余额
- `getTokenSummary(merchant, token)`：返回商户代币余额、owner 代币手续费余额、合约代币总余额

## 5. 当前产品范围（纳入）

- `Tron Nile + TRX + TRC20 + shared`
- 合约托管收款
- 商户手动提款
- Owner 提取手续费余额
- 订单状态流转（`pending -> confirmed`）
- 链上监听 + 幂等入账
- Webhook 真实 HTTP 投递
- 支付链接与支付二维码页面
- 固定金额收款码（买家每次打开自动创建新订单）
- 扫块批次审计能力（可追踪“扫了哪些区块、是否命中业务、是否连续”）
- 买家钱包支付历史查询（签名保护）
- 商户联系方式与平台联系方式统一展示
- 三端地址切换与长文本复制能力
- 金额换算统一以数据库中的代币 `decimals` 配置为唯一标准

操作细节：

1. 范围内需求必须可在测试网闭环复现并有日志证据。
2. 所有新增功能优先落到 `shared` 主链路，不做并行新模式。
3. 发布前至少完成一次端到端验收记录。
4. 扫块能力必须同时满足“游标推进 + 批次审计可查 + 业务字段可对照”。

## 6. 当前不做（冻结）

- 独立部署合约路线（工厂/代理/专属合约）
- `TRC20` 正式接入（已完成，不再冻结）
- 多链（`BSC`、`Tron Mainnet`）正式联调
- 法币出入金
- 复杂清结算与账单系统

操作细节：

1. 冻结项需求统一登记到待办，不插入当前迭代。
2. 若确需插入，先做影响评估并单独排期。

## 7. 三种支付模式（当前已实现）

### 7.1 按单支付（order）

适用场景：每次下单金额可能变化，商户系统先创建订单再收款。

操作细节：

1. 商户调用 `POST /api/orders` 创建订单。
2. 后端返回一次性 `paymentUrl`（对应唯一 `serialNo`）。
3. 买家支付完成后该订单进入 `confirmed`，同一单不可重复支付。

### 7.2 固定收款（fixed）

适用场景：商品定价固定（如“苹果 10 元/斤”），二维码长期展示复用。

操作细节：

1. 商户调用 `POST /api/payment-links` 创建固定收款链接。
2. 商户可通过 `PATCH /api/payment-links/:paymentLinkId` 编辑名称、金额、币种与回调地址。
3. 后端返回固定入口 `checkoutUrl`（即长期二维码地址）。
4. 买家每次打开固定入口，后端通过 `POST /api/public/payment-links/:paymentLinkId/orders` 自动新建一笔订单。
5. 支付页完成后可继续进入下一笔支付，不需要重建收款码。

### 7.3 灵活收款（flexible）

适用场景：商户允许买家自主选择链路与币种，并输入任意支付金额。

操作细节：

1. 商户调用 `POST /api/payment-links`，传 `mode=flexible` 与 `projectIds` 创建灵活收款链接。
2. 买家访问 `/fixed-pay/:paymentLinkId` 时，页面读取 `projectOptions` 并展示可选链路与币种。
3. 买家输入金额后，前端调用 `POST /api/public/payment-links/:paymentLinkId/orders` 创建真实订单。
4. 订单创建成功后跳转统一支付页 `/pay`，支付确认、回跳、Webhook 流程与 `order/fixed` 一致。
5. 订单号前缀区分模式：`fixed=FL-...`，`flexible=CL-...`，用于运营定位来源。

## 8. 支付链接与支付页参数

支付链接承载核心参数：

- `chainId`
- `contractAddress`
- `projectId`
- `recipient`
- `amount`
- `serialNo`
- `deadline`
- `token`
- `signature`

辅助展示参数（当前已实际下发）：

- `merchantSupportEmail`
- `merchantSupportTelegram`
- `platformSupportEmail`
- `platformSupportTelegram`

支付页支持：

- 展示金额、链、订单信息
- 生成二维码
- 吊起 TronLink 发起支付
- TRC20 支付前检查 `allowance`，额度不足时先授权再支付
- 授权后轮询 `allowance`（`2s` 间隔，`30s` 超时），生效后自动继续发起支付
- 自动轮询支付状态，已支付后切为完成态
- 固定收款模式下可“一键继续下一笔支付”
- 右下角浮动入口统一展示商户与平台联系方式

操作细节：

1. 下单后由后端返回 `paymentUrl`，前端仅透传展示。
2. 支付页默认轮询 `serial-used` 与 `tx` 回执状态。
3. 交易提交后（拿到 `txid`）即隐藏“立即支付”按钮，并进入等待确认状态。
4. 状态确认后保持不可重复支付并进入完成态倒计时跳转。
5. 商户端提现页展示可提余额、手续费预估、`MAX` 一键填充与链上提现状态。

### 8.1 买家支付历史查询

当前 Web 端提供“我的支付记录”页，按以下口径执行：

1. 用户先连接 TronLink。
2. 前端请求 `payment_history` 专用 challenge。
3. 用户钱包完成签名，后端验签通过后返回该地址的支付历史。
4. 查询时兼容 `T... / 41... / 0x...` 三种 Tron 地址格式，避免历史记录因地址形态不同漏查。

补充说明：

1. 该能力不依赖合约新增方法，完全基于支付记录库实现。
2. 当前实现保留兼容查询兜底，但正式口径仍以签名查询为主。

### 8.2 地址与长文本展示规则

三端（Admin / Merchant / Web）统一执行以下显示策略：

1. 地址默认展示 `Base58`。
2. 地址右侧提供复制按钮和翻转按钮，可切换查看 `Base58 / Hex`。
3. 原生币 `TRX` 不展示代币合约地址，统一显示 `-`。
4. `txHash / paymentId / orderId / projectId / deliveryId / withdrawalId` 等长文本默认缩略展示，并提供复制按钮。

## 9. 最小业务单元

### 9.1 商户（Merchant）

以钱包地址为主身份，对应权限与项目集合。

操作细节：商户身份由请求头或登录态注入，接口层必须做商户隔离校验。

### 9.2 项目（Project）

业务隔离单元，绑定合约地址、回调配置、订单与支付记录。

操作细节：项目创建后应立即完成凭证、Webhook、合约地址三项初始化。

补充字段：

- `supportEmail`
- `supportTelegram`

### 9.3 订单（Order）

一次支付意图，状态从 `pending` 到 `confirmed`。

操作细节：订单创建时必须保证 `projectId + merchantOrderNo` 唯一。

### 9.4 支付记录（PaymentRecord）

链上交易与平台订单桥接对象，记录 `txHash / amount / fee / blockNumber / rawEvent`。

操作细节：

1. 支付记录按 `txHash + eventIndex` 幂等写入，避免重复入账。
2. 支付记录补充保存 `payer / payerKey / recipient / merchantOrderNo`，用于前台历史查询和后台筛选。
3. `payer` 查询需兼容 `Base58 / 41... / 0x...` 三种 Tron 地址格式。

### 9.5 扫块批次（ScannerBatch）

用于审计监听器每轮扫块与启停行为，确保“完整扫过、可回溯、可核账”。

操作细节：

1. 每轮扫块写入一条 `recordType=batch` 记录，至少包含 `fromBlock/toBlock/status/startedAt/endedAt`。
2. 监听器启动/停止写入 `recordType=lifecycle`，`lifecycleAction=start/stop`。
3. 每轮同时记录业务关联统计：`businessMatched/paymentsInserted/ordersConfirmed/idempotentSkipped/hasBusinessData`。
4. 保留 `serialNos/txHashes` 样本，便于按订单号或交易哈希回查扫块批次。
5. 服务重启后通过游标续扫，历史批次记录不覆盖，连续追加。

## 10. 当前成功标准

Shared V1 视为可交付，需同时满足：

1. 可创建订单并生成可用支付参数
2. 可发起链上支付且交易成功
3. 可监听 `PaymentReceived` 并确认订单
4. 可真实投递 Webhook 且可追踪
5. 支付资金进入合约托管余额
6. 商户可手动提款成功
7. owner 可提取手续费余额
8. 固定收款二维码可重复收款（连续两笔成功，且 `serialNo` 不同）
9. 扫块审计可验证连续性：可查到区块范围、启停记录、业务命中统计

操作细节：

1. 每条标准都要有可复现命令与输出截图（或日志）。
2. 验收报告必须记录交易哈希、订单号、回调结果。
3. 验收报告必须附 `listener/batches` 输出，证明扫块完整性与业务关联。

## 11. 当前项目情况总结（2026-03）

已完成：

1. SharedPayment 托管收款主链路可跑通（下单、支付、监听、确认、回调）。
2. 按单支付（order）、固定收款（fixed）、灵活收款（flexible）三种模式已在前后端分离实现。
3. 收款链接支持长期复用：固定模式自动建单，灵活模式先选链币金额再建单。
4. 支付页支持钱包发起支付、状态轮询、固定模式下一键继续下一笔。
5. 代币配置已落库，系统可下发 TRX + TRC20（含精度与地址）选项。
6. 扫块批次审计已接入：支持查询每轮扫块范围、生命周期、业务命中与样本。
7. 提现链路已切换为“商户钱包链上发起 + 后端记录 + 扫块补偿”，可避免记录遗漏。
8. 商户仪表盘已支持读取“商户可见”的合约配置与余额摘要。
9. ABI 同步脚本已覆盖 `api/web/merchant/admin` 四端，减少 ABI 硬编码风险。
10. 管理端合约控制台已支持统一提现交互与管理员提现历史记录。
11. 买家钱包支付历史查询已接入签名 challenge 校验。
12. 商户与平台联系方式已支持统一配置与浮动展示入口。
13. 三端地址组件与长文本复制组件已落地，商户端原始 JSON 直出已移除。

进行中：

1. 文档持续收敛到执行口径，减少历史草案干扰。
2. 交互细节持续简化（减少无效按钮与混合操作）。

下一步建议：

1. 完成提现链路验收记录（链上交易、接口记录、扫块补偿三段证据）。
2. 增加“测试数据一键清理脚本”，方便开发环境重置。
3. 补充 `mainnet` 配置集与发布前核对清单。
4. 在运维看板增加扫块完整性指标（批次数、命中率、失败批次、最近连续区块范围）。
