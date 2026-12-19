import express from "express";
import { requireAuth } from "../middleware/auth.js";
import { login, me, signup } from "../controllers/authController.js";
import { analyzeCode } from "../controllers/analyzeController.js";
import { getDashboard } from "../controllers/dashboardController.js";
import { getAnalytics } from "../controllers/analyticsController.js";
import { deleteBug, getBugHistory, getBugTypes } from "../controllers/bugHistoryController.js";
import { rateLimit } from "../middleware/rateLimit.js";

const router = express.Router();

router.post("/auth/signup", rateLimit({ windowMs: 15 * 60_000, max: 20 }), signup);
router.post("/auth/login", rateLimit({ windowMs: 15 * 60_000, max: 30 }), login);
router.get("/auth/me", requireAuth, me);

router.post("/analyze", requireAuth, rateLimit({ windowMs: 60 * 60_000, max: 60, key: (req) => req.userId }), analyzeCode);
router.get("/dashboard", requireAuth, getDashboard);
router.get("/analytics", requireAuth, getAnalytics);
router.get("/bug-history", requireAuth, getBugHistory);
router.delete("/bug-history/:id", requireAuth, deleteBug);
router.get("/bug-types", requireAuth, getBugTypes);

export default router;
