import express from "express";
import cors from "cors";
import routes from "./routes/index.js";

/** The Express app without a database connection or a listening port, so tests can drive it. */
export function createApp() {
  const app = express();
  const origins = (process.env.CORS_ORIGINS || "http://localhost:3000,http://localhost:5173")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.use("/api", routes);
  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.too.large") return res.status(413).json({ error: "Request is too large" });
    if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Request body is not valid JSON" });
    console.error(err);
    return res.status(500).json({ error: "Internal server error" });
  });
  return app;
}
