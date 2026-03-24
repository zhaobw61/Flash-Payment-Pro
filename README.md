# Flash Payment

智能合约支付平台项目代码与文档仓库。

## 快速开始

1. 安装依赖（推荐 Node `20.19+`，并启用 Corepack）

```bash
corepack enable
npm ci
corepack pnpm -C apps/admin install --frozen-lockfile
corepack pnpm -C apps/merchant install --frozen-lockfile
```

说明：

- 根目录（api/web/contracts）使用 `npm` workspace 安装。
- `apps/admin`、`apps/merchant` 是各自独立的 `pnpm` monorepo（包含 `catalog:` 与内部 `workspace:*`），必须在各自目录安装。

2. 准备 API 环境变量

```bash
cp services/api/.env.example services/api/.env
```

需要重点确认这些值：

- `MONGODB_URI`：MongoDB 连接串
- `WEBHOOK_DELIVERY_*`：Webhook 多进程 worker / 超时 / 领取失效参数
- `ADMIN_JWT_SECRET` / `ADMIN_REGISTER_KEY`：管理端认证相关密钥

链配置统一维护在配置中心（Mongo 集合）：

- `chain_networks`：RPC、链 ID、私钥、确认数等网络参数
- `chain_contracts`：共享合约地址
- `scanner_tasks`：扫块任务配置

3. 启动后端 API（开发模式）

```bash
npm run dev:api
```

4. 执行端到端演示流程（需先启动 API）

```bash
npm run demo:api
```

## 命令约定

根目录：

```bash
# 一次启动全部开发进程（api + scanner + web + merchant + admin）
npm run dev

# 只启动后端核心进程
npm run dev:core

# 只启动前端三端
npm run dev:clients

# 分别启动单个项目
npm run dev:api
npm run dev:scanner
npm run dev:web
npm run dev:merchant
npm run dev:admin

# 网络体检 / 状态查看（读取 services/api/.env）
npm run status
npm run doctor

# 统一检查 / 构建
npm run check:all
npm run build:all

# 合约部署 / 配置校验 / 地址迁移
npm run verify:shared-contract
npm run deploy:shared-contract
npm run migrate:shared-contract -- --dry-run
```

各子项目约定：

- `services/api`：`dev / start / scanner:dev / scanner:start / import:tron-env / check / demo`
- `apps/web`：`dev / start / build / preview / check`
- `apps/merchant`：`dev / start / build / preview / check`
- `apps/admin`：`dev / start / build / preview / check`
- `contracts/tron`：`dev / start / build / deploy / deploy:shared / verify:config / check`

## 常用运维命令

```bash
# 部署 SharedPayment 合约（优先读取配置中心）
npm run deploy:shared-contract

# 合约重部署后执行迁移清理（新地址自动读取配置中心 active contract）
npm run migrate:shared-contract -- --dry-run
npm run migrate:shared-contract

# 只迁移指定旧地址（可逗号分隔多个）
npm run migrate:shared-contract -- --from <旧地址1,旧地址2> --dry-run
npm run migrate:shared-contract -- --from <旧地址1,旧地址2>

# 修复 challenge 旧唯一索引（多链登录升级后建议执行一次）
npm run repair:auth-indexes
```

## 2026-03-21 变更落实

