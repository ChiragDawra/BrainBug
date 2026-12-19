import { describe, it, expect } from "@jest/globals";
import { buildPrompt, normaliseAnalysis, parseModelJson } from "../services/geminiService.js";
import { analyzeStatic } from "../services/staticAnalyzer.js";

describe("parsing the model's reply", () => {
  it("accepts plain JSON, fenced JSON and JSON with prose around it", () => {
    expect(parseModelJson('{"a":1}')).toEqual({ a: 1 });
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseModelJson('Here you go: {"a":1} hope it helps')).toEqual({ a: 1 });
    expect(() => parseModelJson("no json here")).toThrow();
  });

  it("normalises fields and works out hasBug when the model leaves it out", () => {
    expect(normaliseAnalysis({ bugType: "Logic Error", rootCause: " x " })).toMatchObject({ hasBug: true, bugType: "Logic Error", rootCause: "x" });
    expect(normaliseAnalysis({ bugType: "None" })).toMatchObject({ hasBug: false, bugType: "No Issues Found" });
    expect(normaliseAnalysis({ hasBug: false, bugType: "Style" }).bugType).toBe("No Issues Found");
    expect(normaliseAnalysis(null).recommendation).toBe("No recommendation given.");
  });
});

describe("prompt", () => {
  it("includes the rule findings and the user's past mistakes", () => {
    const code = "total / len(xs)";
    const prompt = buildPrompt({ code, language: "Python", filePath: "a.py", staticResult: analyzeStatic(code, "Python"), history: "Division by Zero (3 times)" });
    expect(prompt).toContain("line 1: Division by Zero");
    expect(prompt).toContain("most frequent past mistakes: Division by Zero (3 times)");
    expect(prompt).toContain(code);
  });
});
