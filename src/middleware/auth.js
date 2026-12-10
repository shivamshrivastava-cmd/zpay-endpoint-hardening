// Mock token validation for local testing.
// Use: operator-token or admin-token to create payments; viewer-token is read-only.
const TOKENS = {
  "viewer-token": { id: "user_viewer", role: "viewer" },
  "operator-token": { id: "user_operator", role: "operator" },
  "admin-token": { id: "user_admin", role: "admin" }
};

function authenticate(req, res, next) {
  const authorization = req.get("Authorization");
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : null;

  const user = token ? TOKENS[token] : null;
  if (!user) {
    return res.status(401).json({
      error: {
        code: "auth_failed",
        param: "authorization",
        message: "A valid bearer token is required."
      }
    });
  }

  req.user = user;
  next();
}

function requirePaymentRole(req, res, next) {
  if (!["operator", "admin"].includes(req.user.role)) {
    return res.status(403).json({
      error: {
        code: "permission_denied",
        param: "role",
        message: "Your role is not allowed to create payments."
      }
    });
  }
  next();
}

module.exports = { authenticate, requirePaymentRole };
