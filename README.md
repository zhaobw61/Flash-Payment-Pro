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