/**
 * "Learns from your bugs": turns a developer's bug history into the numbers
 * and advice shown on the dashboard. Pure functions over plain objects, so
 * they are easy to test and cheap to recompute after every analysis.
 */

const DAY = 86_400_000;

function countBy(items, key) {
  const out = new Map();
  for (const it of items) {
    const k = it[key] ?? "Unknown";
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return [...out.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * @param {Array<{bugType: string, language?: string, filePath?: string, projectName?: string, timestamp: Date|string}>} entries
 * @param {number} now
 */
export function computeInsights(entries, now = Date.now()) {
  const bugs = entries
    .map((e) => ({ ...e, t: new Date(e.timestamp).getTime() }))
    .filter((e) => Number.isFinite(e.t));
  const total = bugs.length;

  if (total === 0) {
    return {
      totalBugs: 0,
      mostCommonMistake: "N/A",
      improvementScore: 100,
      recentCount: 0,
      previousCount: 0,
      repeatRate: 0,
      topTypes: [],
      trendingUp: [],
      fading: [],
      patternRecognition: "No bugs analysed yet. Analyse some code and patterns will show up here.",
      rootCauseAnalysis: "Nothing to analyse yet.",
      improvementInsights: "Your score starts at 100 and moves with how often bugs come back.",
      personalizedRecommendation: "Paste a piece of code you are unsure about on the Analyze page to get started.",
    };
  }

  const types = countBy(bugs, "bugType");
  const [topType, topCount] = types[0];
  const recent = bugs.filter((b) => b.t >= now - 14 * DAY);
  const previous = bugs.filter((b) => b.t < now - 14 * DAY && b.t >= now - 28 * DAY);

  // A repeat is a bug of a type you had already made before.
  const sorted = [...bugs].sort((a, b) => a.t - b.t);
  const seen = new Set();
  let repeats = 0;
  for (const b of sorted) {
    if (seen.has(b.bugType)) repeats++;
    seen.add(b.bugType);
  }
  const repeatRate = total > 1 ? repeats / (total - 1) : 0;

  // Types that grew or shrank between the previous and the recent fortnight.
  const recentTypes = new Map(countBy(recent, "bugType"));
  const previousTypes = new Map(countBy(previous, "bugType"));
  const trendingUp = [...recentTypes.entries()]
    .filter(([t, n]) => n >= 2 && n > (previousTypes.get(t) ?? 0))
    .map(([t]) => t);
  const fading = [...previousTypes.entries()]
    .filter(([t, n]) => n >= 2 && (recentTypes.get(t) ?? 0) === 0)
    .map(([t]) => t);

  // Score: start at 70. Fewer bugs than the previous fortnight moves it up,
  // more moves it down (±20), and making the same mistakes again costs up to 30.
  let trend = 0;
  if (previous.length + recent.length > 0) {
    trend = (previous.length - recent.length) / Math.max(previous.length, recent.length);
  }
  const improvementScore = Math.round(Math.min(100, Math.max(0, 70 + 20 * trend - 30 * repeatRate + (repeatRate === 0 ? 10 : 0))));

  const languages = countBy(bugs, "language").filter(([l]) => l && l !== "Other");
  const files = countBy(bugs, "filePath").filter(([f, n]) => f && f !== "Unknown" && n >= 2);
  const share = Math.round((topCount / total) * 100);

  const patternParts = [
    `${total} bug${total === 1 ? "" : "s"} analysed. "${topType}" is your most common mistake (${topCount}, ${share}%).`,
  ];
  if (types[1]) patternParts.push(`Next is "${types[1][0]}" (${types[1][1]}).`);
  if (languages[0]) patternParts.push(`Most of them are in ${languages[0][0]}.`);
  if (files[0]) patternParts.push(`${files[0][0]} has had ${files[0][1]} bugs.`);

  const rootCause =
    repeatRate >= 0.5
      ? `More than half of your bugs repeat a mistake you have made before, so the cause is a habit rather than one-off slips. "${topType}" keeps coming back.`
      : repeatRate > 0
        ? `Some mistakes come back: ${Math.round(repeatRate * 100)}% of bugs repeat an earlier type, mostly "${topType}".`
        : "Every bug so far is a different kind of mistake, which points to unfamiliar territory rather than a habit.";

  const trendText =
    previous.length === 0 && recent.length === 0
      ? "No bugs in the last four weeks."
      : recent.length < previous.length
        ? `${recent.length} bugs in the last 14 days, down from ${previous.length} the fortnight before.`
        : recent.length > previous.length
          ? `${recent.length} bugs in the last 14 days, up from ${previous.length} the fortnight before.`
          : `${recent.length} bugs in each of the last two fortnights.`;
  const insightParts = [`Score ${improvementScore}/100. ${trendText}`];
  if (fading.length) insightParts.push(`You have stopped making ${fading.map((t) => `"${t}"`).join(", ")} mistakes.`);
  if (trendingUp.length) insightParts.push(`${trendingUp.map((t) => `"${t}"`).join(", ")} is rising.`);

  const focus = trendingUp[0] ?? topType;
  const recommendation = ADVICE[normalise(focus)] ?? `Before committing, re-read code for "${focus}" mistakes specifically; it is the one that keeps reaching review.`;

  return {
    totalBugs: total,
    mostCommonMistake: topType,
    improvementScore,
    recentCount: recent.length,
    previousCount: previous.length,
    repeatRate: Math.round(repeatRate * 100) / 100,
    topTypes: types.slice(0, 5).map(([bugType, count]) => ({ bugType, count })),
    trendingUp,
    fading,
    patternRecognition: patternParts.join(" "),
    rootCauseAnalysis: rootCause,
    improvementInsights: insightParts.join(" "),
    personalizedRecommendation: `Focus on "${focus}". ${recommendation}`,
  };
}

function normalise(t) {
  return String(t).toLowerCase().replace(/[^a-z]+/g, " ").trim();
}

const ADVICE = {
  "division by zero": "Guard every division whose divisor comes from data, such as len() or a count, and decide what an empty input should return.",
  "mutable default argument": "Use None as the default for list and dict parameters and build the object inside the function.",
  "error handling": "Catch only the errors you can handle, and log or rethrow the rest instead of swallowing them.",
  "type coercion": "Turn on an eqeqeq lint rule so == never reaches review.",
  "off by one error": "Write loop bounds as index < length, and test with empty and one-item inputs.",
  "logic error": "Write a small test for the branch you are changing before you change it.",
  "async error": "Await every promise you start; a no-floating-promises lint rule catches the rest.",
  "null reference": "Check for null or undefined at the boundary where data comes in, not deep inside the logic.",
  "infinite loop": "Give every loop an exit condition you can point to, and a maximum iteration count where input is untrusted.",
  "hardcoded secret": "Move keys to environment variables and add a secret scanner to your pre-commit hooks.",
  "string comparison": "Compare strings with .equals(), and put the literal first to avoid null pointer errors.",
  "scope issue": "Use const by default and let only when you reassign.",
  "resource leak": "Open files and connections in a with-block or try-with-resources.",
};

/**
 * Short summary of a user's history for the AI prompt, so the model checks
 * first for the mistakes this person tends to make.
 */
export function historyHint(entries) {
  const types = countBy(entries, "bugType").slice(0, 3);
  if (!types.length) return "";
  return types.map(([t, n]) => `${t} (${n} time${n === 1 ? "" : "s"})`).join(", ");
}
