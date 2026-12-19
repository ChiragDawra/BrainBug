import axios from "axios";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Models tried in order. A 404 moves on to the next one. */
const MODELS = (process.env.GEMINI_MODELS || "gemini-2.5-flash,gemini-2.5-flash-lite").split(",").map((m) => m.trim());

export const isGeminiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

/**
 * Pull a JSON object out of a model reply, tolerating ```json fences and
 * leading or trailing prose.
 */
export function parseModelJson(text) {
  if (typeof text !== "string") throw new Error("Model reply was empty");
  const unfenced = text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf("{");
    const end = unfenced.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(unfenced.slice(start, end + 1));
    throw new Error("Model reply was not JSON");
  }
}

/** Keep only the fields we store, as trimmed strings, with a boolean hasBug. */
export function normaliseAnalysis(raw) {
  const str = (v, fallback) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 4000) : fallback);
  const bugType = str(raw?.bugType, "Unknown");
  const hasBug =
    typeof raw?.hasBug === "boolean" ? raw.hasBug : !/^(none|no (bug|issue)s?( found)?)$/i.test(bugType);
  return {
    hasBug,
    bugType: hasBug ? bugType : "No Issues Found",
    rootCause: str(raw?.rootCause, "No root cause given."),
    recommendation: str(raw?.recommendation, "No recommendation given."),
    suggestedFix: str(raw?.suggestedFix, "No fix suggested."),
  };
}

export function buildPrompt({ code, language, filePath, staticResult, history }) {
  const findings = staticResult.findings.length
    ? staticResult.findings.map((f) => `- line ${f.line}: ${f.bugType}: ${f.message}`).join("\n")
    : "- none";
  return `You are BrainBug, a code reviewer that helps one developer stop repeating mistakes.

Review the ${language} code below and reply with ONLY a JSON object:
{
  "hasBug": boolean,
  "bugType": "short category, e.g. Off-by-One Error, Null Reference, Logic Error",
  "rootCause": "why the most serious bug happens, naming the line",
  "recommendation": "how to avoid this kind of bug in future",
  "suggestedFix": "the corrected code or a precise change"
}
If the code has no real bug, set hasBug to false and bugType to "No Issues Found".

File: ${filePath || "not given"}
Static checks already found:
${findings}
${history ? `This developer's most frequent past mistakes: ${history}. Check for these first, and say so in rootCause if this is a repeat.\n` : ""}
Code:
\`\`\`
${code}
\`\`\``;
}

/**
 * Ask Gemini for a structured review. Retries rate limits and overloads with
 * backoff, and moves to the next model when one is not available.
 */
export const analyzeWithGemini = async (prompt, { retries = 3 } = {}) => {
  if (!isGeminiConfigured()) throw new Error("GEMINI_API_KEY is not set");
  let lastError = null;
  for (const model of MODELS) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const result = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
          },
          {
            // Header, not query string, so the key never lands in request logs.
            headers: { "x-goog-api-key": process.env.GEMINI_API_KEY },
            timeout: 30000,
          },
        );
        const text = result.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        return { analysis: normaliseAnalysis(parseModelJson(text)), model };
      } catch (error) {
        lastError = error;
        const code = error.response?.data?.error?.code || error.response?.status;
        if (code === 404) break; // model not available: try the next one
        if (code === 400 || code === 401 || code === 403) {
          // Bad key or bad request: retrying will not help.
          throw new Error(`Gemini rejected the request (${code})`);
        }
        if (attempt < retries) await delay((code === 429 || code === 503 ? 2000 : 1000) * attempt);
      }
    }
  }
  throw new Error(`Gemini failed: ${lastError?.response?.data?.error?.message || lastError?.message || "unknown error"}`);
};
