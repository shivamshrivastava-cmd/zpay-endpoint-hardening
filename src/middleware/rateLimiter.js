const { rateLimitStore } = require("../store");

function rateLimiter(limit = 50, windowSeconds = 60) {
  return (req, res, next) => {
    // Authentication must run before this middleware so req.user.id is available.
    const key = req.user.id;
    const now = Date.now();
    let entry = rateLimitStore.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowSeconds * 1000 };
      rateLimitStore.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({
        error: {
          code: "rate_limit_exceeded",
          param: "requests",
          message: `Request limit exceeded. Retry after ${retryAfter} seconds.`,
          retry_after_seconds: retryAfter
        }
      });
    }

    next();
  };
}

module.exports = { rateLimiter };
