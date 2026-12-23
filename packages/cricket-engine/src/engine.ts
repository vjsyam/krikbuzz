export type ExtraType = "NONE" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";

export type DismissalType = "bowled" | "caught" | "lbw" | "run_out";

export type PredictionBucketValue = "0-5" | "6-10" | "11+";

export interface DeliveryInput {
  batterRuns: number;
  extras: number;
  extrasType: ExtraType;
  isWicket: boolean;
  dismissalType?: DismissalType | null;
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
  freeHitActive?: boolean;
}

export interface ChaseMetrics {
  target: number;
  runsRequired: number;
  ballsRemaining: number;
  requiredRunRate: number;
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
  nextFreeHitActive: boolean;
  isFirstBallOfOver: boolean;
  overCompleted: boolean;
  inningsCompleted: boolean;
  targetChased: boolean;
  rotateStrike: boolean;
  effectiveWicket: boolean;
  effectiveDismissalType: DismissalType | null;
  description: string;
}

export function isLegalDelivery(extrasType: ExtraType): boolean {
  return extrasType !== "WIDE" && extrasType !== "NO_BALL";
}

/**
 * Formats legal balls as cricket overs (e.g. 17 -> "2.5", never "2.83").
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

/**
 * Calculates run rate: runs / (legalBalls / 6).
 * Returns 0 when legalBalls is 0 (never Infinity or NaN).
 */
export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0 || !Number.isFinite(legalBalls)) return 0;
  return Number(((Math.max(0, totalRuns) * 6) / legalBalls).toFixed(2));
}

/**
 * Computes chase metrics safely (never Infinity or NaN).
 */
export function calculateChaseMetrics(params: {
  target: number;
  currentRuns: number;
  legalBalls: number;
  oversLimit: number;
}): ChaseMetrics {
  const totalBalls = Math.max(0, params.oversLimit * 6);
  const runsRequired = Math.max(0, params.target - params.currentRuns);
  const ballsRemaining = Math.max(0, totalBalls - params.legalBalls);
  const requiredRunRate =
    runsRequired === 0 ? 0 : ballsRemaining === 0 ? 0 : calculateRunRate(runsRequired, ballsRemaining);

  return {
    target: params.target,
    runsRequired,
    ballsRemaining,
    requiredRunRate,
  };
}

/**
 * Determines whether a dismissal is allowed under T20 rules.
 * On a no-ball or free hit, only run_out is valid.
 */
export function isDismissalAllowed(
  dismissalType: DismissalType | null | undefined,
  extrasType: ExtraType,
  freeHitActive: boolean
): boolean {
  if (!dismissalType) return false;
  if (extrasType === "NO_BALL" || freeHitActive) {
    return dismissalType === "run_out";
  }
  return true;
}

/**
 * Selects the next valid T20 bowler enforcing:
 * - No consecutive overs by the same bowler
 * - Maximum 4 overs (24 legal balls) per bowler
 */
export function selectNextBowler(params: {
  bowlers: string[];
  oversBowledByBowler: Record<string, number>;
  previousBowler: string | null;
  maxOversPerBowler?: number;
}): string {
  const maxOvers = params.maxOversPerBowler ?? 4;
  if (params.bowlers.length === 0) return "Bowler";

  const eligible = params.bowlers.filter((name) => {
    const overs = params.oversBowledByBowler[name] ?? 0;
    return name !== params.previousBowler && overs < maxOvers;
  });

  if (eligible.length > 0) {
    // Pick eligible bowler with fewest overs bowled so far
    return eligible.sort(
      (a, b) => (params.oversBowledByBowler[a] ?? 0) - (params.oversBowledByBowler[b] ?? 0)
    )[0]!;
  }

  // Fallback if squad constraint is tight
  const nonConsecutive = params.bowlers.find((b) => b !== params.previousBowler);
  return nonConsecutive ?? params.bowlers[0]!;
}

/**
 * Determines match result including Tie.
 */
