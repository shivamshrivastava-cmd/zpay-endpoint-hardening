const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("../src/app");

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0);
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(() => server.close());

async function postPayment(body, headers = {}) {
  return fetch(`${baseUrl}/v1/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer operator-token",
      ...headers
    },
    body: JSON.stringify(body)
  });
}

test("rejects missing/invalid authentication", async () => {
  const response = await fetch(`${baseUrl}/v1/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount: 100, transaction_ref: "auth-1" })
  });
  assert.equal(response.status, 401);
});

test("rejects viewer role", async () => {
  const response = await fetch(`${baseUrl}/v1/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer viewer-token"
    },
    body: JSON.stringify({ amount: 100, transaction_ref: "viewer-1" })
  });
  assert.equal(response.status, 403);
});

test("supports amount_inr and prioritises amount", async () => {
  const legacy = await postPayment(
    { amount_inr: 120, transaction_ref: "legacy-1" },
    { "Idempotency-Key": "legacy-key" }
  );
  assert.equal(legacy.status, 201);
  assert.equal((await legacy.json()).amount, 120);

  const preferred = await postPayment({
    amount: 130, amount_inr: 999, transaction_ref: "preferred-1"
  });
  assert.equal(preferred.status, 201);
  assert.equal((await preferred.json()).amount, 130);
});

test("replays same idempotency key and amount without creating another payment", async () => {
  const headers = { "Idempotency-Key": "retry-key" };
  const first = await postPayment({ amount: 500, transaction_ref: "retry-1" }, headers);
  const firstBody = await first.json();
  const retry = await postPayment({ amount: 500, transaction_ref: "retry-1" }, headers);
  const retryBody = await retry.json();

  assert.equal(first.status, 201);
  assert.equal(retry.status, 201);
  assert.equal(retryBody.id, firstBody.id);
});

test("rejects same idempotency key with a different amount", async () => {
  const headers = { "Idempotency-Key": "different-amount-key" };
  await postPayment({ amount: 600, transaction_ref: "idem-diff-1" }, headers);
  const response = await postPayment(
    { amount: 601, transaction_ref: "idem-diff-2" },
    headers
  );
  assert.equal(response.status, 400);
});

test("returns 409 for duplicate transaction_ref", async () => {
  await postPayment({ amount: 200, transaction_ref: "duplicate-1" });
  const response = await postPayment({ amount: 200, transaction_ref: "duplicate-1" });
  assert.equal(response.status, 409);
});

test("returns 422 above the business limit", async () => {
  const response = await postPayment({ amount: 100001, transaction_ref: "limit-1" });
  assert.equal(response.status, 422);
});

test("returns 400 when amount is missing", async () => {
  const response = await postPayment({ transaction_ref: "missing-amount-1" });
  assert.equal(response.status, 400);
});

test("returns 429 after 50 requests for one user in a minute", async () => {
  // Use a fresh authenticated user token in this test to avoid shared test counters.
  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer admin-token"
  };
  let last;
  for (let i = 0; i < 51; i++) {
    last = await fetch(`${baseUrl}/v1/payments`, {
      method: "POST",
      headers,
      body: JSON.stringify({ amount: 1, transaction_ref: `rate-${i}` })
    });
  }
  assert.equal(last.status, 429);
  assert.ok(last.headers.get("Retry-After"));
});
