# 管理端说明（apps/admin）

## 1. 目标

`apps/admin` 用于平台运营与风控管理，不面向商户。  
与 `apps/merchant` 的核心区别：

1. 登录方式改为账号密码。
2. 权限对象是平台管理员（admin），不是商户钱包。
3. 接口全部走 `/api/admin/*`。

## 2. 登录与鉴权

## 2.1 登录接口

- `POST /api/admin/auth/login`
- body:

```json
{
  "username": "admin",
  "password": "ChangeMe123!"
}
```

返回：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "accessToken": "jwt...",
    "tokenType": "Bearer",
    "admin": {
      "adminId": "adm_xxx",
      "username": "admin",
      "displayName": "系统管理员",
      "status": "active",
      "lastLoginAt": "2026-03-20T..."
    }
  }
}
```

## 2.2 当前登录态

- `GET /api/admin/auth/me`
- header: `Authorization: Bearer <accessToken>`

## 2.3 环境变量

`services/api/.env` 需要配置：

- `ADMIN_JWT_SECRET`
- `ADMIN_JWT_EXPIRES_SEC`
- `ADMIN_REGISTER_KEY`
- `WEBHOOK_DELIVERY_WORKER_INTERVAL_MS`
- `WEBHOOK_DELIVERY_TIMEOUT_MS`
- `WEBHOOK_DELIVERY_CLAIM_STALE_MS`
- `WEBHOOK_DELIVERY_WORKER_BATCH_SIZE`

说明：

1. 管理员账号不再自动初始化，需要通过注册接口创建。
2. 注册接口不接入前端页面，仅用于后端手动调用。

## 2.4 注册接口（仅手动调用）

- `POST /api/admin/auth/register`
- header:
  - `x-admin-register-key: <ADMIN_REGISTER_KEY>`
- body:

```json
{
  "username": "admin",
  "password": "ChangeMe123!",
  "displayName": "系统管理员"
}
```

建议：

1. 完成首次注册后立即更换 `ADMIN_REGISTER_KEY`。
2. 生产环境通过内网脚本或 Postman 调用，不要暴露到公网文档。

## 3. 管理端菜单与能力

1. 平台概览：商户、项目、订单、支付、提现、扫块状态总览。
2. 商户管理：商户列表、调整 `projectLimit`、启用/禁用商户。
2.1 商户详情弹窗：查看商户核心统计（项目/订单/支付/提现）、修改商户等级（`normal/vip`）、重置创建频控计数。
2.2 商户管理内支持链上设置商户支付/提现费率（TronLink + owner）。
3. 项目管理：全量项目查询、启用/禁用，支持按 `merchantId` 过滤。
4. 收款码管理：全量固定收款码查询、启用/禁用，支持按 `merchantId / projectId / status / keyword` 过滤。
5. 订单管理：全量订单检索，支持按 `merchantId / merchantOrderNo / status` 过滤。
6. 支付记录：全量支付事件检索，支持按 `merchantId / projectId / txHash / token / payer / merchantOrderNo / status / dateRange` 过滤。
7. 提现记录：查看商户提现记录（含接口记录与扫块补偿结果），支持按 `merchantId / projectId / token / source / txid / toAddress / status / dateRange` 过滤。
8. 回调投递：查看 Webhook 投递历史，支持按 `projectId / eventType / status` 过滤，失败记录可重试。
9. 扫块审计：查看 `scanner_batches` 的生命周期与批次记录，支持按 `contractAddress / recordType / status` 过滤。
9.1 监听器状态卡：展示运行状态、最近调度间隔、下一次计划执行时间、最近 Tick 耗时、连续失败次数、最新错误、最新扫描区块等。
10. 代币管理：维护可用代币配置（启用/停用、排序、图标、精度、地址等）。
11. 操作审计：查看管理员关键操作日志（谁在什么时候做了什么）。
12. 合约管理（TronLink）：owner 才可执行暂停/恢复、设置全局费率、owner 手续费提现。
13. 管理员提现记录：记录并展示 owner 在管理端发起的 TRX/TRC20 手续费提现历史（状态、金额、币种、交易哈希、时间）。
14. 平台联系方式配置：维护平台邮箱与 Telegram，用于 Web/商户端右下角浮动支持入口展示。

## 3.1 合约管理页面使用前提

1. 必须在 TronLink 注入环境中打开管理端（浏览器已安装并解锁 TronLink）。
2. 当前连接钱包地址必须与合约 `owner` 地址一致。
3. 钱包连接与 owner 状态通过页面右上角全局钱包入口统一管理（全页面共享）。
4. 若当前钱包不是 owner，链上写操作会被拒绝并提示权限不足。

## 3.2 商户列表“操作”定义

1. `详情`：打开商户详情弹窗，查看统计并做运营动作。
2. `项目上限`：设置商户可创建项目数量上限。
3. `商户费率`：链上读取/设置商户支付费率、提现费率（owner 权限）。
4. `禁用商户/启用商户`：切换商户状态。

## 3.3 合约管理页面（提现）当前交互

1. 提现区采用与商户端一致的“可提现余额表 + 发起提现”交互，不再区分下方两个独立 TRX/Token 表单。
2. 支持 `MAX` 一键填充提现数量，并按代币精度展示人类可读数量（不是最小单位原始值）。
3. 到账地址默认使用当前连接钱包地址，可手动覆盖。
4. 提现提交后写入管理员提现记录，用于后续稽核与失败排查。
5. 原生币 `TRX` 不展示代币地址；仅 TRC20 行展示代币合约地址。
6. 地址默认显示 `Base58`，支持复制与 `Base58 / Hex` 翻转查看。

## 3.4 展示口径（2026-03-21 更新）

1. 地址类字段默认显示 `Base58`，旁边提供复制按钮和翻转按钮。
2. `txHash / paymentId / orderId / projectId / deliveryId / withdrawalId` 等长文本统一支持缩略显示与复制。
3. 管理端详情弹窗默认展示结构化字段；原始 JSON 仅作为辅助展开项，不作为默认阅读视图。
4. 监听器状态页当前会额外显示 `nextRunAt / lastTickDurationMs / consecutiveFailures`，用于判断 scanner 是否处于退避重试中。
5. 管理端概览与商户详情统计当前使用短缓存（默认 10 秒），用于降低高频打开页面时的 Mongo 计数压力。

## 4. 运行方式

1. 启动后端：

```bash
node services/api/src/server.js
```

2. 启动管理端：

```bash
corepack pnpm -C apps/admin dev
```

3. 默认开发地址：

- Admin: `http://localhost:5777`
- API: `http://localhost:3000`
