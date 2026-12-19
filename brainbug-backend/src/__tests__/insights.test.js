import { describe, it, expect } from "@jest/globals";
import { computeInsights, historyHint } from "../services/insights.js";

const NOW = new Date("2026-12-19T12:00:00Z").getTime();
const DAY = 86_400_000;
const bug = (bugType, daysAgo, extra = {}) => ({ bugType, timestamp: new Date(NOW - daysAgo * DAY), language: "Python", ...extra });

describe("computeInsights", () => {
  it("handles a new user", () => {
    const i = computeInsights([], NOW);
    expect(i.totalBugs).toBe(0);
    expect(i.improvementScore).toBe(100);
    expect(i.mostCommonMistake).toBe("N/A");
  });

  it("finds the most common mistake and how often mistakes repeat", () => {
    const i = computeInsights([bug("Off-by-One Error", 1), bug("Off-by-One Error", 2), bug("Off-by-One Error", 3), bug("Logic Error", 4)], NOW);
    expect(i.mostCommonMistake).toBe("Off-by-One Error");
    expect(i.repeatRate).toBeCloseTo(2 / 3, 2);
    expect(i.patternRecognition).toContain("Off-by-One Error");
    expect(i.rootCauseAnalysis).toMatch(/habit/);
  });

  it("scores improvement higher when bugs are falling than when they are rising", () => {
    const falling = [bug("A", 20), bug("B", 21), bug("C", 22), bug("D", 23), bug("E", 2)];
    const rising = [bug("A", 20), bug("B", 2), bug("C", 3), bug("D", 4), bug("E", 5)];
    expect(computeInsights(falling, NOW).improvementScore).toBeGreaterThan(computeInsights(rising, NOW).improvementScore);
    expect(computeInsights(falling, NOW).improvementInsights).toMatch(/down from 4/);
  });

  it("notices mistakes that stopped and ones that are rising", () => {
    const i = computeInsights(
      [bug("Null Reference", 20), bug("Null Reference", 25), bug("Async Error", 1), bug("Async Error", 3)],
      NOW,
    );
    expect(i.fading).toEqual(["Null Reference"]);
    expect(i.trendingUp).toEqual(["Async Error"]);
    expect(i.personalizedRecommendation).toMatch(/^Focus on "Async Error"/);
  });

  it("keeps the score between 0 and 100", () => {
    const many = Array.from({ length: 50 }, (_, k) => bug("Logic Error", k % 10));
    const s = computeInsights(many, NOW).improvementScore;
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(100);
  });
});

describe("historyHint", () => {
  it("summarises the top past mistakes for the AI prompt", () => {
    expect(historyHint([bug("A", 1), bug("A", 2), bug("B", 3)])).toBe("A (2 times), B (1 time)");
    expect(historyHint([])).toBe("");
  });
});
