# Flash Payment

智能合约支付平台项目代码与文档仓库。

## 快速开始

1. 安装依赖

```bash
npm install
```

2. 启动后端 API（开发模式）

```bash
npm run dev:api
```

3. 执行端到端演示流程（需先启动 API）

```bash
npm run demo:api
```

## 常用运维命令

```bash
# 部署 SharedPayment 合约（读取 services/api/.env）
npm run deploy:shared-contract

# 合约重部署后执行迁移清理（新地址自动读取 services/api/.env）
npm run migrate:shared-contract -- --dry-run
npm run migrate:shared-contract

# 只迁移指定旧地址（可逗号分隔多个）
npm run migrate:shared-contract -- --from <旧地址1,旧地址2> --dry-run
npm run migrate:shared-contract -- --from <旧地址1,旧地址2>
```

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
- 历史全量排期：`docs/archive/roadmap.md`、`docs/archive/dev-schedule.md`（保留参考）

## 文档导航

- `docs/common/product-overview.md`：产品概览与商业模式
- `docs/common/system-architecture.md`：系统架构与目录规划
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
