# 跨链重构进度跟踪

## 1. 使用说明

1. 本文只记录“跨链重构”推进状态。
2. 状态定义：
   - `todo`：未开始
   - `doing`：进行中
   - `done`：已完成
   - `blocked`：存在阻塞
3. 若方案调整，先更新 `docs/common/cross-chain-refactor-plan.md`，再更新本文。

## 2. 总进度

| 模块 | 状态 | 说明 |
| --- | --- | --- |
| 方案与边界统一 | `done` | 已确认直接按跨链平台重构，不走过渡方案 |
| 配置中心建模 | `doing` | 已落地模型、索引、基础读取接口；运行时默认链路、钱包选项、系统配置、native token 解析已开始统一走数据库链配置 |
| Adapter 基座 | `doing` | 已落地 `Chain/Payment/Scanner Adapter` 基础结构，Tron 扫描事件与链上拉取逻辑已大部分迁入 adapter |
| 业务表多链化 | `doing` | 项目、订单、固定收款、支付、提现主表已补 `chain/network/tokenDecimals`，继续清理少量旧默认值与查询遗漏；支付/提现服务层已移除直接 `TronWeb` 依赖并统一走 adapter 归一化 |
| 扫块器多任务化 | `doing` | 已抽出 `ScannerTaskRunner`，Tron/EVM 均已改为按 `taskKey` 独立 runtime 启动与状态聚合；Tron 调试监听接口已补任务过滤与任务列表查询 |
| 前端配置下发 | `doing` | 系统配置接口已支持链网络/任务/按链取代币，钱包列表已按链族返回；Tron 调试接口也已按 `chain/network` 作用域解析 |
| EVM 接入 | `doing` | 已落地 `eth/sepolia` 链网络、合约、扫描任务骨架 seed，扫描器已可解码事件并写入订单确认/提现记录 |
| 环境收口 | `done` | 已移除 `nile/mainnet` 双网络命令与 env 路线，统一为 `.env + 配置中心` |

## 3. 当前阶段

当前阶段：`Phase 2/4 并行推进 - Adapter 基座 + 扫块器重构`

当前重点：

1. 继续清理服务层残留的单链默认值，统一按数据库中的 `chain/network/tokenDecimals` 为准（认证签名校验已按 `chain/network` 作用域选择 Tron 节点）。
2. 把 `SettlementService` 的余额读取进一步从 Tron 专属实现抽到链适配层（`SettlementService/PaymentRecordService` 已移除对 `getTronWeb` 的直接依赖）。
3. 继续去掉旧 `Tron listener + 静态 token 配置` 的运行时依赖，统一到 `scanner + chain config + token options`（Tron 监听器已任务化；Tron 合约服务已按配置中心链路作用域解析）。

## 4. 阶段任务板

### Phase 1：配置中心与模型落地

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 设计 `chain_networks` 结构 | `done` | 已在后端落地基础模型与索引 |
| 设计 `chain_contracts` 结构 | `done` | 已在后端落地基础模型与索引 |
| 设计 `scanner_tasks` 结构 | `done` | 已在后端落地基础模型与索引 |
| 扩展 `tokens` 为多链模型 | `done` | 当前 tokens 已具备 `chain/network/decimals` |
| 审计业务表 `chain/network` 缺口 | `doing` | 订单、固定收款、提现查询过滤与项目创建默认链路已补齐；支付事件落库已移除隐藏的 `tron` 默认回退 |

### Phase 2：Adapter 基座

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 定义 `ChainAdapter` 接口 | `done` | 已落地链基础接口与浏览器链接能力 |
| 定义 `PaymentAdapter` 接口 | `done` | 已落地接口并接入 Tron 支付签名 |
| 定义 `ScannerAdapter` 接口 | `doing` | 已落地接口并接入任务 key、事件标准化、链上扫描基础能力，继续补业务落库映射 |
| 实现 `TronAdapter` | `done` | 已落地地址标准化与 explorer URL 组装 |
| 实现 `EvmAdapter` | `done` | 已接入 `ethers.js` 并落地首版地址校验与标准化 |

### Phase 3：业务链路改造

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 下单链路接入 adapter | `doing` | 已补 `chain/network/tokenAddress/tokenDecimals` 写入基础字段，并将签名输出的 `chainId` 切到数据库网络配置 |
| 固定收款链路接入 adapter | `doing` | 已补 `chain/network/tokenDecimals` 基础字段，并清理部分 `TRX` 默认值与静态 token 反查依赖 |
| 提现链路接入 adapter | `doing` | 已补 `chain/network/tokenDecimals` 基础字段，提现记录查询已支持 `chain/network` 过滤，余额/预览只读调用已改走按链族分发的共享合约读取服务 |
| 支付记录统一多链化 | `doing` | 已补基础字段，并新增通用 `ChainEvent` 支付落库入口 |

