# 合约设计（SharedPayment 当前版）

## 1. 当前范围

当前只支持一条链路：

- 链：`Tron Nile`
- 代币：`TRX`（原生币）+ `TRC20`（如 USDT）
- 模式：`shared` 公共合约
- 合约：`contracts/tron/contracts/SharedPayment.sol`

当前不做：

- 工厂合约 / 代理合约
- 独立部署合约
- 多链正式化接入（`BSC`、`Tron Mainnet`）

## 2. 资金模型

支付资金不直达商户钱包，先进入合约托管：

1. 买家调用 `pay(...)` 支付
2. 合约按支付费率扣手续费
3. 净额记入商户托管余额
4. 手续费记入 owner 手续费余额
5. 商户后续手动提现

## 3. 费率模型

费率单位为 `bps`（`10000 = 100%`）。

- 全局支付费率：`paymentFeeRate`
- 全局提现费率：`withdrawFeeRate`
- 商户覆盖支付费率：`setMerchantPaymentFeeRate`
- 商户覆盖提现费率：`setMerchantWithdrawFeeRate`

生效规则：

- 商户有覆盖配置时，优先使用商户费率。
- 未配置时，回退全局费率。

## 4. 核心方法分组

### 4.1 支付与提现

- `pay(request, signature)`
- `withdrawTRX(amount)`
- `withdrawToken(token, amount)`

### 4.2 Owner 管理

- `setSigner(newSigner)`
- `setPaymentFeeRate(newRate)`
- `setWithdrawFeeRate(newRate)`
- `setMerchantPaymentFeeRate(merchant, newRate)`
- `clearMerchantPaymentFeeRate(merchant)`
- `setMerchantWithdrawFeeRate(merchant, newRate)`
- `clearMerchantWithdrawFeeRate(merchant)`
- `pause()` / `unpause()`
- `ownerWithdrawTRXFees(amount, to)`
- `ownerWithdrawTokenFees(token, amount, to)`
- `emergencyTokenRecover(token, to, amount)`

### 4.3 查询

- `getMerchantBalance(merchant, token)`
- `getMyMerchantBalance(token)`
- `getOwnerFeeBalance(token)`
- `getMyOwnerFeeBalance(token)`
- `getMerchantPaymentFeeRate(merchant)`
- `getMerchantWithdrawFeeRate(merchant)`
- `getTotalNativeBalance()`
- `getTotalTokenBalance(token)`（支持 `token=address(0)` 查询 TRX 总余额）
- `getNativeSummary(merchant)`
- `getTokenSummary(merchant, token)`（支持 TRX 与代币）
- `previewWithdraw(merchant, token, amount)`

## 5. 关键事件

- `PaymentReceived`
- `MerchantWithdrawn`
- `OwnerFeeWithdrawn`
- `MerchantPaymentFeeRateUpdated`
- `MerchantWithdrawFeeRateUpdated`
- `PaymentFeeRateUpdated`
- `WithdrawFeeRateUpdated`
- `Paused`
- `Unpaused`

## 6. 地址与参数约定

- `NATIVE_TOKEN = address(0)` 表示 TRX。
- 链下/TronWeb 传参时，对应 hex 形式为：
  - `410000000000000000000000000000000000000000`
- 支付金额使用最小单位（sun）。

## 7. 安全与风控要点

- 支付签名强校验（`signer`）
- `serialNo` 防重放
- `deadline` 过期控制
- `pause` 全局风控开关
- 提现与手续费提取均有余额检查
- TRC20 转账使用安全调用，兼容非常规返回值代币（通过余额变动兜底校验）

## 8. 配套文档

- 方法参数/返回/示例：`docs/step1/sharedpayment-method-guide.md`
- 当前执行清单：`docs/step2-3/shared-v1-execution.md`
