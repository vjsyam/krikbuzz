import { describe, it, expect } from "vitest";
import { nextPair } from "../src/services/delivery.js";
import { resolveHighlights, verifiedLine } from "../src/ai/guardrails.js";
const state = { striker: 0, partner: 1, totalWickets: 0, freeHit: false };
const single = { runs: 1, extraType: "NONE" as const, extras: 0, isWicket: false };
const ball = {
  ...single,
  seq: 1,
  innings: 1,
  over: 1,
  ballInOver: 1,
  batter: "Aarav Mehta",
  bowler: "Liam Brooks",
  wicketType: null,
  totalRuns: 1,
  totalWickets: 0,
  overs: "0.1",
};
describe("live round invariants", () => {
  it("swaps strike twice after a last-ball single", () =>
    expect(nextPair(state, single, true, false)).toEqual({ striker: 0, partner: 1, freeHit: false }));
  it("rotates on leg byes", () =>
    expect(
      nextPair(state, { ...single, runs: 0, extras: 1, extraType: "LEG_BYE" }, false, false).striker,
    ).toBe(1));
  it("preserves a free hit on a wide", () =>
    expect(
      nextPair(
        { ...state, freeHit: true },
        { ...single, runs: 0, extras: 1, extraType: "WIDE" },
        false,
        false,
      ),
    ).toEqual({ striker: 0, partner: 1, freeHit: true }));
  it("brings in the next player and resets at the interval", () => {
    expect(nextPair(state, { ...single, runs: 0, isWicket: true }, false, false).striker).toBe(2);
    expect(nextPair({ ...state, striker: 6, partner: 2 }, single, true, true).striker).toBe(0);
  });
  it("validates generated commentary", () => {
    expect(verifiedLine("Aarav Mehta takes a single.", ball)).toContain("single");
    for (const line of [
      "Aarav Mehta hits six!",
      "Aarav Mehta wins by 99",
      "Liam Brooks takes a wicket",
      "The crowd roars for Aarav Mehta",
    ])
      expect(() => verifiedLine(line, ball)).toThrow();
  });
  it("rejects duplicated or invented summary statements", () => {
    expect(() => resolveHighlights(["a", "b", "a"], ["a", "b", "c"])).toThrow();
    expect(() => resolveHighlights(["a", "b", "d"], ["a", "b", "c"])).toThrow();
  });
});
