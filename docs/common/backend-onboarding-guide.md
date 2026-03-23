# 后端新人快速上手指南（含 JSDoc 与联调）

## 1. 你需要先建立的认知

1. 这是一个“配置中心驱动”的多链支付服务，不再依赖 per-network env。
2. 核心主链路：`项目 -> 订单/固定收款 -> 链上支付 -> 扫块确认 -> Webhook -> 提现`。
3. 你修改代码时必须同时考虑：API 服务、Scanner 服务、配置中心三者一致性。

## 2. 5 分钟本地启动

```bash
npm install
npm run dev:api
npm run dev:scanner
```

建议再执行：

```bash
npm run status
npm run doctor
npm run check:api
```

## 3. 目录理解（`services/api/src`）

1. `routes/`：接口注册与路由中间件。
2. `controllers/`：参数提取、错误码映射、返回结构。
3. `services/`：业务逻辑核心（状态流转、配置读取、扫描编排）。
4. `models/`：Mongo 数据模型与索引。
5. `adapters/`：链适配器抽象（Tron/EVM 地址、签名、序列化等）。
6. `integrations/`：链 RPC 客户端与外部系统接入。
7. `lib/`：签名、金额转换、session 等公共能力。

## 4. JSDoc 编写规范（必须）

后端导出函数必须包含 JSDoc，至少包含：

1. 功能说明（函数做什么）。
2. `@param`（结构化参数要写到字段级）。
3. `@returns`（返回结构与可能空值）。
4. `@throws`（有明确业务异常时建议补充）。

示例：

```js
/**
 * 创建支付订单。
 * @param {object} payload 下单参数。
 * @param {string} payload.projectId 项目ID。
 * @param {string} payload.merchantOrderNo 商户单号。
 * @returns {Promise<object>} 创建后的订单对象。
 */
export async function createOrder(payload) {}
```

## 5. 新人建议阅读顺序

1. `services/api/src/server.js`
2. `services/api/src/config/database.js`
3. `services/api/src/services/ChainConfigService.js`
4. `services/api/src/services/OrderService.js`
5. `services/api/src/services/PaymentRecordService.js`
6. `services/api/src/services/SettlementService.js`
7. `services/api/src/services/ScannerRegistryService.js`
8. `services/api/src/services/TronListenerService.js`
9. `services/api/src/services/EvmListenerService.js`

## 6. 最小联调路径（商户）

1. `POST /api/projects`
2. `POST /api/orders`
3. `GET /api/orders/:orderId/status`
4. `GET /api/payments`
5. `GET /api/settlements/balances`

## 7. 新人提交前检查清单

1. 代码语法：`npm run check:api`
2. 全端检查：`npm run check:all`
3. 后端回归：`npm run test:backend`
4. 核对测试报告：`test/backend/TEST_REPORT.md`
5. 文档同步更新（接口变更必须更新 `docs/step2-3/api-spec.md`）

## 8. 常见坑位

1. 金额与精度：必须用 token 配置中的 decimals 处理。
2. 地址展示与存储：注意 base58/hex 的转换边界，落库字段要统一。
3. 扫块任务：不要把链路状态写死在内存，要依赖任务配置与批次记录。
4. 多进程：避免用进程内状态作为唯一事实来源。
