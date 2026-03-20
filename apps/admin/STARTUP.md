# 商户平台启动使用文档

适用目录：`/Users/caohui/Desktop/study/Flash-Payment/apps/merchant`

## 1. 前置条件

- Node.js：建议 `>= 22.18.0`（当前模板要求 `^20.19.0 || ^22.18.0 || ^24.0.0`）
- pnpm：使用 `corepack pnpm`（模板要求 `pnpm >= 10`）
- 浏览器：Chrome（需安装 TronLink 插件并解锁）
- 后端 API：`services/api` 可用（默认 `http://localhost:3000`）

## 2. 启动后端（在项目根目录）

```bash
cd /Users/caohui/Desktop/study/Flash-Payment
npm run dev:api
```

看到 `API listening on http://localhost:3000` 说明后端已启动。

## 3. 启动商户平台（模板模式）

```bash
cd /Users/caohui/Desktop/study/Flash-Payment/apps/merchant
corepack pnpm install
corepack pnpm dev
```

默认访问：`http://localhost:5666`

## 4. 登录流程（钱包授权）

1. 打开登录页
2. 点击“钱包授权登录”
3. TronLink 授权账户
4. TronLink 对 challenge 消息签名
5. 自动完成商户注册/登录并进入商户后台

说明：登录后会自动在请求头带上：

- `x-merchant-wallet`
- `x-merchant-chain=tron`

## 5. 构建发布

```bash
cd /Users/caohui/Desktop/study/Flash-Payment/apps/merchant
corepack pnpm build
```

构建产物目录：`apps/merchant/dist`

## 6. 常见问题

### Q1: 提示 pnpm 或 node 版本不满足

先用 `corepack pnpm`，并升级 Node 到 `22.18.0+`：

```bash
node -v
corepack pnpm -v
```

### Q2: 登录时报“未检测到 TronLink 钱包地址”

- 确认已安装 TronLink
- 确认插件已解锁
- 刷新页面后重试

### Q3: 登录成功但业务接口报商户头缺失

- 先退出再登录一次，确保本地会话写入成功
- 打开浏览器开发者工具确认请求头中有 `x-merchant-wallet`

### Q4: 页面能打开但无数据

- 确认 API 正在运行：`http://localhost:3000/api/system/ping`
- 确认 `apps/merchant/.env.development` 中 `VITE_GLOB_API_URL` 为：
  - `http://localhost:3000/api`
