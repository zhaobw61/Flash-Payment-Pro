# Ubuntu 24.04 快速部署（避免 workspace / catalog 安装问题）

## 1. 环境准备

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm i -g corepack pm2
corepack enable
```

## 2. 拉代码

```bash
cd /opt/flash-payment
git clone <repo-url> Flash-Payment
cd Flash-Payment
```

## 3. 安装依赖（固定顺序）

```bash
npm run install:all
```

等价命令：

```bash
npm ci
corepack pnpm -C apps/admin install --frozen-lockfile
corepack pnpm -C apps/merchant install --frozen-lockfile
```

## 4. 构建

```bash
npm run build:web
npm run build:admin
npm run build:merchant
```

## 5. 启动（PM2）

```bash
pm2 start ecosystem.config.cjs
pm2 save
```

## 6. 常见报错处理

- `Unsupported URL Type "workspace:"`：
  说明你在错误层级使用了 `npm ci` 安装带 `workspace:*` 的 pnpm 子项目，按第 3 步安装。
- `No catalog entry ... was found for catalog 'default'`：
  说明你在根目录直接跑了 `pnpm install`，请改用第 3 步命令。

