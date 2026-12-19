import jwt from "jsonwebtoken";

const DEV_SECRET = "brainbug-dev-only-secret";

export function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set in production");
  }
  return DEV_SECRET;
}

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), name: user.name }, jwtSecret(), { expiresIn: "7d" });
}

/**
 * Require a valid Bearer token and put the user's id on req.userId. Every
 * data route reads the user from here, never from the query string, so one
 * user cannot read another's bugs by changing a parameter.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Sign in required" });
  }
  try {
    const payload = jwt.verify(token, jwtSecret());
    req.userId = payload.sub;
    return next();
  } catch {
    return res.status(401).json({ error: "Session expired, sign in again" });
  }
}
