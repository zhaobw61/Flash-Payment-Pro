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

## 仓库结构

- `docs/`：产品、架构、接口、排期文档
- `services/api/`：后端服务（Express）
- `apps/web`：官网与支付页前端骨架
- `apps/merchant`：商户平台骨架
- `apps/admin`：后台管理骨架
- `contracts/tron`：Tron 合约骨架、部署脚本、ABI 目录

## 当前实现阶段

- 当前执行版：`docs/12-shared-v1-execution.md`
- 执行策略：先跑通 `Tron Nile + TRX + shared` 最小闭环，再扩展到 dedicated / 多链 / 复杂运营能力
- 历史全量排期：`docs/10-roadmap.md`、`docs/11-dev-schedule.md`（保留参考）

## 文档导航

- `docs/01-product-overview.md`：产品概览与商业模式
- `docs/02-business-flow.md`：核心业务流程
- `docs/03-system-architecture.md`：系统架构与目录规划
- `docs/04-contract-design.md`：Tron / BSC 合约设计
- `docs/05-backend-design.md`：后端服务设计
- `docs/06-api-spec.md`：开放 API 规范
- `docs/07-webhook-spec.md`：Webhook 规范
- `docs/08-frontend-planning.md`：官网、商户端、后台规划
- `docs/09-admin-operations.md`：后台运营与运维管理
- `docs/10-roadmap.md`：项目排期与里程碑
- `docs/11-dev-schedule.md`：细化到接口、函数、页面操作项的开发周期表
- `docs/12-shared-v1-execution.md`：当前生效的 shared-v1 分步执行清单
