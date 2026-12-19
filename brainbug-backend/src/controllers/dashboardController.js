import BugEntry from "../models/bugEntry.model.js";
import { computeInsights } from "../services/insights.js";
import { userHistory } from "../services/dbService.js";

const dayKey = (d) => new Date(d).toISOString().slice(0, 10);

/** GET /api/dashboard: stats, insights, bugs per day (last 30 days), recent bugs. */
export const getDashboard = async (req, res) => {
  try {
    const history = await userHistory(req.userId);
    const insights = computeInsights(history);

    const since = Date.now() - 29 * 86_400_000;
    const perDay = new Map();
    for (let i = 0; i < 30; i++) perDay.set(dayKey(since + i * 86_400_000), 0);
    for (const h of history) {
      const k = dayKey(h.timestamp);
      if (perDay.has(k)) perDay.set(k, perDay.get(k) + 1);
    }

    const recent = await BugEntry.find({ userId: req.userId })
      .sort({ timestamp: -1 })
      .limit(5)
      .select("bugType filePath timestamp findings")
      .lean();

    const { recentCount, previousCount } = insights;
    let improvementTrend = "No bugs in the last four weeks";
    if (recentCount || previousCount) {
      improvementTrend =
        recentCount < previousCount
          ? `${previousCount - recentCount} fewer bugs than the fortnight before`
          : recentCount > previousCount
            ? `${recentCount - previousCount} more bugs than the fortnight before`
            : "Same as the fortnight before";
    }

    return res.json({
      success: true,
      stats: {
        totalBugs: insights.totalBugs,
        mostCommonMistake: insights.mostCommonMistake,
        improvementScore: insights.improvementScore,
        improvementTrend,
        mostCommonShare: insights.totalBugs ? Math.round(((insights.topTypes[0]?.count ?? 0) / insights.totalBugs) * 100) : 0,
      },
      aiAnalysis: {
        patternRecognition: insights.patternRecognition,
        rootCauseAnalysis: insights.rootCauseAnalysis,
        improvementInsights: insights.improvementInsights,
        personalizedRecommendation: insights.personalizedRecommendation,
      },
      bugsOverTime: [...perDay.entries()].map(([date, count]) => ({ date, count })),
      recentBugs: recent.map((b) => ({
        id: String(b._id),
        type: b.bugType,
        file: b.filePath,
        line: b.findings?.[0]?.line ?? null,
        date: dayKey(b.timestamp),
      })),
    });
  } catch (err) {
    console.error("Error in getDashboard:", err);
    return res.status(500).json({ error: "Could not load the dashboard" });
  }
};
