const express = require("express");
const { authenticate, requirePaymentRole } = require("./middleware/auth");
const { rateLimiter } = require("./middleware/rateLimiter");
const paymentsRouter = require("./routes/payments");

const app = express();
app.use(express.json());

// The order matters: authenticate first, then per-user rate limiting,
// then authorization and the endpoint.
app.use("/v1/payments", authenticate, rateLimiter(50, 60), requirePaymentRole, paymentsRouter);

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && "body" in err) {
    return res.status(400).json({
      error: {
        code: "invalid_json",
        param: "body",
        message: "Request body must contain valid JSON."
      }
    });
  }
  console.error(err);
  return res.status(500).json({
    error: {
      code: "internal_error",
      param: null,
      message: "An unexpected server error occurred."
    }
  });
});

module.exports = app;
