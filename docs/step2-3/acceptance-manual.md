# Shared V1 流程验收手册（实操版）

适用范围：
- `Tron Nile`
- `shared` 公共合约
- `TRX`
- `services/api`

本手册目标：你直接复制 `fetch` 脚本就能完成一轮验收（Node 18+）。

当前验收分两条链路：

1. 按单支付（order）：商户先建订单再支付。
2. 固定收款（fixed）：商户创建固定二维码，买家每次进入自动建新订单。

## 1. 验收通过标准

一轮流程全部通过，必须同时满足：
1. 创建订单成功并返回 `payParams + signature`
2. 调用 `/api/tron/contracts/shared/pay` 返回 `txid`
3. `/api/tron/tx/{txid}` 回执 `receipt.result = SUCCESS`
4. 查询到 `PaymentReceived` 事件（含 `projectId/serialNo/amount/fee`）
5. `/api/orders/{orderId}/status` 里订单为 `confirmed`
6. `webhook deliveries` 里有记录（成功或失败都算“真实投递发生过”）
7. 支付后资金留在合约托管余额中，商户可手动提款

## 2. 准备（只做一次）

在项目根目录执行：

```bash
node contracts/tron/scripts/verifyDeploymentConfig.js
```

期望输出：
- `Deployment config is valid.`

确认 `services/api/.env` 至少有这些值：
- `MONGODB_URI`
- `ADMIN_JWT_SECRET`
- `ADMIN_REGISTER_KEY`

并确认配置中心（Mongo）已有：
- `chain_networks` 中目标网络的 `rpcUrl/writePrivateKey/signerPrivateKey`
- `chain_contracts` 中目标网络的 `shared_payment` 合约地址
- `scanner_tasks` 中对应扫块任务（若需要自动确认）

## 3. 开始验收（逐条复制）

### 3.1 终端 A：启动 API

```bash
node services/api/src/server.js
```

期望输出包含：
- `[INFO] [bootstrap] api server started`
- 若开启了内置监听：`[INFO] [bootstrap] tron listener auto started`

可选（推荐）：
1. API 与扫块分离运行，减少耦合。
2. 终端 A：`node services/api/src/server.js`
3. 终端 B：`node services/api/src/scanner.js`

### 3.2 终端 B：用 fetch 执行整套验收

把 `<your-webhook-url>` 换成你的回调地址后执行：

```js
const base = "http://localhost:3000";
const merchantHeaders = {
  "x-merchant-wallet": "TWeek1DemoWallet",
  "x-merchant-chain": "tron",
};

async function api(method, path, { body, headers } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  console.log(`\n[${method}] ${path}\n`, JSON.stringify(json, null, 2));
  if (!res.ok || json.code !== 0) throw new Error(json.message || `HTTP ${res.status}`);
  return json;
}

const projectResp = await api("POST", "/api/projects", {
  headers: merchantHeaders,
  body: { name: "Step1验收项目", mode: "shared", chain: "tron", network: "nile" },
});
const projectId = projectResp.data.projectId;

await api("POST", `/api/projects/${projectId}/webhook`, {
  headers: merchantHeaders,
  body: { url: "<your-webhook-url>", secret: "step1_secret", enabled: true },
});

const merchantOrderNo = `MO-${Date.now()}`;
const orderResp = await api("POST", "/api/orders", {
  headers: merchantHeaders,
  body: {
    projectId,
    merchantOrderNo,
    amount: "0.01",
    token: "TRX",
    redirect: "https://merchant.example.com/pay/success"
  },
});

const orderId = orderResp.data.orderId;
const pay = orderResp.data.payParams;
const signature = new URLSearchParams(orderResp.data.paymentUrl.split("?")[1]).get("signature");

const payResp = await api("POST", "/api/tron/contracts/shared/pay", {
  body: {
    contractAddress: pay.contractAddress,
    projectId: pay.projectId,
    recipient: pay.recipient,
    token: pay.token,
    amount: Number(pay.amount),
    serialNo: pay.serialNo,
    deadline: Number(pay.deadline),
    signature,
    callValue: Number(pay.amount),
  },
});
const txid = payResp.data.txid;

const txResp = await api("GET", `/api/tron/tx/${txid}`);
if (txResp.data?.info?.receipt?.result !== "SUCCESS") {
  throw new Error("交易回执不是 SUCCESS");
}

await new Promise((r) => setTimeout(r, 8000));
const statusResp = await api("GET", `/api/orders/${orderId}/status`, { headers: merchantHeaders });
const deliveriesResp = await api("GET", `/api/projects/${projectId}/webhook/deliveries`, { headers: merchantHeaders });

console.log("\n--- 验收关键结果 ---");
console.log("orderId =", orderId);
console.log("txid =", txid);
console.log("order.status =", statusResp.data.status);
console.log("latestPayment.txHash =", statusResp.data.latestPayment?.txHash || null);
console.log("webhook deliveries =", deliveriesResp.data.items?.length || 0);
```

