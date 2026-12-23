export type ExtraType = "NONE" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";

export type PredictionBucketValue = "0-5" | "6-10" | "11+";

export interface DeliveryInput {
  batterRuns: number;
  extras: number;
  extrasType: ExtraType;
  isWicket: boolean;
  dismissalType?: string | null;
  batter: string;
  nonStriker: string;
  bowler: string;
}

export interface InningsSnapshot {
  inningsNumber: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversLimit: number;
  target: number | null;
}

export interface DeliveryOutcome {
  inningsNumber: number;
  overNumber: number;
  deliveryNumber: number;
  legalBallIndex: number;
  isLegal: boolean;
  totalRuns: number;
  postRuns: number;
  postWickets: number;
  postLegalBalls: number;
  oversFormatted: string;
  runRate: number;
  isFirstBallOfOver: boolean;
  overCompleted: boolean;
  inningsCompleted: boolean;
  targetChased: boolean;
  rotateStrike: boolean;
  description: string;
}

export function isLegalDelivery(extrasType: ExtraType): boolean {
  return extrasType !== "WIDE" && extrasType !== "NO_BALL";
}

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((totalRuns * 6) / legalBalls).toFixed(2));
}

export function getBucketForRuns(runsInOver: number): PredictionBucketValue {
  if (runsInOver <= 5) return "0-5";
  if (runsInOver <= 10) return "6-10";
  return "11+";
}

export function scoreOverPrediction(
  predicted: PredictionBucketValue,
  actualRunsInOver: number
): {
  actualBucket: PredictionBucketValue;
  points: 0 | 3 | 10;
  outcome: "EXACT" | "ADJACENT" | "MISS";
} {
  const order: readonly PredictionBucketValue[] = ["0-5", "6-10", "11+"];
  const actualBucket = getBucketForRuns(actualRunsInOver);
  const distance = Math.abs(order.indexOf(predicted) - order.indexOf(actualBucket));
  if (distance === 0) return { actualBucket, points: 10, outcome: "EXACT" };
  if (distance === 1) return { actualBucket, points: 3, outcome: "ADJACENT" };
  return { actualBucket, points: 0, outcome: "MISS" };
}

/**
 * Pure deterministic factual description of a single delivery.
 * Contains zero speculation or fabricated details.
 */
export function buildFactualDescription(params: {
  bowler: string;
  batter: string;
  batterRuns: number;
  extras: number;
  extrasType: ExtraType;
  isWicket: boolean;
  dismissalType?: string | null;
}): string {
  const prefix = `${params.bowler} to ${params.batter}`;
  if (params.isWicket) {
    const how = params.dismissalType ?? "out";
    return `${prefix}, WICKET (${how})!`;
  }
  if (params.extrasType === "WIDE") {
    return `${prefix}, wide ball (+${params.extras} extra).`;
  }
  if (params.extrasType === "NO_BALL") {
    return `${prefix}, no ball (+${params.extras} extra, ${params.batterRuns} off bat).`;
  }
  if (params.extrasType === "BYE" || params.extrasType === "LEG_BYE") {
    const label = params.extrasType === "BYE" ? "bye" : "leg bye";
    return `${prefix}, ${params.extras} ${label}${params.extras === 1 ? "" : "s"}.`;
  }
  if (params.batterRuns === 0) return `${prefix}, dot ball.`;
  if (params.batterRuns === 4) return `${prefix}, FOUR runs.`;
  if (params.batterRuns === 6) return `${prefix}, SIX runs.`;
  return `${prefix}, ${params.batterRuns} run${params.batterRuns === 1 ? "" : "s"}.`;
}

/**
 * Pure deterministic state transition for a single cricket delivery.
 */
export function applyDelivery(
  snapshot: InningsSnapshot,
  delivery: DeliveryInput,
  previousDeliveriesInCurrentOver = 0
): DeliveryOutcome {
  const isLegal = isLegalDelivery(delivery.extrasType);
  const safePrevLegal = Math.max(0, snapshot.legalBalls);
  const postLegalBalls = safePrevLegal + (isLegal ? 1 : 0);

  const overNumber = Math.floor(safePrevLegal / 6) + 1;
  const deliveryNumber = previousDeliveriesInCurrentOver + 1;
  const legalBallIndex = isLegal ? (safePrevLegal % 6) + 1 : safePrevLegal % 6;
  const isFirstBallOfOver = previousDeliveriesInCurrentOver === 0 && safePrevLegal % 6 === 0;

  const batterRuns = Math.max(0, delivery.batterRuns);
  const extras = Math.max(0, delivery.extras);
  const totalRuns = batterRuns + extras;
  const postRuns = snapshot.runs + totalRuns;
  const postWickets = Math.min(10, snapshot.wickets + (delivery.isWicket ? 1 : 0));

  const overCompleted = isLegal && postLegalBalls > 0 && postLegalBalls % 6 === 0;
  const targetChased = snapshot.target !== null && postRuns >= snapshot.target;
  const inningsCompleted =
    targetChased || postWickets >= 10 || postLegalBalls >= snapshot.oversLimit * 6;

  // Strike rotates on odd runs completed, and again at the end of an over
  const oddRun = (batterRuns + (delivery.extrasType === "BYE" || delivery.extrasType === "LEG_BYE" ? extras : 0)) % 2 === 1;
  const rotateStrike = oddRun !== overCompleted;

  return {
    inningsNumber: snapshot.inningsNumber,
    overNumber,
    deliveryNumber,
    legalBallIndex,
    isLegal,
    totalRuns,
    postRuns,
    postWickets,
    postLegalBalls,
    oversFormatted: formatOvers(postLegalBalls),
    runRate: calculateRunRate(postRuns, postLegalBalls),
    isFirstBallOfOver,
    overCompleted,
    inningsCompleted,
    targetChased,
    rotateStrike,
    description: buildFactualDescription(delivery),
  };
}
