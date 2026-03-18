# services/api 目录说明

## 1. 先看哪里

建议新人按这个顺序阅读：

1. `server.js`：API 服务启动入口
2. `scanner.js`：扫块进程启动入口
3. `app.js`：Express 中间件与路由注册
4. `routes/`：接口路径定义
5. `controllers/`：参数校验和响应组装
6. `services/`：核心业务逻辑
7. `integrations/tron/`：TronWeb 与 ABI 交互
8. `models/`：MongoDB 数据模型
9. `utils/` / `lib/`：纯工具函数

## 2. 目录职责

- `config/`
  - 环境变量、数据库、Tron 配置

- `controllers/`
  - 只做接口层逻辑
  - 读取请求参数
  - 调用 service
  - 返回统一 JSON 响应

- `services/`
  - 业务核心
  - 订单、项目、Webhook、链监听都在这里

- `integrations/tron/`
  - 跟 TronWeb 直接打交道的地方
  - 包括 ABI 加载、Tron client 初始化

- `models/`
  - Mongoose schema 和 model

- `middlewares/`
  - 请求日志、商户注入、全局错误处理

- `utils/`
  - 通用工具，如日志、ID、响应格式

- `lib/`
  - 偏业务的小工具，如金额转换、签名参数整理、URL 拼接

## 3. 当前代码约定

- 当前只支持 `shared` 模式，不再支持工厂合约/独立合约。
- 控制器尽量保持薄，复杂逻辑放在 `services/`。
- 工具函数优先保持纯函数，减少隐藏状态。
- HTTP 返回统一使用：
  - 成功：`ok(res, data)`
  - 失败：`fail(res, code, message, data, statusCode)`

## 4. 当前主链路

1. 商户登录
2. 创建项目
3. 创建订单 / 支付链接
4. 前端拉起钱包支付
5. 扫块器监听 `PaymentReceived`
6. 写入支付记录并确认订单
7. 触发 Webhook
