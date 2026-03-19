# Step6 发布前最小验收

适用范围：
- 网络：`Tron Nile`
- 模式：`shared`
- 代币：`TRX`

目标：
- 对 `shared + TRX + Nile` 做最小发布验收

当前结论：
- Step1 到 Step5 已完成
- 当前正式进入 Step6 最终验收

## 1. 最终通过标准

以下项目全部通过，Step6 才算通过：

1. 支付成功
2. 重复单号失败
3. 过期签名失败
4. 无效签名失败
5. 支付资金进入合约托管
6. 商户提款成功
7. owner 手续费提款成功
8. 监听稳定
9. Webhook 可追踪
10. 文档、合约地址、ABI 一致

## 2. 验收顺序

建议按这个顺序执行，不要跳步：

1. 环境校验
2. 正常支付链路
3. 异常支付链路
4. 资金与提款链路
5. 扫块与 Webhook 链路
6. 文档与产物一致性校验
7. 输出最终结论

## 3. 环境校验

启动服务：

```bash
npm run dev:api
npm run dev:scanner
node test/step6/receiver.mjs
```

确认项：
- API 可访问
- scanner 正常运行
- Step4 receiver 正常监听
- `services/api/.env` 中合约地址、私钥、签名私钥已配置

通过标准：
- 服务无启动报错
- 能正常访问接口

## 4. 正常支付链路

需要验证：
- 创建项目成功
- 创建订单成功
- 真实链上支付成功
- 交易回执为 `SUCCESS`
- 订单状态最终变为 `confirmed`

参考：
- `docs/step2-3/acceptance-manual.md`
- `docs/step2-3/step2-step3-acceptance.md`

执行脚本：

```bash
node test/step6/normal-payment.mjs
```

通过标准：
- `txid` 生成成功
- `/api/tron/tx/:txHash` 回执 `receipt.result = SUCCESS`
- `/api/orders/:orderId/status` 最终为 `confirmed`
- `latestPayment.txHash` 与本次 `txid` 一致
- webhook delivery 存在

记录项：
- `projectId`
- `orderId`
- `merchantOrderNo`
- `serialNo`
- `txHash`

## 5. 异常支付链路

### 5.1 重复单号失败

验证方式：
- 使用同一个 `merchantOrderNo` 再创建一次订单或再发起支付

执行脚本：

```bash
node test/step6/duplicate-order.mjs
```

通过标准：
- 接口明确失败
- 不会生成第二笔有效支付

### 5.2 过期签名失败

验证方式：
- 使用已过期 `deadline` 的支付参数发起支付

执行脚本：

```bash
node test/step6/expired-signature.mjs
```

通过标准：
- 链上或接口返回过期错误
- 不会入账

### 5.3 无效签名失败

验证方式：
- 篡改签名或使用错误签名发起支付

执行脚本：

```bash
node test/step6/invalid-signature.mjs
```

通过标准：
- 验签失败
- 不会入账

## 6. 资金与提款链路

### 6.1 支付资金进入合约托管

验证方式：
- 正常支付后，查询商户余额与平台手续费余额

执行脚本：

```bash
node test/step6/custody-balance.mjs
```

通过标准：
- 商户余额增加
- owner 手续费余额增加
- 资金未直接打到商户外部钱包

### 6.2 商户提款成功

验证方式：
- 调用商户提现流程

执行脚本：

```bash
node test/step6/merchant-withdraw.mjs
```

通过标准：
- 商户提款交易成功
- 商户托管余额扣减
- 到账金额符合手续费预期

### 6.3 owner 手续费提款成功

验证方式：
- 调用 owner 提取手续费流程

执行脚本：

```bash
node test/step6/owner-withdraw-fees.mjs
```

通过标准：
- 提现成功
- owner 手续费余额扣减

## 7. 扫块与 Webhook 链路

### 7.1 监听稳定

验证方式：
- 连续完成至少 1 笔真实支付
- 查询 listener 状态与 batches 审计记录

通过标准：
- 订单从 `pending` 正常推进到 `confirmed`
- batches 有记录
- 无明显重复入账或漏单

### 7.2 Webhook 可追踪

验证方式：
- 复用 Step4 脚本

执行：

```bash
node test/step4/trigger.mjs list-deliveries
node test/step4/trigger.mjs judge
```

通过标准：
- deliveries 有记录
- 成功路径可验签
- 失败路径可重试
- 当前成功路径判定通过

## 8. 文档、合约地址、ABI 一致性

需要比对：
- 部署地址是否与当前服务配置一致
- ABI 是否与当前合约方法一致
- 文档是否与当前实现一致

重点检查文件：
- `contracts/tron/contracts/SharedPayment.sol`
- `contracts/tron/abis/SharedPayment.abi.json`
- `contracts/tron/deployments/shared.json`
- `docs/step1/contract-design.md`
- `docs/step1/sharedpayment-method-guide.md`
- `docs/step2-3/api-spec.md`

通过标准：
- 合约地址一致
- ABI 与当前合约可对上
- 文档未描述已删除能力

## 9. 最终验收记录模板

1. 验收日期：
2. 环境：
3. 项目ID：
4. 成功订单ID：
5. 成功交易哈希：
6. 重复单号校验结果：
7. 过期签名校验结果：
8. 无效签名校验结果：
9. 商户提款结果：
10. owner 提款结果：
11. scanner 校验结果：
12. webhook 校验结果：
13. 文档一致性结果：
14. 最终结论：通过 / 不通过

## 10. 当前建议

建议按下面的方式推进：

1. 先跑一轮“正常支付 + 扫块确认 + Webhook 成功”
2. 再补三类异常验证：重复单号、过期签名、无效签名
3. 最后跑提款与文档一致性检查

如果这一轮都通过，就可以正式给出“Step6 验收通过”的结论。
