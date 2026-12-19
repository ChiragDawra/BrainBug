/**
 * Small in-memory fixed-window rate limiter. Enough for one server process;
 * use a shared store if you run several.
 */
export function rateLimit({ windowMs, max, key = (req) => req.ip }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const k = key(req) ?? "anon";
    const entry = hits.get(k);
    if (!entry || now - entry.start >= windowMs) {
      hits.set(k, { start: now, count: 1 });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader("Retry-After", Math.ceil((entry.start + windowMs - now) / 1000));
      return res.status(429).json({ error: "Too many requests, try again later" });
    }
    return next();
  };
}
