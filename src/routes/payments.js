const express = require("express");
const {
  paymentsByTransactionRef,
  idempotencyStore,
  createPayment
} = require("../store");

const router = express.Router();

router.post("/", async (req, res) => {
  // v1 backward compatibility: accept amount_inr when amount is absent.
  // v2: remove amount_inr fallback
  const amount = req.body.amount !== undefined
    ? req.body.amount
    : req.body.amount_inr;

  if (amount === undefined || amount === null || amount === "") {
    return res.status(400).json({
      error: {
        code: "required",
        param: "amount",
        message: "The amount field is required."
      }
    });
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return res.status(400).json({
      error: {
        code: "invalid_amount",
        param: "amount",
        message: "Amount must be a positive number."
      }
    });
  }

  if (numericAmount > 100000) {
    return res.status(422).json({
      error: {
        code: "limit_exceeded",
        param: "amount",
        message: "Amount must not exceed ₹1,00,000."
      }
    });
  }

  const idempotencyKey = req.get("Idempotency-Key");
  if (idempotencyKey) {
    const cached = idempotencyStore.get(idempotencyKey);
    if (cached) {
      if (cached.amount !== numericAmount) {
        return res.status(400).json({
          error: {
            code: "idempotency_key_conflict",
            param: "Idempotency-Key",
            message: "Idempotency-Key sent before with different amount."
          }
        });
      }

      return res.status(201).json(cached.response);
    }
  }

  const { transaction_ref } = req.body;
  if (!transaction_ref || typeof transaction_ref !== "string") {
    return res.status(400).json({
      error: {
        code: "required",
        param: "transaction_ref",
        message: "The transaction_ref field is required."
      }
    });
  }

  const existingPayment = paymentsByTransactionRef.get(transaction_ref);
  if (existingPayment) {
    return res.status(409).json({
      error: {
        code: "duplicate",
        param: "transaction_ref",
        message: "This transaction_ref has already been processed.",
        existing_id: existingPayment.id
      }
    });
  }

  // Mock charge/database operation. A real implementation must make the
  // idempotency record and payment creation atomic (e.g. DB transaction).
  const payment = createPayment({
    userId: req.user.id,
    amount: numericAmount,
    transaction_ref
  });

  const response = {
    id: payment.id,
    amount: payment.amount,
    transaction_ref: payment.transaction_ref,
    status: payment.status
  };

  if (idempotencyKey) {
    idempotencyStore.set(idempotencyKey, {
      amount: numericAmount,
      response,
      createdAt: Date.now()
    });
  }

  return res.status(201).json(response);
});

module.exports = router;
