# GitHub 自动部署（跨电脑无缝）

目标：你在任何电脑只要 `git push` 到 `main`，服务器自动完成部署。

---

## 1. 已落地内容

仓库已新增：

1. 工作流：`.github/workflows/deploy-server.yml`
2. 服务器部署脚本：`scripts/ops/deploy-server.sh`

工作流会通过 SSH 登录服务器，执行部署脚本。

---

## 2. 你只需做一次的配置

### 2.1 生成部署 SSH Key（在你自己的电脑执行）

```bash
ssh-keygen -t ed25519 -C "flash-payment-deploy" -f ~/.ssh/flash_payment_deploy
```

得到：

1. 私钥：`~/.ssh/flash_payment_deploy`
2. 公钥：`~/.ssh/flash_payment_deploy.pub`

### 2.2 把公钥加到服务器

把公钥内容追加到服务器目标用户的 `~/.ssh/authorized_keys`。

### 2.3 在 GitHub 仓库 Secrets/Variables 配置

进入 `Repo -> Settings -> Secrets and variables -> Actions`，新增：

Secrets：

1. `SERVER_HOST`：服务器 IP（如 `43.160.196.242`）
2. `SERVER_USER`：SSH 用户（如 `root`）
3. `SERVER_SSH_KEY`：`~/.ssh/flash_payment_deploy` 私钥全文
4. `SERVER_PORT`：`22`（可选，不填默认 22）

Variables：

1. `APP_DIR`：`/opt/flash-payment/Flash-Payment`（可选）
2. `PUBLIC_WEB_BASE_URL`：`http://43.160.196.242:8080`

---

## 3. 使用方式

1. 本地改代码并 push 到 `main`
2. GitHub Actions 自动触发 `Deploy Server`
3. 服务器自动拉代码、构建、重启、健康检查

也可以手动触发：`Actions -> Deploy Server -> Run workflow`。

---

## 4. 回滚方式

服务器上执行：

```bash
cd /opt/flash-payment/Flash-Payment
git log --oneline -n 5
git checkout <上一稳定提交>
bash scripts/ops/deploy-server.sh
```

---

## 5. 安全建议

1. 建议使用专用部署用户（非 root）。
2. 建议限制密钥权限（可选 `from=IP` / `command=`）。
3. 建议后续关闭 SSH 密码登录，仅保留密钥登录。

