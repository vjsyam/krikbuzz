import { z } from "zod";

export const PREDICTION_BUCKETS = ["0-5", "6-10", "11+"] as const;
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number];

export const PredictionBucketSchema = z.enum(PREDICTION_BUCKETS);

export function getBucketForRuns(runsInOver: number): PredictionBucket {
  if (runsInOver <= 5) return "0-5";
  if (runsInOver <= 10) return "6-10";
  return "11+";
}

/**
 * Scoring rules (M4):
 * - 10 points for exact bucket
 * - 3 points for adjacent bucket
 * - 0 points otherwise
 */
export function scorePrediction(
  predicted: PredictionBucket,
  actualRunsInOver: number
): {
  actualBucket: PredictionBucket;
  points: 0 | 3 | 10;
  outcome: "EXACT" | "ADJACENT" | "MISS";
} {
  const actualBucket = getBucketForRuns(actualRunsInOver);
  const predictedIndex = PREDICTION_BUCKETS.indexOf(predicted);
  const actualIndex = PREDICTION_BUCKETS.indexOf(actualBucket);
  const distance = Math.abs(predictedIndex - actualIndex);

  if (distance === 0) {
    return { actualBucket, points: 10, outcome: "EXACT" };
  }
  if (distance === 1) {
    return { actualBucket, points: 3, outcome: "ADJACENT" };
  }
  return { actualBucket, points: 0, outcome: "MISS" };
}
