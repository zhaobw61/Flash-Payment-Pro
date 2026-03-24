# Ubuntu 24.04 快速部署（2026-03 版本）

## 1. 机器准备

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs nginx git ufw
sudo npm i -g corepack pm2
corepack enable
```

## 2. 拉代码

```bash
sudo mkdir -p /opt/flash-payment
cd /opt/flash-payment
git clone <repo-url> Flash-Payment
cd Flash-Payment
```

## 3. 准备环境变量

```bash
cp services/api/.env.example services/api/.env
```

至少配置：

1. `MONGODB_URI`
2. `ADMIN_JWT_SECRET`
3. `ADMIN_REGISTER_KEY`
4. `PUBLIC_WEB_BASE_URL`（示例：`http://43.160.196.242:8080`）

## 4. 执行部署脚本（推荐）

```bash
bash scripts/ops/deploy-server.sh
```

脚本会自动执行：

1. 拉取 `main`
2. 分项目安装依赖（规避 `workspace:*` / `catalog:` 坑）
3. 构建 `web/admin/merchant`
4. 重启 `pm2` 进程
5. 重载 `nginx`
6. 健康检查

## 5. 手动部署命令（脚本等价）

```bash
cd /opt/flash-payment/Flash-Payment
git fetch --all --prune && git checkout main && git pull --ff-only

cd services/api && npm install --workspaces=false --no-audit --no-fund
cd ../..
cd apps/web && npm install --workspaces=false --no-audit --no-fund && npm run build
cd ../..
corepack pnpm -C apps/admin install --frozen-lockfile && corepack pnpm -C apps/admin run build
corepack pnpm -C apps/merchant install --frozen-lockfile && corepack pnpm -C apps/merchant run build

pm2 restart flash-api flash-scanner --update-env || pm2 start ecosystem.config.cjs --env production
pm2 save
nginx -t && sudo systemctl reload nginx
```

## 6. 常见报错

1. `Unsupported URL Type "workspace:"`
   原因：把 `npm` 用在了 `pnpm` 子项目工作区。按上面固定顺序安装即可。
2. `No catalog entry ... was found for catalog 'default'`
   原因：在仓库根目录直接执行了 `pnpm install`。请改为 `corepack pnpm -C apps/admin|apps/merchant ...`。