运行方式（Node 18+）：

```bash
node --input-type=module
```

把上面脚本粘贴进去执行。

## 4. 快速判定（验收结论）

满足以下全部即“本轮通过”：
1. `txid` 已生成
2. 链上回执 `SUCCESS`
3. 订单状态 `confirmed`
4. 支付记录存在且 `txHash` 正确
5. webhook delivery 列表里有对应 `orderId`

## 5. 常见问题

`Invalid contract address provided`：
- 配置中心 `chain_contracts` 中 `shared_payment` 地址为空或格式不对。

有 `txid` 但订单不变 `confirmed`：
- 等待一个监听周期再查；
- 确认配置中心中 `scanner_tasks` 对应任务已启用；
- 确认订单 `projectId + merchantOrderNo` 与链上 `projectId + serialNo` 对应。

webhook 没记录：
- 先确认已执行 webhook 配置接口；
- 回调 URL 必须可被 API 进程访问。

## 6. 固定收款（fixed）验收补充

下面脚本用于验证“固定收款码可重复收款（连续两笔）”。

```js
const base = "http://localhost:3000";
const merchantHeaders = {
  "x-merchant-wallet": "TWeek1DemoWallet",
  "x-merchant-chain": "tron",
};

async function api(method, path, { body, headers } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  console.log(`\n[${method}] ${path}\n`, JSON.stringify(json, null, 2));
  if (!res.ok || json.code !== 0) throw new Error(json.message || `HTTP ${res.status}`);
  return json;
}

const projectResp = await api("POST", "/api/projects", {
  headers: merchantHeaders,
  body: { name: "Fixed验收项目", mode: "shared", chain: "tron", network: "nile" },
});
const projectId = projectResp.data.projectId;

const fixedResp = await api("POST", "/api/payment-links", {
  headers: merchantHeaders,
  body: {
    projectId,
    name: "苹果 10 元/斤",
    amount: "10",
    token: "TRX",
    redirect: "https://merchant.example.com/pay/success"
  },
});

const paymentLinkId = fixedResp.data.paymentLinkId;
const first = await api("POST", `/api/public/payment-links/${paymentLinkId}/orders`);
const second = await api("POST", `/api/public/payment-links/${paymentLinkId}/orders`);

console.log("\n--- 固定收款关键结果 ---");
console.log("paymentLinkId =", paymentLinkId);
console.log("first.orderId =", first.data.orderId);
console.log("first.serialNo =", first.data.payParams?.serialNo);
console.log("second.orderId =", second.data.orderId);
console.log("second.serialNo =", second.data.payParams?.serialNo);
console.log("serial相同? =", first.data.payParams?.serialNo === second.data.payParams?.serialNo);
```

通过标准：

1. `paymentLinkId` 创建成功。
2. 连续两次调用公开下单接口都返回成功。
3. 两笔 `orderId` 不同。
4. 两笔 `serialNo` 不同（说明固定码可持续复用，不会重放冲突）。

## 7. 固定收款码编辑验收（新增）

目标：验证固定收款码支持在线编辑（名称/金额/币种/回调地址）。

```js
const updateResp = await api("PATCH", `/api/payment-links/${paymentLinkId}`, {
  headers: merchantHeaders,
  body: {
    name: "苹果 12 元/斤",
    amount: "12",
    token: "TRX",
    redirect: "https://merchant.example.com/pay/success-v2"
  }
});
console.log(updateResp);
```

通过标准：

1. 返回 `code=0`。
2. 返回数据中 `name/amount/redirect` 为更新后值。
3. 重新调用 `GET /api/payment-links` 可查到最新值。

## 8. 支付页防重复提交验收（新增）

目标：验证买家页在交易提交后不再显示“立即支付”按钮。

操作：

1. 打开任意 `paymentUrl`。
2. 点击“立即支付”并在钱包确认，页面拿到 `txid` 后观察 UI。

通过标准：

1. 页面出现“交易已提交，等待链上确认”提示。
2. “立即支付”按钮在确认完成前保持隐藏。
3. 订单确认后进入“支付完成 + 5 秒跳转”状态。
