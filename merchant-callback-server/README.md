# Mock Merchant Callback Server

Stands in for a real merchant backend so you can watch the bank's webhook
delivery and retry behaviour end to end.

```bash
cd merchant-callback-server
cp .env.example .env      # then paste the merchant webhook secret
npm install
npm run dev               # http://localhost:4100
```

## Endpoints

| Method | Path                   | Purpose                                        |
| ------ | ---------------------- | ---------------------------------------------- |
| POST   | `/api/webhook/payment` | Receives bank webhooks, verifies the signature |
| GET    | `/api/webhooks`        | Everything received this session               |
| POST   | `/api/webhooks/reset`  | Clears the log and the flaky-attempt counters  |

## Where the secret comes from

The bank signs each callback with that merchant's `webhook_secret`. Open
**Merchant -> Settings** in the frontend, copy the webhook secret and put it in
`MERCHANT_WEBHOOK_SECRET`. A mismatch makes this server answer `401`, which the
bank records as a failed delivery and retries - itself a useful test.

## Simulating failure modes

Set `WEBHOOK_MODE` in `.env` and restart:

| Mode      | Behaviour                                              | What it exercises           |
| --------- | ------------------------------------------------------ | --------------------------- |
| `ok`      | Always `200`                                           | Happy path                  |
| `fail`    | Always `500`                                           | Retries then permanent fail |
| `timeout` | Never responds                                         | Bank-side request timeout   |
| `flaky`   | `500` for the first `FLAKY_FAILURES` attempts, then OK | Retry that eventually wins  |

Every attempt appears in **Merchant -> Webhooks** in the frontend with its HTTP
status, response body and retry number.

## Verifying the signature yourself

```
X-Bank-Signature: HMAC_SHA256(secret, `${timestamp}.${rawBody}`)   // hex
X-Bank-Timestamp: unix seconds
X-Bank-Event:     payment.success | payment.test | ...
```

Sign the **raw request bytes**, not a re-serialised JSON object - key order and
whitespace would differ and the signature would not match.
