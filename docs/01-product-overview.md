# 产品概览（Shared V1 当前执行版）

## 1. 产品目标

Flash Payment 是一个面向商户的链上支付基础设施，当前阶段目标是跑通一条最小可交付主链路：

- 链：`Tron Nile`
- 代币：`TRX`
- 模式：`shared` 公共合约
- 资金模型：买家支付后先进入合约托管，商户手动提款

我们当前优先保证“能稳定收款、能稳定确认、能稳定通知、能稳定提款”。

操作细节：

1. 运维先完成合约部署并登记 `TRON_SHARED_CONTRACT_ADDRESS`。
2. 商户侧通过项目接口创建 `shared` 项目，后端自动绑定共享合约地址。
3. 联调按“下单 -> 支付 -> 监听确认 -> Webhook -> 提款”顺序执行，不跨步。

## 2. 当前定位

平台提供统一的收款接入能力，而不是单商户自建脚本。平台负责：

- 商户与项目管理
- 下单与签名参数生成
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

操作细节：

1. 打开支付链接页面确认金额和订单号。
2. 使用 TronLink 扫码或点击“立即支付”发起链上交易。
3. 支付完成后回到商户页面查看结果。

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

1. 前端支付金额用 `sun` 传入，后端统一做金额转换。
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

### 4.3 手续费提款（合约创作者）

owner 调用 `ownerWithdrawTRXFees(amount, to)` 或 `ownerWithdrawTokenFees(token, amount, to)`：

- 从手续费余额中提取 TRX 或代币

操作细节：

1. 提取前查询 `getOwnerFeeBalance(token)`。
2. `to` 地址需提前做白名单/复核（运营流程约束）。
3. 提取完成后归档交易哈希用于审计。

### 4.4 合约方法说明

按角色划分的主要方法如下：

商户侧：

- `withdrawTRX(amount)`：提取商户 TRX 托管余额（按提款费率扣费）
- `withdrawToken(token, amount)`：提取商户代币托管余额（按提款费率扣费）
- `getMyMerchantBalance(token)`：查询调用者自己的托管余额

管理员（owner）侧：

- `ownerWithdrawTRXFees(amount, to)`：提取 TRX 手续费余额
- `ownerWithdrawTokenFees(token, amount, to)`：提取代币手续费余额
- `ownerWithdrawAllTRX(to)`：应急提取合约内全部 TRX（需先 `pause`）
- `ownerWithdrawAllToken(token, to)`：应急提取合约内全部指定代币（需先 `pause`）
- `emergencyTokenRecover(token, to, amount)`：误转代币应急提取（需先 `pause`）

查询与风控辅助：

- `getMerchantBalance(merchant, token)`：查询任意商户托管余额
- `getOwnerFeeBalance(token)`：查询手续费余额
- `getTotalNativeBalance()`：查询合约当前 TRX 总余额
- `getTotalTokenBalance(token)`：查询合约当前指定代币总余额
- `getNativeSummary(merchant)`：返回商户 TRX 余额、owner TRX 手续费余额、合约 TRX 总余额
- `getTokenSummary(merchant, token)`：返回商户代币余额、owner 代币手续费余额、合约代币总余额
- `previewWithdraw(merchant, token, amount)`：提款前预估（可提余额/手续费/到账额/是否充足）

## 5. 当前产品范围（纳入）

- `Tron Nile + TRX + shared`
- 合约托管收款
- 商户手动提款
- Owner 提取手续费余额
- 订单状态流转（`pending -> confirmed`）
- 链上监听 + 幂等入账
- Webhook 真实 HTTP 投递
- 支付链接与支付二维码页面

操作细节：

1. 范围内需求必须可在测试网闭环复现并有日志证据。
2. 所有新增功能优先落到 `shared` 主链路，不做并行新模式。
3. 发布前至少完成一次端到端验收记录。

## 6. 当前不做（冻结）

- `factory / dedicated` 独立合约路线
- `TRC20` 正式接入
- 多链（`BSC`、`Tron Mainnet`）正式联调
- 法币出入金
- 复杂清结算与账单系统

操作细节：

1. 冻结项需求统一登记到待办，不插入当前迭代。
2. 若确需插入，先做影响评估并单独排期。

## 7. 支付链接与支付页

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

支付页支持：

- 展示金额、链、订单信息
- 生成二维码
- 吊起 TronLink 发起支付
- 自动轮询支付状态，已支付后切为完成态

操作细节：

1. 下单后由后端返回 `paymentUrl`，前端仅透传展示。
2. 支付页默认轮询 `serial-used` 与 `tx` 回执状态。
3. 状态确认后隐藏支付按钮，防止重复支付。

## 8. 最小业务单元

### 8.1 商户（Merchant）

以钱包地址为主身份，对应权限与项目集合。

操作细节：商户身份由请求头或登录态注入，接口层必须做商户隔离校验。

### 8.2 项目（Project）

业务隔离单元，绑定合约地址、回调配置、订单与支付记录。

操作细节：项目创建后应立即完成凭证、Webhook、合约地址三项初始化。

### 8.3 订单（Order）

一次支付意图，状态从 `pending` 到 `confirmed`。

操作细节：订单创建时必须保证 `projectId + merchantOrderNo` 唯一。

### 8.4 支付记录（PaymentRecord）

链上交易与平台订单桥接对象，记录 `txHash / amount / fee / blockNumber / rawEvent`。

操作细节：支付记录按 `txHash + eventIndex` 幂等写入，避免重复入账。

## 9. 当前成功标准

Shared V1 视为可交付，需同时满足：

1. 可创建订单并生成可用支付参数
2. 可发起链上支付且交易成功
3. 可监听 `PaymentReceived` 并确认订单
4. 可真实投递 Webhook 且可追踪
5. 支付资金进入合约托管余额
6. 商户可手动提款成功
7. owner 可提取手续费余额

操作细节：

1. 每条标准都要有可复现命令与输出截图（或日志）。
2. 验收报告必须记录交易哈希、订单号、回调结果。
