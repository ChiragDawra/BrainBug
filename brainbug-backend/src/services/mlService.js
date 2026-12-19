import axios from "axios";
import { analyzeStatic } from "./staticAnalyzer.js";

/**
 * The "ML" stage of the pipeline. It always runs the rule-based checker.
 * When HF_ENDPOINT_URL and HF_TOKEN are set (for example a Hugging Face
 * Inference Endpoint serving the team's CodeT5 model), the model's output is
 * added as extra evidence. A model failure never fails the analysis.
 */
export const runMLModel = async (code, language) => {
  const result = analyzeStatic(code, language);
  const url = process.env.HF_ENDPOINT_URL;
  const token = process.env.HF_TOKEN;
  if (!url || !token) return { ...result, model: null };
  try {
    const response = await axios.post(
      url,
      { inputs: code.slice(0, 4000) },
      { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 },
    );
    const data = response.data;
    const generated = Array.isArray(data) ? data[0]?.generated_text : data?.generated_text;
    return { ...result, model: typeof generated === "string" ? generated.slice(0, 2000) : null };
  } catch (err) {
    console.warn("Code model unavailable, continuing with rule checks only:", err.message);
    return { ...result, model: null };
  }
};
