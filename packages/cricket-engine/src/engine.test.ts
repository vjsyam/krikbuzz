import { describe, expect, it } from "vitest";
import {
  applyDelivery,
  buildFactualDescription,
  calculateRunRate,
  formatOvers,
  scoreOverPrediction,
} from "./engine.js";

describe("@krikbuzz/cricket-engine", () => {
  it("formats overs and run rate accurately", () => {
    expect(formatOvers(0)).toBe("0.0");
    expect(formatOvers(11)).toBe("1.5");
    expect(formatOvers(12)).toBe("2.0");
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(15, 10)).toBe(9);
  });

  it("handles wides without advancing legal ball count", () => {
    const out = applyDelivery(
      { inningsNumber: 1, runs: 8, wickets: 1, legalBalls: 5, oversLimit: 20, target: null },
      {
        batterRuns: 0,
        extras: 1,
        extrasType: "WIDE",
        isWicket: false,
        batter: "A. Mehta",
        nonStriker: "R. Nair",
        bowler: "L. Brooks",
      },
      5
    );
    expect(out.isLegal).toBe(false);
    expect(out.postLegalBalls).toBe(5);
    expect(out.postRuns).toBe(9);
    expect(out.deliveryNumber).toBe(6);
    expect(out.overCompleted).toBe(false);
  });

  it("detects over completion, strike rotation, and target chase", () => {
    const out = applyDelivery(
      { inningsNumber: 2, runs: 148, wickets: 4, legalBalls: 113, oversLimit: 20, target: 150 },
      {
        batterRuns: 4,
        extras: 0,
        extrasType: "NONE",
        isWicket: false,
        batter: "A. Mehta",
        nonStriker: "R. Nair",
        bowler: "L. Brooks",
      },
      5
    );
    expect(out.overCompleted).toBe(true);
    expect(out.targetChased).toBe(true);
    expect(out.inningsCompleted).toBe(true);
    expect(out.postRuns).toBe(152);
    expect(out.oversFormatted).toBe("19.0");
  });

  it("scores prediction buckets accurately", () => {
    expect(scoreOverPrediction("0-5", 4).points).toBe(10);
    expect(scoreOverPrediction("0-5", 8).points).toBe(3);
    expect(scoreOverPrediction("0-5", 15).points).toBe(0);
  });

  it("builds deterministic factual descriptions", () => {
    expect(
      buildFactualDescription({
        bowler: "L. Brooks",
        batter: "A. Mehta",
        batterRuns: 6,
        extras: 0,
        extrasType: "NONE",
        isWicket: false,
      })
    ).toBe("L. Brooks to A. Mehta, SIX runs.");
  });
});
