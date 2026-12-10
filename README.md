# ZPay Endpoint Hardening

A minimal Express implementation of `POST /v1/payments` covering structured errors,
idempotency, per-user rate limiting, and backward-compatible field versioning.

## Requirements

- Node.js 18+
- npm

## Run locally

```bash
npm install
npm start
```

The API listens on `http://localhost:3000`.

## Mock authentication

Pass a bearer token in the `Authorization` header:

| Token | User role | Payment write access |
|---|---|---|
| `viewer-token` | viewer | No (403) |
| `operator-token` | operator | Yes |
| `admin-token` | admin | Yes |

These tokens are for assignment demonstration only, not production authentication.

## Create a payment

```bash
curl -i -X POST http://localhost:3000/v1/payments \
  -H "Authorization: Bearer operator-token" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-1001" \
  -d '{"amount":2500,"transaction_ref":"txn-1001"}'
```

A successful first request returns `201 Created`. Repeating the request with the same
idempotency key and amount returns the original response and does not create another
payment.

## Backward compatibility

Legacy v1 request:

```bash
curl -i -X POST http://localhost:3000/v1/payments \
  -H "Authorization: Bearer operator-token" \
  -H "Content-Type: application/json" \
  -d '{"amount_inr":2500,"transaction_ref":"txn-1002"}'
```

When both `amount` and `amount_inr` are provided, `amount` takes priority.
The route contains the required `// v2: remove amount_inr fallback` comment.

## Useful failure examples

- Missing amount: `400`
- Missing/invalid bearer token: `401`
- Viewer attempting a write: `403`
- Duplicate `transaction_ref`: `409`
- Amount greater than ₹1,00,000: `422`
- More than 50 requests per authenticated user in a 60-second window: `429`
  with a `Retry-After` header

All errors use a structured `{ "error": { "code", "param", "message" } }` response.
Some cases include additional useful fields such as `existing_id` or
`retry_after_seconds`.

## Run tests

```bash
npm test
```

The tests exercise authentication, authorization, field compatibility, idempotency,
duplicate transaction references, amount validation, and rate limiting.

## Implementation assumptions

1. Authentication is mocked with three fixed bearer tokens.
2. `operator` and `admin` can create payments; `viewer` cannot.
3. `amount` takes priority whenever it is present; otherwise `amount_inr` is used.
4. Amounts are positive numeric values and the maximum permitted amount is 100000.
5. Idempotency keys are global in this simplified mock. A production implementation
   should scope them to the authenticated user and endpoint.
6. The rate limiter uses a fixed 60-second window and counts authenticated requests
   before role authorization. It is in-memory and resets when the process restarts.
7. Payment records and idempotency results are stored in JavaScript `Map` objects.
   They are not durable and are not shared across multiple server instances.
8. In production, payment creation and idempotency persistence must be atomic, and
   idempotency records should have a defined expiry (the assignment reference suggests
   24 hours).

## Production considerations

This is intentionally a mock implementation. A production payment API should use a
shared atomic rate-limit store, durable database uniqueness constraints, secure
authentication/authorization, idempotency-key scoping and expiry, request validation,
and transactional payment/idempotency handling.
