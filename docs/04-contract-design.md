# 合约设计

## 1. 设计目标

合约层负责完成链上收款、事件输出和项目归属识别，同时为平台后端提供稳定可解析的支付事件结构。

当前 Shared V1（实际实现）新增约束：

- 买家支付金额先进入合约托管，不再实时转商户钱包
- 商户需要手动调用提款函数（输入代币与金额）
- 平台手续费地址已移除
- 合约创作者（owner）可从合约手续费余额中提款
- 支付手续费与商户提款手续费均为 `15 bps`（千五，可由 owner 调整）

当前关键方法（SharedPayment）：

- 支付：`pay(request, signature)`
- 商户提款：`withdrawTRX(amount)`、`withdrawToken(token, amount)`
- owner 手续费提款：`ownerWithdrawTRXFees(amount, to)`、`ownerWithdrawTokenFees(token, amount, to)`
- 应急全量提取（需 pause）：`ownerWithdrawAllTRX(to)`、`ownerWithdrawAllToken(token, to)`
- 风控/辅助：`previewWithdraw(...)`、`emergencyTokenRecover(...)`、`pause/unpause`

首期支持：

- `Tron Nile`

后续扩展：

- `Tron Mainnet`
- `BSC`

## 2. 合约体系

建议按以下类型规划：

- 通用收款合约
- 项目独立收款合约模板
- 工厂 / 代理部署合约
- 公共库与权限模块

首期必须包含：

- `Tron Nile` 公共收款合约
- `Tron Nile` 项目独立合约模板
- `Tron Nile` 工厂合约

## 3. 通用收款合约模式

### 3.1 适用对象

- 普通商户
- 低成本快速接入场景

### 3.2 核心要求

支付入口至少需要传入以下参数：

- `projectId`
- `merchantOrderNo`
- `token`
- `amount`
- `deadline`
- `signature`
- `payer`
- `extraData`

### 3.3 事件要求

后端必须能够稳定解析以下字段：

- `merchant`
- `project`
- `order`
- `token`
- `amount`
- `payer`
- `txHash`
- `fee`

建议统一事件语义为：

- `PaymentReceived`
- `PaymentRefunded`（预留）
- `ProjectBound`（如需要项目配置上链时）

### 3.4 归属判断

通用合约模式下，归属判断依赖两部分：

- 合约事件中的 `projectId`
- 业务订单参数中的 `merchantOrderNo`

因此合约事件必须保证字段完整、顺序稳定、可索引。

首期 `Tron Nile` 公共合约建议额外约束：

- 默认只支持 `TRX`
- `token` 为空地址或约定原生代币地址
- `amount` 在前端传人类可读值，在后端与合约换算为 `sun`
- 支付时计算支付手续费并在事件中输出 `fee`
- 支付净额记账到商户合约内余额，商户手动提款时再计算提款手续费

## 4. 独立合约模式

### 4.1 适用对象

- VIP 商户
- 高流水、强隔离场景

### 4.2 创建流程

1. 商户创建项目并选择独立合约模式
2. 平台调用工厂 / 代理合约
3. 在目标链部署项目专属收款合约
4. 平台记录部署交易和最终合约地址
5. 项目状态变更为可使用

### 4.3 工厂 / 代理接口边界

工厂或代理合约必须至少支持：

- 创建项目独立合约
- 查询项目对应合约地址
- 记录部署者 / 平台管理员权限
- 输出部署事件

建议部署事件包含：

- `projectId`
- `merchantId`
- `contractAddress`
- `chain`
- `version`

### 4.4 独立合约收款接口

独立合约应保持与通用合约相同或高度兼容的支付事件字段，以降低后端监听复杂度。

首期 `VIP` 独立合约建议支持：

- 项目级 `signer`
- 项目级 `projectId`
- 交易级 `serialNo`
- 支付成功事件输出 `fee`

## 5. 权限模型

### 5.1 平台管理员权限

- 管理工厂合约可用版本
- 管理部署模板
- 紧急暂停特定合约能力

### 5.2 商户权限

- 无直接合约管理员权限，避免平台外配置漂移
- 通过平台项目配置间接管理支付能力

### 5.3 紧急控制

建议保留以下能力：

- 暂停支付
- 禁用指定项目
- 停用指定代币

## 6. 升级策略

首期文档仅定义升级边界，不要求马上实现复杂升级治理。

建议策略：

- 通用合约按版本迭代，旧版本继续监听
- 独立合约通过工厂合约控制模板版本
- 所有版本和部署记录必须在后台可查询

## 7. 链差异要求

### 7.1 Tron

- 首期网络固定为 `Tron Nile`
- 前后端统一使用 `TronWeb`
- 首期只上线 `TRX`
- 明确 Base58 地址与 hex 地址转换规则
- 明确节点访问方式和事件订阅模式
- 明确资源消耗与手续费承担方式

### 7.2 BSC

- 确认 `BEP20` 支付场景
- 明确确认区块数
- 明确 Gas 成本与部署成本统计

## 8. 合约事件规范

所有收款事件需满足：

- 字段命名统一
- 索引字段稳定
- 足以支持后端做幂等处理

建议支付事件最小字段集：

```text
merchantId
projectId
merchantOrderNo
tokenAddress
amount
payer
receiverContract
timestamp
fee
```

后端补充字段：

- `txHash`
- `blockNumber`
- `confirmations`
- `chain`

## 9. 验收标准

- 通用合约模式可准确区分不同商户和项目
- 独立合约模式可为每个 VIP 项目生成专属合约
- 首期 `Tron Nile` 具备稳定一致的事件语义，后续扩展 `BSC`
- 后端无需依赖不稳定输入即可完成订单匹配
