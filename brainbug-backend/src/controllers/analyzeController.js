import { runMLModel } from "../services/mlService.js";
import { analyzeWithGemini, buildPrompt, isGeminiConfigured } from "../services/geminiService.js";
import { analysisFromFindings, languageFromPath } from "../services/staticAnalyzer.js";
import { historyHint } from "../services/insights.js";
import { saveBugEntry, userHistory } from "../services/dbService.js";

const MAX_CODE = 20_000;

/**
 * POST /api/analyze  { code, filePath?, language? }
 *
 * 1. Rule checks (and the optional code model) look for known mistakes.
 * 2. Gemini reviews the code with those findings and the user's most common
 *    past mistakes in the prompt. Without a key, or if it fails, the rule
 *    findings become the analysis.
 * 3. Real bugs are saved to the user's history; clean code is not.
 */
export const analyzeCode = async (req, res) => {
  try {
    const code = typeof req.body?.code === "string" ? req.body.code : "";
    const filePath = typeof req.body?.filePath === "string" ? req.body.filePath.trim().slice(0, 300) : "";
    if (!code.trim()) return res.status(400).json({ error: "Paste some code to analyse" });
    if (code.length > MAX_CODE) {
      return res.status(413).json({ error: `Code is too long; keep it under ${MAX_CODE.toLocaleString()} characters` });
    }

    const requested = typeof req.body?.language === "string" ? req.body.language : "";
    const fromPath = filePath ? languageFromPath(filePath) : "Other";
    const staticResult = await runMLModel(code, requested && requested !== "Other" ? requested : fromPath);
    const language = staticResult.language;

    const history = await userHistory(req.userId, 200);

    let analysis = analysisFromFindings(staticResult);
    let source = "static";
    let aiError = null;
    if (isGeminiConfigured()) {
      try {
        const prompt = buildPrompt({ code, language, filePath, staticResult, history: historyHint(history) });
        analysis = (await analyzeWithGemini(prompt)).analysis;
        source = "gemini";
      } catch (err) {
        aiError = err.message;
        console.error("Gemini unavailable, using rule findings:", err.message);
      }
    }

    const pastSameType = analysis.hasBug ? history.filter((h) => h.bugType === analysis.bugType).length : 0;
    const repeat = pastSameType > 0 ? { bugType: analysis.bugType, count: pastSameType } : null;

    let bugEntry = null;
    if (analysis.hasBug) {
      bugEntry = await saveBugEntry({
        userId: req.userId,
        projectName: filePath ? filePath.split(/[\\/]/).filter(Boolean)[0] || "Unknown" : "Unknown",
        language,
        filePath: filePath || "Unknown",
        bugType: analysis.bugType,
        rootCause: analysis.rootCause,
        recommendation: analysis.recommendation,
        suggestedFix: analysis.suggestedFix,
        source,
        findings: staticResult.findings.slice(0, 20).map(({ rule, bugType, severity, line, message }) => ({
          rule,
          bugType,
          severity,
          line,
          message,
        })),
        isRepeat: Boolean(repeat),
      });
    }

    return res.json({
      success: true,
      saved: Boolean(bugEntry),
      id: bugEntry ? String(bugEntry._id) : null,
      language,
      source,
      aiError: aiError ? "The AI review failed, so this result comes from the built-in checks." : null,
      analysis,
      repeat,
      findings: staticResult.findings,
      qualityScore: staticResult.quality_score,
      modelOutput: staticResult.model,
    });
  } catch (err) {
    console.error("Error in analyzeCode:", err);
    return res.status(500).json({ error: "Analysis failed" });
  }
};
