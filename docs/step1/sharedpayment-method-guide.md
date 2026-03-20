# SharedPayment.sol 方法讲解（含参数/返回/示例）

对应合约文件：`contracts/tron/contracts/SharedPayment.sol`  
适用网络：`Tron Nile`

## 1. 基础约定

- `NATIVE_TOKEN = 0x0000000000000000000000000000000000000000`，代表 TRX。
- 费率单位 `bps`：`10000 = 100%`，`15 = 0.15%（千五）`。
- 商户费率规则：商户有覆盖配置时优先；否则回退全局费率。

## 2. 写方法（状态变更）

| 方法 | 参数 | 返回 | 权限 | 说明 |
|---|---|---|---|---|
| `transferOwnership` | `newOwner: address` | 无 | `onlyOwner` | 转移 owner |
| `setSigner` | `newSigner: address` | 无 | `onlyOwner` | 更新签名地址 |
| `setPaymentFeeRate` | `newRate: uint256` | 无 | `onlyOwner` | 设置全局支付费率 |
| `setWithdrawFeeRate` | `newRate: uint256` | 无 | `onlyOwner` | 设置全局提现费率 |
| `setMerchantPaymentFeeRate` | `merchant: address, newRate: uint256` | 无 | `onlyOwner` | 设置商户支付费率覆盖 |
| `clearMerchantPaymentFeeRate` | `merchant: address` | 无 | `onlyOwner` | 清除商户支付费率覆盖 |
| `setMerchantWithdrawFeeRate` | `merchant: address, newRate: uint256` | 无 | `onlyOwner` | 设置商户提现费率覆盖 |
| `clearMerchantWithdrawFeeRate` | `merchant: address` | 无 | `onlyOwner` | 清除商户提现费率覆盖 |
| `pause` | 无 | 无 | `onlyOwner` | 暂停支付与商户提现 |
| `unpause` | 无 | 无 | `onlyOwner` | 恢复支付与商户提现 |
| `pay` | `request: PaymentRequest, signature: bytes` | 无 | 公共 | 用户支付入口，资金留存合约 |
| `withdrawTRX` | `amount: uint256` | 无 | 公共 | 商户提 TRX |
| `withdrawToken` | `token: address, amount: uint256` | 无 | 公共 | 商户提代币 |
| `ownerWithdrawTRXFees` | `amount: uint256, to: address` | 无 | `onlyOwner` | owner 提 TRX 手续费 |
| `ownerWithdrawTokenFees` | `token: address, amount: uint256, to: address` | 无 | `onlyOwner` | owner 提代币手续费 |
| `emergencyTokenRecover` | `token: address, to: address, amount: uint256` | 无 | `onlyOwner` | 紧急恢复误转代币（需 pause） |

`PaymentRequest` 结构：

| 字段 | 类型 | 说明 |
|---|---|---|
| `projectId` | `string` | 项目 ID |
| `recipient` | `address` | 商户地址 |
| `token` | `address` | `NATIVE_TOKEN` 表示 TRX；非零地址表示 TRC20 代币合约地址 |
| `amount` | `uint256` | 支付金额（sun） |
| `serialNo` | `string` | 业务唯一流水号 |
| `deadline` | `uint256` | 订单过期时间（秒） |

## 3. 读方法（查询）

| 方法 | 参数 | 返回 |
|---|---|---|
| `isPaymentSerialNoUsed` | `serialNo: string` | `bool` |
| `getMerchantBalance` | `merchant: address, token: address` | `uint256` |
| `getMyMerchantBalance` | `token: address` | `uint256` |
| `getOwnerFeeBalance` | `token: address` | `uint256` |
| `getMyOwnerFeeBalance` | `token: address` | `uint256`（`onlyOwner`） |
| `getMerchantPaymentFeeRate` | `merchant: address` | `(bool enabled, uint256 configuredRate, uint256 effectiveRate)` |
| `getMerchantWithdrawFeeRate` | `merchant: address` | `(bool enabled, uint256 configuredRate, uint256 effectiveRate)` |
| `getTotalNativeBalance` | 无 | `uint256` |
| `getTotalTokenBalance` | `token: address` | `uint256`（`token=address(0)` 时等同 TRX 总余额） |
| `getNativeSummary` | `merchant: address` | `(uint256 merchantNativeBalance, uint256 ownerNativeFeeBalance, uint256 totalNativeBalance)` |
| `getTokenSummary` | `merchant: address, token: address` | `(uint256 merchantTokenBalance, uint256 ownerTokenFeeBalance, uint256 totalTokenBalance)` |
| `getPaymentDigest` | `request: PaymentRequest` | `bytes32` |
| `previewWithdraw` | `merchant: address, token: address, amount: uint256` | `(uint256 available, uint256 fee, uint256 netAmount, bool sufficient)` |

