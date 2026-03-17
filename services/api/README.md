# Flash Payment API

Backend scaffold with TronWeb integration for contract interaction and event listening.

## Run

1. Install dependencies

```bash
npm install
```

2. Configure env

```bash
cp services/api/.env.example services/api/.env
```

3. Start API

```bash
npm run dev:api
```

4. Optional demo flow (in another terminal)

```bash
npm run demo:api
```

## Tron envs

- `TRON_FULL_HOST` Tron node endpoint (default `https://nile.trongrid.io`)
- `TRON_API_KEY` TronGrid API key (optional but recommended)
- `TRON_PRIVATE_KEY` required for sending on-chain transactions
- `TRON_SHARED_CONTRACT_ADDRESS` shared payment contract address
- `TRON_FACTORY_CONTRACT_ADDRESS` factory contract address
- `TRON_LISTENER_ENABLED` whether auto-start listener on boot
- `TRON_LISTENER_INTERVAL_MS` listener polling interval
- `TRON_LISTENER_CONFIRMATIONS` required confirmations count (stored metadata)
- `TRON_LISTENER_FROM_TIMESTAMP` initial min event timestamp (ms)

## Merchant context headers

Merchant-scoped APIs read headers:

- `x-merchant-wallet` (default: `TWeek1DemoWallet`)
- `x-merchant-chain` (default: `tron`)
- `x-merchant-tier` (default: `normal`, set `vip` for dedicated project deploy)

## Tron APIs

### Listener

- `GET /api/tron/config`
- `POST /api/tron/listener/start`
- `POST /api/tron/listener/stop`
- `GET /api/tron/listener/status`

Example:

```bash
curl -X POST http://127.0.0.1:3000/api/tron/listener/start \
  -H 'Content-Type: application/json' \
  -d '{"contractAddress":"T..."}'
```

### Contract interaction

- `POST /api/tron/contracts/shared/pay`
- `GET /api/tron/contracts/shared/serial-used?contractAddress=T...&serialNo=ORDER-001`
- `POST /api/tron/contracts/factory/create-project`
- `GET /api/tron/contracts/factory/project?factoryAddress=T...&projectId=proj_001`
- `GET /api/tron/tx/:txHash`

`shared/pay` payload:

```json
{
  "contractAddress": "T...",
  "token": "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb",
  "amount": "10000",
  "serialNo": "ORDER-001",
  "deadline": 1735689600,
  "signature": "0x...",
  "callValue": "10000",
  "feeLimit": 100000000
}
```

`factory/create-project` payload:

```json
{
  "factoryAddress": "T...",
  "projectId": "proj_001",
  "name": "Demo Project",
  "admin": "T...",
  "signer": "T...",
  "feeLimit": 200000000
}
```

## Event handling behavior

Listener polls `PayTheFlyTransaction` events from shared contract.

When `projectId + serialNo` matches a pending order:

1. order marked as `confirmed`
2. payment record inserted (idempotent by `txHash + eventIndex`)
3. webhook delivery created and marked success (mocked HTTP delivery)

## Notes

- Persistence is currently in-memory.
- ABI is loaded from repository root: `PayTheFlyPro.abi.json` and `PayTheFlyProFactory.abi.json`.
- Real webhook HTTP delivery, persistent DB, and production-grade retry queue remain follow-up work.
