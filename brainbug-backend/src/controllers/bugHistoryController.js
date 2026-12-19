import mongoose from "mongoose";
import BugEntry from "../models/bugEntry.model.js";

const RANGES = { today: 0, week: 7, month: 30, year: 365 };

export function dateFilter(range, now = new Date()) {
  if (!range || range === "all" || !(range in RANGES)) return null;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - RANGES[range]);
  return { $gte: start };
}

/** GET /api/bug-history?type=&date=today|week|month|year&page=&limit= */
export const getBugHistory = async (req, res) => {
  try {
    const filter = { userId: req.userId };
    if (req.query.type && req.query.type !== "all") filter.bugType = String(req.query.type);
    const ts = dateFilter(req.query.date);
    if (ts) filter.timestamp = ts;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [total, bugs] = await Promise.all([
      BugEntry.countDocuments(filter),
      BugEntry.find(filter).sort({ timestamp: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ]);

    return res.json({
      success: true,
      data: bugs.map((b) => ({
        id: String(b._id),
        type: b.bugType,
        file: b.filePath,
        line: b.findings?.[0]?.line ?? null,
        date: new Date(b.timestamp).toISOString(),
        language: b.language,
        rootCause: b.rootCause,
        recommendation: b.recommendation,
        suggestedFix: b.suggestedFix,
        source: b.source,
        isRepeat: Boolean(b.isRepeat),
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    console.error("Error in getBugHistory:", err);
    return res.status(500).json({ error: "Could not load bug history" });
  }
};

/** GET /api/bug-types: the bug types this user has, for the filter. */
export const getBugTypes = async (req, res) => {
  try {
    const types = await BugEntry.distinct("bugType", { userId: req.userId });
    return res.json(types.sort());
  } catch (err) {
    console.error("Error in getBugTypes:", err);
    return res.status(500).json({ error: "Could not load bug types" });
  }
};

/** DELETE /api/bug-history/:id: remove one of your own entries. */
export const deleteBug = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ error: "Not found" });
    const result = await BugEntry.deleteOne({ _id: req.params.id, userId: req.userId });
    if (result.deletedCount === 0) return res.status(404).json({ error: "Not found" });
    return res.status(204).end();
  } catch (err) {
    console.error("Error in deleteBug:", err);
    return res.status(500).json({ error: "Could not delete the entry" });
  }
};