## 4. 关键返回解释

- `getMerchantPaymentFeeRate/getMerchantWithdrawFeeRate`
  - `enabled=false`：该商户未启用覆盖，实际使用全局费率。
  - `configuredRate`：商户配置值（清除后通常为 `0`）。
  - `effectiveRate`：真正生效值（前端应优先展示这个）。

- `previewWithdraw`
  - `available`：可提现余额。
  - `fee`：本次预计手续费。
  - `netAmount`：预计到账额。
  - `sufficient`：余额是否充足。

## 5. 调用示例（TronWeb）

### 5.1 查询商户 TRX 余额

```js
const NATIVE_TOKEN = "410000000000000000000000000000000000000000"; // tron hex address(0)
const bal = await contract.getMerchantBalance(merchantAddress, NATIVE_TOKEN).call();
console.log("merchant trx balance:", bal.toString());
```

### 5.2 配置商户个性化费率（owner）

```js
await contract.setMerchantPaymentFeeRate(merchantAddress, 20).send(); // 0.20%
await contract.setMerchantWithdrawFeeRate(merchantAddress, 30).send(); // 0.30%

const payRate = await contract.getMerchantPaymentFeeRate(merchantAddress).call();
console.log(payRate);
```

### 5.3 支付（用户，TRX）

```js
const req = {
  projectId: "proj_123",
  recipient: merchantAddress,
  token: "410000000000000000000000000000000000000000", // TRX
  amount: "10000000", // 10 TRX
  serialNo: "MO-10001",
  deadline: 1773729945
};

await contract.pay(req, signature).send({
  callValue: Number(req.amount)
});
```

### 5.4 支付（用户，TRC20）

```js
const USDT = "41eca9bc828a3005b9a3b909f2cc5c2a54794de05f"; // Tron hex 地址
const req = {
  projectId: "proj_123",
  recipient: merchantAddress,
  token: USDT,
  amount: "1500000", // 1.5 USDT（6 位精度）
  serialNo: "MO-10002",
  deadline: 1773729945
};

// 先确保用户对 SharedPayment 合约有足够 allowance，再调用 pay
await contract.pay(req, signature).send({ callValue: 0 });
```

### 5.5 商户提现 TRX 前预估 + 提现

```js
const NATIVE_TOKEN = "410000000000000000000000000000000000000000";
const preview = await contract.previewWithdraw(merchantAddress, NATIVE_TOKEN, "5000000").call();
console.log(preview);

await contract.withdrawTRX("5000000").send();
```

### 5.6 商户提现 Token 前预估 + 提现

```js
const USDT = "41eca9bc828a3005b9a3b909f2cc5c2a54794de05f";
const preview = await contract.previewWithdraw(merchantAddress, USDT, "1500000").call();
console.log(preview);

await contract.withdrawToken(USDT, "1500000").send();
```

## 6. 常见错误

- `TokenNotSupported`：错误把 `address(0)` 传给 `withdrawToken/ownerWithdrawTokenFees/emergencyTokenRecover`。
- `SerialNoUsed`：同一 `serialNo` 重复支付。
- `ExpiredDeadline`：订单已过期。
- `InsufficientBalance`：商户余额或手续费余额不足。
- `ProjectPausedError`：合约被 `pause()`，支付/商户提现不可执行。
- `TransferFailed`：TRX/TRC20 转账失败（常见于余额不足、allowance 不足、或代币合约返回异常）。
