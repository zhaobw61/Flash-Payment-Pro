# Vercel + GitHub 自动部署（apps/*）

本文档用于把 monorepo 下 `apps/web`、`apps/admin`、`apps/merchant` 分别配置为 Vercel 自动部署项目。

## 1. 代码侧已完成的配置

每个 app 已具备：

1. 可执行构建脚本（`npm run build`）
2. `vercel.json`（Vite 输出目录 + SPA rewrite）

对应文件：

- `apps/web/vercel.json`
- `apps/admin/vercel.json`
- `apps/merchant/vercel.json`

## 2. 在 Vercel 中创建 3 个项目（推荐）

分别创建以下项目，且都连接同一个 GitHub 仓库：

1. Web 项目
2. Admin 项目
3. Merchant 项目

每个项目的关键设置：

1. Root Directory：
- Web：`apps/web`
- Admin：`apps/admin`
- Merchant：`apps/merchant`

2. Build Command：
- 直接使用默认（会读取 `package.json` 的 `build`）

3. Output Directory：
- 默认即可（会读取 `vercel.json` 的 `dist`）

4. Install Command：
- 默认即可（`npm install`）

## 3. 自动化触发策略

连接 GitHub 后，Vercel 会默认在以下场景自动触发构建：

1. push 到生产分支（如 `main`）=> Production 部署
2. pull request => Preview 部署

建议开启：

1. Ignore Build Step（按项目路径判断）
2. 仅当对应目录变更时触发对应项目构建（减少无效构建）

示例（Web 项目）：

```bash
git diff --quiet HEAD^ HEAD -- apps/web
```

返回 0 可视为“无变更可跳过构建”。

## 4. 本地验证命令

```bash
npm run build -w @flash-payment/web
npm run build -w @flash-payment/admin
npm run build -w @flash-payment/merchant
```

## 5. 常见问题

1. 前端路由刷新 404：
- 检查 `apps/*/vercel.json` 是否包含 `rewrites -> /index.html`。

2. Root Directory 配错：
- 会导致 Vercel 找不到正确 `package.json` 或构建脚本。

3. monorepo 误用根目录构建：
- 本项目建议“一个 app 对应一个 Vercel Project + 独立 Root Directory”。
