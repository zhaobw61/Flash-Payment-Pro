# Step5 端到端联调脚本

## 文件

- `test/step5/config.js`
- `test/step5/receiver.mjs`
- `test/step5/trigger.mjs`

## 使用顺序

1. 先修改 `test/step5/config.js`
2. 启动 API 和 scanner
3. 启动本地 webhook 接收端
4. 执行触发端脚本

## 启动命令

```bash
npm run dev:api
npm run dev:scanner
node test/step5/receiver.mjs
node test/step5/trigger.mjs
```

## 通过标准

触发端输出结果里满足以下条件即通过：

1. `txReceipt.result = SUCCESS`
2. `orderStatus = confirmed`
3. `webhookDeliveryId` 有值
4. 最终 `result = Step5 验收通过`
