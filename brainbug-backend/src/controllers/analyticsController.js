import { computeInsights } from "../services/insights.js";
import { userHistory } from "../services/dbService.js";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const HOURS = ["12am", "2am", "4am", "6am", "8am", "10am", "12pm", "2pm", "4pm", "6pm", "8pm", "10pm"];

function tally(items, key) {
  const m = new Map();
  for (const it of items) m.set(it[key] || "Unknown", (m.get(it[key] || "Unknown") ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * Bugs per weekday and two-hour slot. `tzOffset` is the browser's
 * getTimezoneOffset() in minutes, so the slots are the user's local time.
 */
export function buildHeatmap(history, tzOffset = 0) {
  const rows = HOURS.map((hour) => ({ hour, mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0, sun: 0 }));
  for (const h of history) {
    const local = new Date(new Date(h.timestamp).getTime() - tzOffset * 60_000);
    rows[Math.floor(local.getUTCHours() / 2)][DAYS[local.getUTCDay()]] += 1;
  }
  return rows;
}

/** Steps for the growth roadmap, one per recurring mistake, most frequent first. */
export function buildRoadmap(insights) {
  if (insights.totalBugs === 0) return [];
  const steps = insights.topTypes.slice(0, 3).map(({ bugType, count }) => ({
    title: `Stop repeating "${bugType}"`,
    detail: `${count} so far. ${insights.fading.includes(bugType) ? "None in the last 14 days; keep it that way." : "Review your next pieces of code for this before anything else."}`,
    status: insights.fading.includes(bugType) ? "done" : insights.trendingUp.includes(bugType) ? "focus" : "next",
  }));
  steps.push({
    title: `Reach an improvement score of ${Math.min(100, insights.improvementScore + 10)}`,
    detail: `You are at ${insights.improvementScore}. Fewer bugs than last fortnight and fewer repeats both raise it.`,
    status: "next",
  });
  return steps;
}

/** GET /api/analytics?tzOffset=-330 */
export const getAnalytics = async (req, res) => {
  try {
    const history = await userHistory(req.userId);
    const tzOffset = Number.parseInt(req.query.tzOffset, 10);
    const insights = computeInsights(history);
    return res.json({
      success: true,
      bugTypeDistribution: tally(history, "bugType").map(([name, value]) => ({ name, value })),
      bugsByProject: tally(history, "projectName").map(([project, bugs]) => ({ project, bugs })),
      bugsByLanguage: tally(history, "language").map(([language, bugs]) => ({ language, bugs })),
      heatmap: buildHeatmap(history, Number.isFinite(tzOffset) ? tzOffset : 0),
      roadmap: buildRoadmap(insights),
    });
  } catch (err) {
    console.error("Error in getAnalytics:", err);
    return res.status(500).json({ error: "Could not load analytics" });
  }
};
