import { describe, expect, it } from "vitest";
import { getBucketForRuns, scorePrediction } from "./predictions.js";

describe("prediction scoring rules", () => {
  it("maps runs to exact buckets", () => {
    expect(getBucketForRuns(0)).toBe("0-5");
    expect(getBucketForRuns(5)).toBe("0-5");
    expect(getBucketForRuns(6)).toBe("6-10");
    expect(getBucketForRuns(10)).toBe("6-10");
    expect(getBucketForRuns(11)).toBe("11+");
    expect(getBucketForRuns(24)).toBe("11+");
  });

  it("awards 10 for exact, 3 for adjacent, 0 otherwise", () => {
    expect(scorePrediction("6-10", 8)).toEqual({
      actualBucket: "6-10",
      points: 10,
      outcome: "EXACT",
    });
    expect(scorePrediction("0-5", 7)).toEqual({
      actualBucket: "6-10",
      points: 3,
      outcome: "ADJACENT",
    });
    expect(scorePrediction("11+", 9)).toEqual({
      actualBucket: "6-10",
      points: 3,
      outcome: "ADJACENT",
    });
    expect(scorePrediction("0-5", 14)).toEqual({
      actualBucket: "11+",
      points: 0,
      outcome: "MISS",
    });
    expect(scorePrediction("11+", 3)).toEqual({
      actualBucket: "0-5",
      points: 0,
      outcome: "MISS",
    });
  });
});
