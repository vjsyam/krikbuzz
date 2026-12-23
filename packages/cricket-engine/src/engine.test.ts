import { describe, expect, it } from "vitest";
import {
  applyDelivery,
  buildFactualDescription,
  calculateChaseMetrics,
  calculateRunRate,
  createSeededRng,
  determineMatchResult,
  formatOvers,
  isDismissalAllowed,
  scoreOverPrediction,
  selectNextBowler,
  type ExtraType,
} from "./engine.js";

describe("@krikbuzz/cricket-engine", () => {
  it("formats overs using quotient/remainder (17 balls = 2.5)", () => {
    expect(formatOvers(0)).toBe("0.0");
    expect(formatOvers(6)).toBe("1.0");
    expect(formatOvers(17)).toBe("2.5");
    expect(formatOvers(120)).toBe("20.0");
  });

  it("handles run rate with zero legal balls safely", () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(15, 10)).toBe(9);
  });

  it("computes chase metrics safely without Infinity or NaN", () => {
    const chase = calculateChaseMetrics({
      target: 160,
      currentRuns: 100,
      legalBalls: 80,
      oversLimit: 20,
    });
    expect(chase.runsRequired).toBe(60);
    expect(chase.ballsRemaining).toBe(40);
    expect(chase.requiredRunRate).toBe(9);

    const won = calculateChaseMetrics({
      target: 160,
      currentRuns: 161,
      legalBalls: 118,
      oversLimit: 20,
    });
    expect(won.runsRequired).toBe(0);
    expect(won.requiredRunRate).toBe(0);
  });

  it("enforces wides and no-balls do not consume legal balls and activate free hit", () => {
    const nb = applyDelivery(
      { inningsNumber: 1, runs: 8, wickets: 1, legalBalls: 5, oversLimit: 20, target: null },
      {
        batterRuns: 1,
        extras: 1,
        extrasType: "NO_BALL",
        isWicket: true,
        dismissalType: "caught",
        batter: "A. Mehta",
        nonStriker: "R. Nair",
        bowler: "L. Brooks",
      },
      5
    );
    expect(nb.isLegal).toBe(false);
    expect(nb.postLegalBalls).toBe(5);
    expect(nb.postRuns).toBe(10);
    expect(nb.nextFreeHitActive).toBe(true);
    expect(nb.effectiveWicket).toBe(false); // Caught disallowed on no-ball

    // On free hit, bowled is disallowed while run_out is allowed
    expect(isDismissalAllowed("bowled", "NONE", true)).toBe(false);
    expect(isDismissalAllowed("run_out", "NONE", true)).toBe(true);
  });

  it("rotates strike on odd runs and end of over", () => {
    const single = applyDelivery(
      { inningsNumber: 1, runs: 0, wickets: 0, legalBalls: 0, oversLimit: 20, target: null },
      {
        batterRuns: 1,
        extras: 0,
        extrasType: "NONE",
        isWicket: false,
        batter: "A",
        nonStriker: "B",
        bowler: "C",
      },
      0
    );
    expect(single.rotateStrike).toBe(true);

    // Odd run on 6th ball of over cancels end-of-over swap (batter retains strike)
    const sixthSingle = applyDelivery(
      { inningsNumber: 1, runs: 5, wickets: 0, legalBalls: 5, oversLimit: 20, target: null },
      {
        batterRuns: 1,
        extras: 0,
        extrasType: "NONE",
        isWicket: false,
        batter: "A",
        nonStriker: "B",
        bowler: "C",
      },
      5
    );
    expect(sixthSingle.overCompleted).toBe(true);
    expect(sixthSingle.rotateStrike).toBe(false);
  });

  it("enforces no consecutive overs and 4-over limit per T20 bowler", () => {
    const next = selectNextBowler({
      bowlers: ["B1", "B2", "B3"],
      oversBowledByBowler: { B1: 4, B2: 3, B3: 1 },
      previousBowler: "B2",
      maxOversPerBowler: 4,
    });
    expect(next).toBe("B3");
  });

  it("handles all-out innings, successful chase, and tied match results", () => {
    const allOut = applyDelivery(
      { inningsNumber: 1, runs: 130, wickets: 9, legalBalls: 90, oversLimit: 20, target: null },
      {
        batterRuns: 0,
        extras: 0,
        extrasType: "NONE",
        isWicket: true,
        dismissalType: "bowled",
        batter: "Tail",
        nonStriker: "Other",
        bowler: "Pace",
      },
      0
    );
    expect(allOut.postWickets).toBe(10);
    expect(allOut.inningsCompleted).toBe(true);

    expect(
      determineMatchResult({
        teamAName: "MUM",
        teamBName: "SYD",
        innings1Runs: 150,
        innings2Runs: 150,
        innings2Wickets: 7,
      })
    ).toBe("Match tied");

    expect(
      determineMatchResult({
        teamAName: "MUM",
        teamBName: "SYD",
        innings1Runs: 150,
        innings2Runs: 151,
        innings2Wickets: 6,
      })
    ).toBe("SYD won by 4 wickets");
  });

  it("scores prediction buckets accurately", () => {
    expect(scoreOverPrediction("0-5", 4).points).toBe(10);
    expect(scoreOverPrediction("0-5", 8).points).toBe(3);
    expect(scoreOverPrediction("0-5", 15).points).toBe(0);
  });

  it("maintains invariants across 120+ seeded random deliveries (property test)", () => {
    const rng = createSeededRng(42);
    let snapshot = {
      inningsNumber: 1,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      oversLimit: 20,
      target: null,
      freeHitActive: false,
    };

    const extrasPool: ExtraType[] = ["NONE", "NONE", "NONE", "WIDE", "NO_BALL", "BYE", "LEG_BYE"];
    for (let i = 0; i < 200; i++) {
      if (snapshot.legalBalls >= 120 || snapshot.wickets >= 10) break;
      const extrasType = extrasPool[Math.floor(rng() * extrasPool.length)]!;
      const batterRuns = extrasType === "WIDE" ? 0 : Math.floor(rng() * 7);
      const extras = extrasType === "NONE" ? 0 : 1;
      const isWicket = rng() < 0.08;
      const out = applyDelivery(snapshot, {
        batterRuns,
        extras,
        extrasType,
        isWicket,
        dismissalType: isWicket ? "caught" : null,
        batter: "Batter",
        nonStriker: "NonStriker",
        bowler: "Bowler",
      });

      expect(out.postRuns).toBeGreaterThanOrEqual(snapshot.runs);
      expect(out.postWickets).toBeLessThanOrEqual(10);
      expect(out.postLegalBalls).toBeLessThanOrEqual(120);
      expect(Number.isFinite(out.runRate)).toBe(true);
      const [, ballsPart] = out.oversFormatted.split(".");
      expect(Number(ballsPart)).toBeLessThan(6);

      snapshot = {
        ...snapshot,
        runs: out.postRuns,
        wickets: out.postWickets,
        legalBalls: out.postLegalBalls,
        freeHitActive: out.nextFreeHitActive,
      };
    }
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
