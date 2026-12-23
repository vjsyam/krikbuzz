import { describe, expect, it } from "vitest";
import { getBucketForRuns, scorePrediction } from "./predictions.js";

describe("prediction scoring rules (complete 3x3 matrix)", () => {
  it("maps runs (including extras) to exact buckets at boundaries", () => {
    expect(getBucketForRuns(0)).toBe("0-5");
    expect(getBucketForRuns(5)).toBe("0-5");
    expect(getBucketForRuns(6)).toBe("6-10");
    expect(getBucketForRuns(10)).toBe("6-10");
    expect(getBucketForRuns(11)).toBe("11+");
    expect(getBucketForRuns(36)).toBe("11+");
  });

  it("scores every cell of the 3x3 prediction matrix accurately", () => {
    // Actual 0-5 (e.g. 4)
    expect(scorePrediction("0-5", 4).points).toBe(10);
    expect(scorePrediction("6-10", 4).points).toBe(3);
    expect(scorePrediction("11+", 4).points).toBe(0);

    // Actual 6-10 (e.g. 8)
    expect(scorePrediction("0-5", 8).points).toBe(3);
    expect(scorePrediction("6-10", 8).points).toBe(10);
    expect(scorePrediction("11+", 8).points).toBe(3);

    // Actual 11+ (e.g. 14)
    expect(scorePrediction("0-5", 14).points).toBe(0);
    expect(scorePrediction("6-10", 14).points).toBe(3);
    expect(scorePrediction("11+", 14).points).toBe(10);
  });
});
