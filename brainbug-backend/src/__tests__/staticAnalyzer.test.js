import { describe, it, expect } from "@jest/globals";
import { analyzeStatic, analysisFromFindings, guessLanguage, languageFromPath } from "../services/staticAnalyzer.js";

const rules = (code, lang) => analyzeStatic(code, lang).findings.map((f) => f.rule);

describe("language detection", () => {
  it("reads the file extension", () => {
    expect(languageFromPath("src/app.tsx")).toBe("TypeScript");
    expect(languageFromPath("main.py")).toBe("Python");
    expect(languageFromPath("Main.java")).toBe("Java");
    expect(languageFromPath("notes.txt")).toBe("Other");
  });

  it("guesses from the code when there is no file name", () => {
    expect(guessLanguage("def add(a, b):\n    return a + b\n")).toBe("Python");
    expect(guessLanguage("const add = (a: number, b: number): number => a + b;")).toBe("TypeScript");
    expect(guessLanguage("const add = (a, b) => a + b;")).toBe("JavaScript");
    expect(guessLanguage("public class A {\n  public static void main(String[] args) {}\n}")).toBe("Java");
  });
});

describe("Python rules", () => {
  it("flags division by len() and the other common mistakes", () => {
    const code = [
      "def average(nums, seen=[]):",
      "    try:",
      "        return sum(nums) / len(nums)",
      "    except:",
      "        return None",
      "if x == None: pass",
      "if y is 5: pass",
      "f = open('a.txt')",
    ].join("\n");
    expect(rules(code, "Python")).toEqual(
      expect.arrayContaining(["py-div-len", "py-mutable-default", "py-bare-except", "py-none-equality", "py-is-literal", "py-open-no-with"]),
    );
  });

  it("stays quiet on correct code", () => {
    const code = [
      "def average(nums, seen=None):",
      "    if not nums:",
      "        return 0",
      "    total = sum(nums)",
      "    with open('a.txt') as f:",
      "        pass",
      "    if seen is None:",
      "        seen = []",
      "    return total",
    ].join("\n");
    expect(rules(code, "Python")).toEqual([]);
  });

  it("ignores comments", () => {
    expect(rules("# return total / len(nums)", "Python")).toEqual([]);
  });
});

describe("JavaScript and TypeScript rules", () => {
  it("flags loose equality but not == null", () => {
    expect(rules("if (a == b) {}", "JavaScript")).toContain("js-loose-equality");
    expect(rules("if (a == null) {}", "JavaScript")).not.toContain("js-loose-equality");
    expect(rules('const s = "a == b";', "JavaScript")).not.toContain("js-loose-equality");
  });

  it("flags off-by-one loops, async forEach, assignment in a condition and empty catch", () => {
    const code = [
      "for (let i = 0; i <= items.length; i++) {}",
      "items.forEach(async (x) => { await save(x); });",
      "if (user = admin) {}",
      "try { run(); } catch (e) {}",
      "var count = 0;",
    ].join("\n");
    expect(rules(code, "TypeScript")).toEqual(
      expect.arrayContaining(["off-by-one-length", "async-foreach", "assign-in-condition", "empty-catch", "js-var"]),
    );
  });
});

describe("Java and shared rules", () => {
  it("flags string comparison with ==", () => {
    expect(rules('if (answer == "yes") {}', "Java")).toContain("java-string-equality");
  });

  it("flags an endless loop but not one with a break", () => {
    expect(rules("while (true) {\n  tick();\n}", "JavaScript")).toContain("infinite-loop");
    expect(rules("while (true) {\n  if (done) break;\n}", "JavaScript")).not.toContain("infinite-loop");
    expect(rules("while True:\n    work()\n", "Python")).toContain("infinite-loop");
  });

  it("flags hardcoded secrets in any language", () => {
    expect(rules('const apiKey = "sk-123456789";', "JavaScript")).toContain("hardcoded-secret");
    expect(rules('password = "hunter22"', "Python")).toContain("hardcoded-secret");
  });
});

describe("scoring and fallback analysis", () => {
  it("orders findings by severity and lowers the quality score", () => {
    const r = analyzeStatic("var a = 1;\nfor (let i = 0; i <= xs.length; i++) {}", "JavaScript");
    expect(r.findings[0].severity).toBe("high");
    expect(r.quality_score).toBeLessThan(10);
    expect(analyzeStatic("const a = 1;", "JavaScript").quality_score).toBe(10);
  });

  it("builds an analysis from the top finding, or reports clean code", () => {
    const a = analysisFromFindings(analyzeStatic("total / len(xs)", "Python"));
    expect(a.hasBug).toBe(true);
    expect(a.bugType).toBe("Division by Zero");
    expect(a.rootCause).toMatch(/^Line 1:/);
    const clean = analysisFromFindings(analyzeStatic("x = 1", "Python"));
    expect(clean.hasBug).toBe(false);
  });
});
