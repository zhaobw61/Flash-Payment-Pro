# Flash Payment 部署手册（最新配置中心版）

## 1. 目标与前提

本手册适用于当前“多链多网络 + 配置中心”架构，不再使用 `nile/mainnet` 分裂 env 文件。

前提：

1. 已安装 Node.js（建议 >= 22）与 npm。
2. MongoDB 已可访问。
3. 已准备管理员密钥与 JWT 密钥。

## 2. 环境准备

### 2.1 安装依赖

```bash
npm run install:all
```

### 2.2 配置服务端环境

只需要维护：`services/api/.env`

最少必须项：

1. `MONGODB_URI`
2. `ADMIN_JWT_SECRET`
3. `ADMIN_REGISTER_KEY`

可选项：

1. `PORT`
2. `LOG_LEVEL`
3. `PUBLIC_WEB_BASE_URL`（用于后端返回完整 buyer 链接）
4. 其他 worker/rate limit 参数

## 3. 初始化配置中心

### 3.1 初始化策略（当前默认）

1. 服务启动后会自动执行默认配置补齐（`chain_networks / chain_contracts / token_options`）。
2. 若当前环境只允许 `tron/nile`，执行：

```bash
npm run db:disable-non-tron-nile
```

### 3.2 校验配置中心

```bash
npm run status
npm run doctor
npm run verify:shared-contract
```

检查通过后再继续启动服务。

## 4. 合约部署与地址迁移

### 4.1 部署共享合约

```bash
npm run deploy:shared-contract
```

### 4.2 校验部署配置

```bash
npm run verify:shared-contract
```

### 4.3 合约地址替换与历史清理

```bash
npm run migrate:shared-contract
```

说明：该脚本会按新地址替换配置，并清理与旧合约强绑定的历史业务数据（保留商户与项目主数据）。

## 5. 服务启动

### 5.1 本地开发

```bash
npm run dev:api
npm run dev:scanner
npm run dev:web
npm run dev:merchant
npm run dev:admin
```

### 5.2 PM2 生产建议

```bash
npm run pm2:start
npm run pm2:logs
```

建议：

1. API 与 Scanner 分进程。
2. Scanner 在同一网络任务上保持单活（避免重复扫块竞争）。

### 5.3 一键部署脚本（推荐）

```bash
bash scripts/ops/deploy-server.sh
```

说明：

1. 脚本默认部署目录：`/opt/flash-payment/Flash-Payment`。
2. 默认分支：`main`。
3. 默认会同步 `PUBLIC_WEB_BASE_URL` 到 `services/api/.env`。
4. 脚本执行后会自动重载 Nginx 并做基础健康检查。

## 6. 部署后验收

### 6.1 快速验收

1. `GET /health`
2. `GET /api/system/config`
3. `GET /api/system/scanner-runtime`

### 6.2 自动化验收（新增）

```bash
npm run test:backend
npm run test:backend:webhook-types
```

产物：

1. `test/backend/TEST_REPORT.md`
2. `test/backend/reports/latest.json`
3. `test:backend:webhook-types` 直接在日志输出三类订单 webhook 校验结论（normal/fixed/flexible）。

## 7. 回滚流程

1. 暂停变更窗口，停止写入配置中心。
2. 恢复上一个配置快照（`chain_networks/chain_contracts/scanner_tasks`）。
3. 重启 API/Scanner。
4. 重新执行：`npm run doctor` + `npm run test:backend`。
5. 检查最近 30 分钟订单成功率与 webhook 成功率再恢复流量。
