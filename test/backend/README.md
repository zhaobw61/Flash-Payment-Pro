# Backend 全量自动化测试

## 目的

该目录用于服务端回归验证，覆盖：

1. 系统配置与链网络配置查询
2. 商户登录挑战、项目、订单、固定收款、支付、Webhook、结算
3. 买家签名查询支付历史
4. 扫块运行态与 Tron 监听接口
5. 管理员注册/登录与核心后台查询接口

## 运行方式

在仓库根目录执行：

```bash
npm run test:backend
```

Webhook 支付类型专项验证（普通单/固定单/灵活单）：

```bash
npm run test:backend:webhook-types
```

脚本会自动：

1. 启动 `services/api/src/server.js`
2. 等待 `/health` 就绪
3. 启动 `services/api/src/scanner.js`
4. 执行全套 HTTP 回归
5. 输出报告并停止进程

Webhook 支付类型专项脚本会自动：

1. 启动 `services/api/src/server.js`（默认端口 `3010`）
2. 启动本地 webhook mock 接收服务（默认端口 `3901`）
3. 创建普通单、固定单、灵活单并触发 `payment.confirmed` 投递
4. 校验回调签名头、投递状态、订单状态里的 `webhookDelivery`
5. 输出通过结果并停止进程

## 环境变量

可选覆盖项：

1. `BACKEND_TEST_API_PORT`：测试访问端口（默认读取 `services/api/.env` 的 `PORT`）
2. `BACKEND_TEST_START_TIMEOUT_MS`：服务启动超时（默认 `60000`）
3. `BACKEND_TEST_REQUEST_TIMEOUT_MS`：单请求超时（默认 `25000`）

Webhook 支付类型专项可选覆盖项：

1. `BACKEND_WEBHOOK_TEST_API_PORT`：专项脚本 API 端口（默认 `3010`）
2. `BACKEND_WEBHOOK_TEST_RECEIVER_PORT`：本地 webhook 接收端口（默认 `3901`）
3. `BACKEND_WEBHOOK_TEST_START_TIMEOUT_MS`：服务启动超时（默认 `60000`）
4. `BACKEND_WEBHOOK_TEST_REQUEST_TIMEOUT_MS`：单请求超时（默认 `25000`）

管理员用例依赖：

1. `ADMIN_REGISTER_KEY`（或 `services/api/.env` 中同名项）
2. 若未配置，管理员测试自动跳过

## 报告产物

1. `test/backend/TEST_REPORT.md`：人类可读报告
2. `test/backend/reports/latest.json`：结构化明细
