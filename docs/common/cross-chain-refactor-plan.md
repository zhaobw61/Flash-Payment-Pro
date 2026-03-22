# 跨链重构拆分计划（执行版）

## 1. 文档定位

1. 本文用于承接“直接重构为跨链多网络平台”的执行拆分。
2. 当前目标不是继续扩展 `Tron Nile/Mainnet` 的环境文件，而是从根上重构为：
   - 环境只分 `test / prod`
   - 链与网络配置进入数据库
   - 扫块、支付、提现、回调统一走适配器
3. 本文与进度文档配套使用：
   - 方案拆分：`docs/common/cross-chain-refactor-plan.md`
   - 进度跟踪：`docs/common/cross-chain-progress.md`

## 2. 重构目标

1. `.env` 只保留部署环境配置，不再承载链专属业务配置。
2. 数据库成为链、网络、合约、代币的唯一配置来源。
3. 所有业务记录强制带 `chain + network`。
4. 扫块器按“任务实例”独立运行，互不阻塞、互不干扰。
5. `ETH / BSC` 共用 `EVM Adapter`，避免复制一套又一套链逻辑。

## 3. 最终环境模型

### 3.1 环境层

只保留两套环境：

1. `test`
2. `prod`

`.env` 只保留：

1. `NODE_ENV`
2. `APP_ENV`
3. `PORT`
4. `MONGODB_URI`
5. JWT/注册密钥/签名密钥来源
6. worker 开关
7. 日志与监控基础配置

### 3.2 链网络层

进入数据库管理：

1. `chain`
2. `network`
3. `chainId`
4. `rpcUrl`
5. `apiKey`
6. `explorerBaseUrl`
7. `confirmations`
8. `nativeToken`
9. `status`

### 3.3 合约层

进入数据库管理：

1. `contractType`
2. `chain`
3. `network`
4. `address`
5. `version`
6. `abiKey`
7. `status`

## 4. 目标数据模型

### 4.1 新增配置集合

1. `chain_networks`
2. `chain_contracts`
3. `scanner_tasks`

### 4.2 扩展现有集合

1. `tokens`
2. `projects`
3. `orders`
4. `payment_links`
5. `payments`
6. `settlement_withdrawals`
7. `webhook_deliveries`
8. `scanner_cursors`
9. `scanner_locks`
10. `scanner_batches`

### 4.3 强制字段

所有核心业务数据必须具备：

1. `chain`
2. `network`

支付相关还必须具备：

1. `token`
2. `tokenAddress`
3. `tokenDecimals`

## 5. 目标代码结构

### 5.1 配置服务

新增：

1. `ChainNetworkService`
2. `ContractConfigService`
3. `TokenConfigService`
4. `ScannerTaskService`

### 5.2 适配器层

定义统一接口：

1. `ChainAdapter`
2. `PaymentAdapter`
3. `ScannerAdapter`
4. `ExplorerAdapter`
5. `WalletAdapter`

首批实现：

1. `TronAdapter`
2. `EvmAdapter`

### 5.3 业务层改造范围

首批改造：

1. `SignatureService`
2. `WalletOptionService`
3. `PaymentLinkService`
4. `OrderService / orderController`
5. `SettlementService`
6. 现有扫描器服务

## 6. 扫块器重构要求

### 6.1 任务唯一键

每个扫描任务的唯一粒度：

1. `chain`
2. `network`
3. `contractType`
4. `contractAddress`

### 6.2 独立运行原则

每个任务独立维护：

1. `cursor`
2. `lock`
3. `batch history`
4. `backoff`
5. `latestError`
6. `nextRunAt`

### 6.3 调度原则

1. 禁止“一个总循环串行扫所有链”。
2. 启动时读取 `scanner_tasks`。
3. 每个任务启动独立 runner。
4. 某条链节点异常，不得阻塞其他链或其他网络。

## 7. 前端环境处理原则

1. 前端只感知当前部署环境 `test / prod`。
2. 可选链、网络、代币、默认链展示统一由后端配置接口下发。
3. 前端不再为每条链复制一套 env 与钱包判断逻辑。
4. 买家支付页根据 `chain family` 选择钱包接入：
   - `tron` -> TronLink
   - `evm` -> MetaMask / EIP-1193

## 8. 执行拆分

### Phase 1：配置中心与模型落地

目标：

1. 落地 `chain_networks / chain_contracts / scanner_tasks`
2. 扩展 `tokens` 为多链模型
3. 审计所有业务表的 `chain/network` 字段缺口

交付物：

1. 数据模型
2. 索引设计
3. 初始化脚本

### Phase 2：Adapter 基座

目标：

1. 定义统一 adapter 接口
2. 先实现 `TronAdapter`
3. 把业务层从直接读取链 env 改成读取 adapter + 配置中心

交付物：

1. adapter 接口
2. `TronAdapter`
3. 现有支付签名/地址/浏览器链接的统一出口

### Phase 3：业务链路改造

目标：

1. 项目、订单、固定收款、支付记录、提现记录全量带 `chain/network`
2. 下单、签名、支付参数构建统一改为 adapter 驱动

交付物：

1. 下单链路重构
2. 固定收款链路重构
3. 提现链路重构

### Phase 4：扫块器重构

目标：

1. 扫块器改为多任务模型
2. `scanner_*` 表按任务粒度隔离
3. 管理端可查看每个任务独立状态

交付物：

1. `ScannerTaskRunner`
2. 任务调度器
3. 管理端状态页升级

### Phase 5：前端与管理端配置中心

目标：

1. 管理端新增链网络配置中心
2. 前端从后端读取链配置
3. 支付页按链族选择钱包逻辑

交付物：

1. 配置管理页面
2. 前端配置下发接口
3. 支付页多链钱包入口

### Phase 6：EVM 家族接入

目标：

1. 实现 `EvmAdapter`
2. 接入 `eth/sepolia` 与 `bsc-testnet`
3. 验证 `EVM` 链共用一套实现

交付物：

1. `EvmAdapter`
2. EVM 扫块实现
3. EVM 支付与提现联调

### Phase 7：环境收口与旧逻辑移除

目标：

1. 命令体系收敛为 `test / prod`
2. 删除旧的 `nile/mainnet` 扩张式 env 方案
3. 清理 Tron 专属写死逻辑

交付物：

1. 新命令体系
2. 旧配置下线清单
3. 迁移与回滚说明

## 9. 风险清单

1. 老数据缺失 `chain/network/tokenDecimals` 需要补数脚本。
2. 现有 Tron scanner 状态需要迁移到新任务主键模型。
3. 前端支付页将从单链钱包接入演变为链族分流，联调量较大。
4. 业务层目前仍存在 Tron 专属概念泄漏，需要统一抽离。

## 10. 验收标准

1. `.env` 中不再出现链专属业务配置。
2. 新增一条链网络主要通过后台配置完成，而不是修改业务主流程。
3. 所有新订单、新支付、新提现都带 `chain/network`。
4. 多链多网络扫块任务能并行运行且互不阻塞。
5. 管理端可按任务查看扫描状态、错误、退避与进度。
6. `ETH / BSC` 能复用一套 `EVM Adapter` 逻辑。
