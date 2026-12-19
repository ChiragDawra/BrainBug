import { describe, it, expect } from "@jest/globals";
import { buildHeatmap, buildRoadmap } from "../controllers/analyticsController.js";
import { dateFilter } from "../controllers/bugHistoryController.js";
import { computeInsights } from "../services/insights.js";

describe("heatmap", () => {
  it("puts each bug in its local weekday and two-hour slot", () => {
    // Friday 2026-12-18 23:30 UTC is Saturday 05:00 in India (UTC+5:30, offset -330).
    const rows = buildHeatmap([{ timestamp: "2026-12-18T23:30:00Z" }], -330);
    expect(rows.find((r) => r.hour === "4am").sat).toBe(1);
    expect(buildHeatmap([{ timestamp: "2026-12-18T23:30:00Z" }], 0).find((r) => r.hour === "10pm").fri).toBe(1);
  });
});

describe("roadmap", () => {
  it("has one step per recurring mistake plus a score goal", () => {
    const now = Date.now();
    const insights = computeInsights(
      [
        { bugType: "Logic Error", timestamp: new Date(now - 86_400_000) },
        { bugType: "Logic Error", timestamp: new Date(now - 2 * 86_400_000) },
      ],
      now,
    );
    const steps = buildRoadmap(insights);
    expect(steps[0].title).toContain("Logic Error");
    expect(steps.at(-1).title).toMatch(/improvement score/);
    expect(buildRoadmap(computeInsights([]))).toEqual([]);
  });
});

describe("date filter", () => {
  it("maps named ranges to a start date and ignores anything else", () => {
    const now = new Date("2026-12-19T15:00:00");
    expect(dateFilter("week", now).$gte.getDate()).toBe(12);
    expect(dateFilter("all", now)).toBeNull();
    expect(dateFilter("bogus", now)).toBeNull();
  });
});
