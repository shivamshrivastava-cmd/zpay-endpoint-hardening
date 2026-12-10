// In-memory stores stand in for a database and a cache.
// Data is lost when the process restarts; this is intentional for the assignment.
const paymentsByTransactionRef = new Map();
const idempotencyStore = new Map();
const rateLimitStore = new Map();

let nextPaymentId = 1;

function createPayment({ userId, amount, transaction_ref }) {
  const payment = {
    id: `pay_${nextPaymentId++}`,
    user_id: userId,
    amount,
    transaction_ref,
    status: "succeeded"
  };
  paymentsByTransactionRef.set(transaction_ref, payment);
  return payment;
}

module.exports = {
  paymentsByTransactionRef,
  idempotencyStore,
  rateLimitStore,
  createPayment
};