export function determineMatchResult(params: {
  teamAName: string;
  teamBName: string;
  innings1Runs: number;
  innings2Runs: number;
  innings2Wickets: number;
}): string {
  if (params.innings2Runs > params.innings1Runs) {
    const wicketsLeft = Math.max(0, 10 - params.innings2Wickets);
    return `${params.teamBName} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`;
  }
  if (params.innings1Runs > params.innings2Runs) {
    const margin = params.innings1Runs - params.innings2Runs;
    return `${params.teamAName} won by ${margin} run${margin === 1 ? "" : "s"}`;
  }
  return "Match tied";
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
 * Deterministic seeded PRNG (Mulberry32) for reproducible tests and simulation.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure deterministic factual description of a single delivery.
 */
export function buildFactualDescription(params: {
  bowler: string;
  batter: string;
  batterRuns: number;
  extras: number;
  extrasType: ExtraType;
  isWicket: boolean;
  dismissalType?: string | null;
  wasFreeHit?: boolean;
}): string {
  const prefix = `${params.bowler} to ${params.batter}`;
  const freeHitTag = params.wasFreeHit ? " [FREE HIT]" : "";
  if (params.isWicket) {
    const how = params.dismissalType ?? "out";
    return `${prefix}${freeHitTag}, WICKET (${how})!`;
  }
  if (params.extrasType === "WIDE") {
    return `${prefix}${freeHitTag}, wide ball (+${params.extras} extra).`;
  }
  if (params.extrasType === "NO_BALL") {
    return `${prefix}, no ball (+${params.extras} extra, ${params.batterRuns} off bat) — free hit next!`;
  }
  if (params.extrasType === "BYE" || params.extrasType === "LEG_BYE") {
    const label = params.extrasType === "BYE" ? "bye" : "leg bye";
    return `${prefix}${freeHitTag}, ${params.extras} ${label}${params.extras === 1 ? "" : "s"}.`;
  }
  if (params.batterRuns === 0) return `${prefix}${freeHitTag}, dot ball.`;
  if (params.batterRuns === 4) return `${prefix}${freeHitTag}, FOUR runs.`;
  if (params.batterRuns === 6) return `${prefix}${freeHitTag}, SIX runs.`;
  return `${prefix}${freeHitTag}, ${params.batterRuns} run${params.batterRuns === 1 ? "" : "s"}.`;
}

/**
 * Pure deterministic state transition for a single cricket delivery.
 */
export function applyDelivery(
  snapshot: InningsSnapshot,
  delivery: DeliveryInput,
  previousDeliveriesInCurrentOver = 0
): DeliveryOutcome {
  const wasFreeHit = Boolean(snapshot.freeHitActive);
  const isLegal = isLegalDelivery(delivery.extrasType);
  const safePrevLegal = Math.max(0, snapshot.legalBalls);
  const postLegalBalls = safePrevLegal + (isLegal ? 1 : 0);

  const overNumber = Math.floor(safePrevLegal / 6) + 1;
  const deliveryNumber = previousDeliveriesInCurrentOver + 1;
  const legalBallIndex = isLegal ? (safePrevLegal % 6) + 1 : safePrevLegal % 6;
  const isFirstBallOfOver = previousDeliveriesInCurrentOver === 0 && safePrevLegal % 6 === 0;

  // Enforce no-ball / free-hit dismissal rules
  const dismissalAllowed =
    delivery.isWicket &&
    isDismissalAllowed(delivery.dismissalType ?? "caught", delivery.extrasType, wasFreeHit);
  const effectiveWicket = delivery.isWicket && dismissalAllowed;
  const effectiveDismissalType = effectiveWicket ? (delivery.dismissalType ?? "caught") : null;

  const batterRuns = Math.max(0, delivery.batterRuns);
  const extras = Math.max(0, delivery.extras);
  const totalRuns = batterRuns + extras;
  const postRuns = snapshot.runs + totalRuns;
  const postWickets = Math.min(10, snapshot.wickets + (effectiveWicket ? 1 : 0));

  const overCompleted = isLegal && postLegalBalls > 0 && postLegalBalls % 6 === 0;
  const targetChased = snapshot.target !== null && postRuns >= snapshot.target;
  const inningsCompleted =
    targetChased || postWickets >= 10 || postLegalBalls >= snapshot.oversLimit * 6;

  // Free hit persists across wides/no-balls, activates on NO_BALL, clears after legal ball
  const nextFreeHitActive =
    delivery.extrasType === "NO_BALL" ? true : isLegal ? false : wasFreeHit;

  const runsForStrike =
    batterRuns +
    (delivery.extrasType === "BYE" || delivery.extrasType === "LEG_BYE" ? extras : 0);
  const oddRun = runsForStrike % 2 === 1;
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
    nextFreeHitActive,
    isFirstBallOfOver,
    overCompleted,
    inningsCompleted,
    targetChased,
    rotateStrike,
    effectiveWicket,
    effectiveDismissalType,
    description: buildFactualDescription({
      ...delivery,
      isWicket: effectiveWicket,
      dismissalType: effectiveDismissalType,
      wasFreeHit,
    }),
  };
}
