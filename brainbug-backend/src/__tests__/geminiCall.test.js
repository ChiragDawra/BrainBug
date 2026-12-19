import { describe, it, expect, jest, beforeEach } from "@jest/globals";

const post = jest.fn();
jest.unstable_mockModule("axios", () => ({ default: { post } }));
process.env.GEMINI_API_KEY = "test-key";
process.env.GEMINI_MODELS = "model-a,model-b";
const { analyzeWithGemini } = await import("../services/geminiService.js");

const reply = (text) => ({ data: { candidates: [{ content: { parts: [{ text }] } }] } });
const httpError = (code) => Object.assign(new Error(`HTTP ${code}`), { response: { status: code, data: { error: { code } } } });

beforeEach(() => post.mockReset());

describe("calling Gemini", () => {
  it("moves to the next model on 404 and sends the key in a header, not the URL", async () => {
    post.mockRejectedValueOnce(httpError(404)).mockResolvedValueOnce(reply('```json\n{"hasBug":true,"bugType":"Logic Error"}\n```'));
    const out = await analyzeWithGemini("prompt", { retries: 1 });
    expect(out.model).toBe("model-b");
    expect(out.analysis.bugType).toBe("Logic Error");
    const [url, body, config] = post.mock.calls[1];
    expect(url).not.toContain("test-key");
    expect(config.headers["x-goog-api-key"]).toBe("test-key");
    expect(body.generationConfig.responseMimeType).toBe("application/json");
  });

  it("gives up at once on a rejected key", async () => {
    post.mockRejectedValue(httpError(403));
    await expect(analyzeWithGemini("prompt", { retries: 3 })).rejects.toThrow(/rejected/);
    expect(post).toHaveBeenCalledTimes(1);
  });
});