### Phase 4：扫块器重构

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 抽象 `ScannerTaskRunner` | `done` | 已落地通用 runner，Tron/EVM listener 都已接入 |
| `scanner_*` 表按任务粒度重构 | `doing` | 已有任务模型与按 family 分发的任务注册中心，后续继续扩大 runner 覆盖面 |
| 管理端任务状态页升级 | `done` | 管理端已接入 `scanner-runtime` 运行态接口，支持按 `family/chain/network` 查看任务状态，并联动扫块审计过滤；旧 `listener/status` 前端依赖已清理，合约控制台与底部钱包入口都已切到按链路作用域工作 |

### Phase 5：前端与配置中心

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 管理端链网络配置页面 | `todo` | 后台维护链配置 |
| 前端链配置下发接口 | `doing` | 系统/代币接口已支持按 `chain/network` 读取，`/api/system/config` 运行时默认链路已改成配置中心驱动，且不再暴露旧 listener 配置；Tron 调试接口的配置/查询也已按 `chain/network` 作用域解析 |
| Web 支付历史链感知 | `doing` | 公共支付历史查询、签名校验与前端支付历史页已按当前 `chain/network` 作用域查询 |
| Web 调试中心接运行态 | `doing` | 调试中心已接入 `/api/system/scanner-runtime` 并展示多任务扫描状态 |
| 商户开发文档多链化 | `doing` | 文档示例已改成按项目 `chain/network` 和系统代币配置接入，不再写死 `tron` 口径 |
| 商户端链配置动态化 | `doing` | 项目、订单、固定收款、提现、仪表盘已开始按 `/api/system/chains` 和项目 `chain/network` 作用域工作；商户登录已支持按链选择钱包签名，提现和合约只读已具备 `tron / evm` 分流骨架 |
| 管理端商户费率链感知 | `doing` | 商户费率弹窗已支持按 `chain/network` 选择目标链路，并按 `tron / evm` 分流读取和写入 shared_payment 合约中的商户费率 |
| 支付页钱包接入分流 | `doing` | `PayPage` 已具备 `tron / evm` 支付分流骨架，`ethers` 已改为懒加载拆包，后续继续补公共钱包状态 |
| Web 链菜单动态化 | `done` | 顶部链菜单、全局钱包状态与 EVM 钱包事件同步已接入 `/api/system/chains`，不再依赖前端静态链列表 |
| Web 合约验收台链感知 | `doing` | `ContractLab` 已支持按 `tron / evm` 分流执行共享支付合约标准 ABI，补充了浏览器跳转、错误翻译与高风险方法提示；EVM 当前仍为 Beta 能力 |

### Phase 6：EVM 接入

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 实现 `EvmAdapter` | `done` | 已接入 `ethers.js` 并落地首版地址标准化 |
| 接入 `eth/sepolia` | `doing` | 已落地链网络、合约、扫描任务 seed + EVM 事件解码、订单确认、提现记录、批次统计 |
| 接入 `bsc-testnet` | `todo` | 测试网先行 |

### Phase 7：环境收口

| 任务 | 状态 | 备注 |
| --- | --- | --- |
| 命令体系切换为单一配置中心模式 | `done` | 根命令与子项目命令已去除按链拆分 |
| 清理旧 `nile/mainnet` 方案 | `done` | 已删除冗余 env 模板与脚本 |
| 输出迁移/回滚文档 | `todo` | 保障上线可控 |

## 5. 已完成前置共识

1. 不再继续沿“每条链一套 env”扩展。
2. 扫块器必须按任务独立运行，互不阻塞、互不干扰。
3. 环境只保留 `test / prod` 两套。
4. 数据库配置将成为链、网络、合约、代币的唯一业务来源。
5. `ETH / BSC` 将共用 `EVM Adapter`。

## 6. 下一个明确动作

1. 继续把 `SettlementService` 的只读分发能力进一步抽象到 adapter 层，而不只是服务层分发。
2. 继续清理 `TronContractService / tronController / tronConfig` 中仅供旧模式使用的单链遗留入口（已完成 `TronContractService` 作用域化和 `config/tron.js` 退出运行时依赖）。
3. 开始落下一批 `bsc / eth` 配置 seed，并验证多任务扫描互不干扰（尤其是 Tron/EVM 并行跑批）。
