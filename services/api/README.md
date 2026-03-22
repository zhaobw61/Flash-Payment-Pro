# Flash Payment API

后端服务（Express + MongoDB + 配置中心驱动多链网络）。

## 运行

1. 安装依赖

```bash
npm install
```

2. 初始化环境文件（仅基础配置）

```bash
cp services/api/.env.example services/api/.env
```

3. 启动 API

```bash
npm run dev:api
```

4. 启动扫描器（建议独立进程）

```bash
npm run dev:scanner
```

5. 可选演示

```bash
npm run demo:api
```

6. 语法检查

```bash
npm run check -w @flash-payment/api
```

## 环境变量（极简）

服务端 env 仅保留基础能力，不再使用 `TRON_*` 私钥/节点参数：

- `MONGODB_URI`：MongoDB 连接串（核心必填）
- `PORT` / `LOG_LEVEL` / `NODE_ENV`
- `WEBHOOK_DELIVERY_*`：Webhook worker 参数
- `MERCHANT_*`：项目上限与频控参数
- `ADMIN_JWT_SECRET` / `ADMIN_REGISTER_KEY`：管理端认证密钥

链相关配置统一从配置中心读取（Mongo）：

- `chain_networks`：`rpcUrl` / `apiKey` / `writePrivateKey` / `signerPrivateKey` / `confirmations`
- `chain_contracts`：各网络合约地址（`shared_payment`）
- `scanner_tasks`：扫块任务

首次迁移可执行（把旧 `.env` 的 Tron Nile 配置写入配置中心）：

```bash
npm run import:tron-env -w @flash-payment/api
```

## 配置中心检查命令

```bash
npm run status
npm run doctor
```

- `status`：输出 env 基础项 + 配置中心快照（网络、合约、扫描任务）
- `doctor`：检查 env 必填项、数据库连接、配置中心完整性与 RPC 可达性

## 商户请求头

- `x-merchant-wallet`（必填）
- `x-merchant-chain`（可选，默认 `tron`）

## 主要接口

### Tron Listener / Scanner

- `GET /api/tron/config`
- `POST /api/tron/listener/start`
- `POST /api/tron/listener/stop`
- `GET /api/tron/listener/status`
- `GET /api/system/config`
- `GET /api/system/tokens?includeInactive=true`

### 合约交互

- `POST /api/tron/contracts/shared/pay`
- `GET /api/tron/contracts/shared/serial-used?contractAddress=T...&serialNo=ORDER-001`
- `GET /api/tron/tx/:txHash`

`shared/pay` 示例：

```json
{
  "contractAddress": "T...",
  "projectId": "proj_001",
  "recipient": "T...",
  "token": "",
  "amount": "10000",
  "serialNo": "ORDER-001",
  "deadline": 1735689600,
  "signature": "0x...",
  "callValue": "10000",
  "feeLimit": 100000000
}
```

`token` 约定：

- `""` 或省略表示 `TRX`
- 非空时传 TRC20 合约地址

## 事件入账行为

监听器/扫描器处理 `PaymentReceived`：

1. 匹配 `projectId + serialNo` 的 pending 订单
2. 订单置为 `confirmed`
3. 支付记录幂等写入（`txHash + eventIndex`）
4. 创建异步 webhook delivery

## 说明

- ABI 来源：`contracts/tron/abis/SharedPayment.abi.json`
- 默认币种配置存储于 `tokens` 集合，服务启动会补齐缺省项