- Web 新增“我的支付记录”能力：买家连接 TronLink 后，通过签名 challenge 查询当前钱包的链上支付历史。
- 买家支付历史已收口为“签名查询”，不再支持仅凭钱包地址直接公开读取。
- 公共历史查询已兼容 Tron 地址三种常见格式：`Base58(T...)`、`41...`、`0x...`。
- 下单、固定收款、提现金额换算统一改为以数据库中的代币配置 `decimals` 为准，不再固定按 `6` 位处理。
- 支付记录入库时会优先将代币归一为币种代码；支付列表与历史列表按币种筛选时同时兼容 `code / Base58 / 41 / 0x` 四类输入。
- 监听器主循环已从 `setInterval` 改为串行 `loop + sleep + backoff`，并新增 `nextRunAt / lastTickDurationMs / consecutiveFailures` 运行指标。
- Webhook 投递已从扫块热路径中解耦：监听器只写 delivery 记录并异步触发投递，不再同步阻塞扫块推进。
- 公共限流已改为 Mongo 共享窗口，适配 PM2 多进程部署；Webhook delivery 也已支持数据库领取执行，避免多 worker 重复投递。
- 买家支付历史里的项目补充信息已改成批量查询，避免单页记录逐条查询项目产生 N+1 开销。
- 管理端概览与商户详情统计已加入短缓存，降低高频打开页面时的 `countDocuments` 压力。
- 项目支持录入商户联系方式：`supportEmail`、`supportTelegram`。
- 平台支持联系方式改为系统配置项，管理端可维护；商户端与 Web 端通过右下角浮动入口统一展示。
- 管理端与商户端扩展了支付、提现、项目等列表的查询条件，支持更细的检索。
- 三端新增地址展示组件：默认显示 `Base58`，支持复制与 `Base58 / Hex` 翻转查看。
- 三端新增长文本复制组件：`txHash / orderId / paymentId / projectId / deliveryId / withdrawalId` 等长串文本支持缩略展示与一键复制。
- 商户端移除了“原始 JSON”直出能力，详情弹窗改为结构化展示，减少暴露内部事件对象与冗余字段。

## 仓库结构

- `docs/`：产品、架构、接口、排期文档
- `services/api/`：后端服务（Express）
- `apps/web`：官网与支付页前端骨架
- `apps/merchant`：商户平台（模板二开）
- `apps/merchant/STARTUP.md`：商户平台启动使用文档
- `apps/admin`：后台管理骨架
- `contracts/tron`：Tron 合约骨架、部署脚本、ABI 目录

## 当前实现阶段

- 当前执行版：`docs/step2-3/shared-v1-execution.md`
- 执行策略：先跑通 `Tron Nile + TRX + shared` 最小闭环，再扩展到 dedicated / 多链 / 复杂运营能力
- 跨链重构拆分：`docs/common/cross-chain-refactor-plan.md`
- 跨链重构进度：`docs/common/cross-chain-progress.md`
- 历史全量排期：`docs/archive/roadmap.md`、`docs/archive/dev-schedule.md`（保留参考）

## 文档导航

- `docs/common/product-overview.md`：产品概览与商业模式
- `docs/common/system-architecture.md`：系统架构与目录规划
- `docs/common/cross-chain-refactor-plan.md`：跨链重构拆分步骤
- `docs/common/cross-chain-progress.md`：跨链重构进度跟踪
- `docs/common/deploy-ubuntu-quickstart.md`：Ubuntu 部署速查
- `docs/common/github-server-auto-deploy.md`：GitHub 自动部署（跨电脑无缝）
- `docs/step1/contract-design.md`：SharedPayment 合约设计
- `docs/step1/sharedpayment-method-guide.md`：合约方法参数与示例
- `docs/step2-3/api-spec.md`：开放 API 规范
- `docs/step2-3/shared-v1-execution.md`：当前生效的 shared-v1 分步执行清单
- `docs/step2-3/acceptance-manual.md`：基础验收流程
- `docs/step2-3/step2-step3-acceptance.md`：Step2/Step3 验收细节
- `docs/step4/webhook-spec.md`：Webhook 规范
- `docs/step4/step4-webhook-acceptance.md`：Step4 Webhook 验收
- `docs/archive/business-flow.md`：核心业务流程（归档）
- `docs/archive/backend-design.md`：后端服务设计（归档）
- `docs/archive/frontend-planning.md`：官网、商户端、后台规划（归档）
- `docs/archive/admin-operations.md`：后台运营与运维管理（归档）
- `docs/archive/roadmap.md`：项目排期与里程碑（归档）
- `docs/archive/dev-schedule.md`：开发周期表（归档）
