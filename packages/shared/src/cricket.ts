export type ExtraType = "NONE" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";

export interface BallInput {
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
}

export interface MatchScoreSnapshot {
  innings: number;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  oversLimit: number;
  target?: number | null;
}

export interface ComputedBallStats {
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  oversFormatted: string;
  runRate: number;
  overCompleted: boolean;
  inningsCompleted: boolean;
  isFirstBallOfOver: boolean;
}

/**
 * In cricket, wides and no-balls do not count as legal deliveries.
 */
export function isLegalDelivery(extraType: ExtraType): boolean {
  return extraType !== "WIDE" && extraType !== "NO_BALL";
}

/**
 * Formats total legal balls as cricket overs string (e.g. 14 -> "2.2", 12 -> "2.0").
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

/**
 * Computes run rate (runs per over) rounded to 2 decimal places.
 */
export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) {
    return 0;
  }
  const rate = (totalRuns * 6) / legalBalls;
  return Number(rate.toFixed(2));
}

/**
 * Computes cumulative totals and over/ball coordinates for the next delivery.
 * Overs are 1-indexed for display and prediction matching (over 1 = balls 1..6).
 */
export function computeNextBallStats(snapshot: MatchScoreSnapshot, ball: BallInput): ComputedBallStats {
  const isLegal = isLegalDelivery(ball.extraType);
  const previousLegalBalls = Math.max(0, snapshot.legalBalls);
  const nextLegalBalls = previousLegalBalls + (isLegal ? 1 : 0);

  const over = Math.floor(previousLegalBalls / 6) + 1;
  const ballInOver = (previousLegalBalls % 6) + (isLegal ? 1 : 0);
  const isFirstBallOfOver = previousLegalBalls % 6 === 0;

  const totalRuns = snapshot.totalRuns + Math.max(0, ball.runs) + Math.max(0, ball.extras);
  const totalWickets = Math.min(10, snapshot.totalWickets + (ball.isWicket ? 1 : 0));

  const overCompleted = isLegal && nextLegalBalls > 0 && nextLegalBalls % 6 === 0;
  const maxLegalBalls = snapshot.oversLimit * 6;
  const inningsCompleted =
    totalWickets >= 10 ||
    nextLegalBalls >= maxLegalBalls ||
    (snapshot.innings === 2 && snapshot.target != null && totalRuns >= snapshot.target);

  return {
    innings: snapshot.innings,
    over,
    ballInOver,
    isLegal,
    totalRuns,
    totalWickets,
    legalBalls: nextLegalBalls,
    oversFormatted: formatOvers(nextLegalBalls),
    runRate: calculateRunRate(totalRuns, nextLegalBalls),
    overCompleted,
    inningsCompleted,
    isFirstBallOfOver,
  };
}
