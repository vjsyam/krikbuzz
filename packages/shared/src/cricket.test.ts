import { describe, expect, it } from "vitest";
import {
  calculateRunRate,
  computeNextBallStats,
  formatOvers,
  isLegalDelivery,
} from "./cricket.js";

describe("cricket scoring math", () => {
  it("formats legal balls into overs accurately", () => {
    expect(formatOvers(0)).toBe("0.0");
    expect(formatOvers(1)).toBe("0.1");
    expect(formatOvers(5)).toBe("0.5");
    expect(formatOvers(6)).toBe("1.0");
    expect(formatOvers(14)).toBe("2.2");
  });

  it("calculates run rate correctly and handles zero balls", () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(10, 8)).toBe(7.5);
  });

  it("treats wides and no-balls as illegal deliveries", () => {
    expect(isLegalDelivery("WIDE")).toBe(false);
    expect(isLegalDelivery("NO_BALL")).toBe(false);
    expect(isLegalDelivery("NONE")).toBe(true);
    expect(isLegalDelivery("BYE")).toBe(true);
    expect(isLegalDelivery("LEG_BYE")).toBe(true);

    const wide = computeNextBallStats(
      { innings: 1, totalRuns: 10, totalWickets: 0, legalBalls: 5, oversLimit: 20 },
      { runs: 0, extras: 1, extraType: "WIDE", isWicket: false }
    );
    expect(wide.isLegal).toBe(false);
    expect(wide.legalBalls).toBe(5);
    expect(wide.totalRuns).toBe(11);
    expect(wide.oversFormatted).toBe("0.5");
    expect(wide.overCompleted).toBe(false);
  });

  it("completes over on the 6th legal delivery", () => {
    const sixth = computeNextBallStats(
      { innings: 1, totalRuns: 10, totalWickets: 1, legalBalls: 5, oversLimit: 20 },
      { runs: 4, extras: 0, extraType: "NONE", isWicket: false }
    );
    expect(sixth.over).toBe(1);
    expect(sixth.ballInOver).toBe(6);
    expect(sixth.legalBalls).toBe(6);
    expect(sixth.oversFormatted).toBe("1.0");
    expect(sixth.overCompleted).toBe(true);
    expect(sixth.totalRuns).toBe(14);
    expect(sixth.runRate).toBe(14);
  });

  it("marks innings completed on 10th wicket or overs limit", () => {
    const allOut = computeNextBallStats(
      { innings: 1, totalRuns: 140, totalWickets: 9, legalBalls: 100, oversLimit: 20 },
      { runs: 0, extras: 0, extraType: "NONE", isWicket: true }
    );
    expect(allOut.totalWickets).toBe(10);
    expect(allOut.inningsCompleted).toBe(true);

    const oversDone = computeNextBallStats(
      { innings: 1, totalRuns: 180, totalWickets: 5, legalBalls: 119, oversLimit: 20 },
      { runs: 6, extras: 0, extraType: "NONE", isWicket: false }
    );
    expect(oversDone.oversFormatted).toBe("20.0");
    expect(oversDone.inningsCompleted).toBe(true);
  });
});
