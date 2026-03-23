# Backend Full Test Report

- Generated At: 2026-03-22T17:14:15.655Z
- Duration: 28908ms
- API Base: http://127.0.0.1:3000
- Scope: tron/nile
- Summary: passed=18, failed=0, skipped=0, total=18

## Check Results

- [PASS] system.config (496ms)
- [PASS] system.chains (148ms)
- [PASS] system.tokens (281ms)
- [PASS] auth.challenge-login (1424ms)
- [PASS] merchant.project.create (897ms)
- [PASS] merchant.project.list (335ms)
- [PASS] merchant.project.patch (654ms)
- [PASS] merchant.project.credentials (1322ms)
- [PASS] merchant.order.create (1377ms)
- [PASS] merchant.order.query (715ms)
- [PASS] merchant.payment-link.create (903ms)
- [PASS] merchant.payment-link.query (1285ms)
- [PASS] merchant.payments (273ms)
- [PASS] merchant.webhook (2154ms)
- [PASS] merchant.settlement (3639ms)
- [PASS] public.payment-history (1692ms)
- [PASS] tron.scanner-endpoints (355ms)
- [PASS] admin.auth-and-endpoints (1886ms)

Raw JSON: test/backend/reports/latest.json

## 修复记录（本次执行中发现并修复）

1. 症状：`GET /api/settlements/balances` 返回 500，错误为 `owner_address isn't set`。
2. 根因：Tron 只读合约调用时未设置默认 `owner_address`，导致部分节点拒绝请求。
3. 修复：在 `services/api/src/integrations/tron/tronClient.js` 中为只读客户端设置默认地址（`T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb`）。
4. 验证：修复后重新执行 `npm run test:backend`，全量 18 项通过。
