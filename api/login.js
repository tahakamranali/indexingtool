const { timingSafeEqual } = require("node:crypto");

function isAuthorized(supplied, expected) {
  if (typeof supplied !== "string" || !expected) {
    return false;
  }
  const suppliedBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(expected);
  return (
    suppliedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(suppliedBuffer, expectedBuffer)
  );
}

function sendJson(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

module.exports = function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return sendJson(res, 405, { error: "Use POST to sign in." });
  }

  const appUsername = process.env.APP_USERNAME;
  const appPassword = process.env.APP_PASSWORD;
  if (!appUsername || !appPassword) {
    return sendJson(res, 503, { error: "Dashboard login is not configured." });
  }

  const username = req.headers["x-app-username"];
  const password = req.headers["x-app-password"];
  if (!isAuthorized(username, appUsername) || !isAuthorized(password, appPassword)) {
    return sendJson(res, 401, { error: "Incorrect username or password." });
  }

  return sendJson(res, 200, { authenticated: true });
};
