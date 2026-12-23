import { formatOvers, calculateRunRate } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../middleware/errorHandler.js";

export interface VerifiedMatchFacts {
  match: {
    id: string;
    title: string;
    teamA: string;
    teamB: string;
    venue: string;
    oversLimit: number;
    status: string;
    currentInnings: number;
    score: string;
    overs: string;
    runRate: number;
    target: number | null;
    totalBallsRecorded: number;
  };
  overTotals: Array<{ innings: number; over: number; runs: number; wickets: number }>;
  batters: Array<{ name: string; runs: number; ballsFaced: number; fours: number; sixes: number }>;
  bowlers: Array<{ name: string; runsConceded: number; wickets: number; legalBalls: number }>;
  wickets: Array<{ seq: number; innings: number; over: number; ballInOver: number; batter: string; bowler: string; wicketType: string | null }>;
  recentBalls: Array<{ seq: number; innings: number; over: number; ballInOver: number; runs: number; extras: number; extraType: string; isWicket: boolean; batter: string; bowler: string }>;
}

export async function buildVerifiedMatchFacts(
  matchId: string,
  inningsFilter?: number
): Promise<VerifiedMatchFacts> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      ...(inningsFilter !== undefined ? { innings: inningsFilter } : {}),
    },
    orderBy: { seq: "asc" },
  });

  const overMap = new Map<string, { innings: number; over: number; runs: number; wickets: number }>();
  const batterMap = new Map<
    string,
    { name: string; runs: number; ballsFaced: number; fours: number; sixes: number }
  >();
  const bowlerMap = new Map<
    string,
    { name: string; runsConceded: number; wickets: number; legalBalls: number }
  >();
  const wickets: VerifiedMatchFacts["wickets"] = [];

  for (const b of balls) {
    const overKey = `${b.innings}-${b.over}`;
    const overEntry = overMap.get(overKey) ?? {
      innings: b.innings,
      over: b.over,
      runs: 0,
      wickets: 0,
    };
    overEntry.runs += b.runs + b.extras;
    if (b.isWicket) overEntry.wickets += 1;
    overMap.set(overKey, overEntry);

    const batter = batterMap.get(b.batter) ?? {
      name: b.batter,
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
    };
    batter.runs += b.runs;
    if (b.extraType !== "WIDE") batter.ballsFaced += 1;
    if (b.runs === 4) batter.fours += 1;
    if (b.runs === 6) batter.sixes += 1;
    batterMap.set(b.batter, batter);

    const bowler = bowlerMap.get(b.bowler) ?? {
      name: b.bowler,
      runsConceded: 0,
      wickets: 0,
      legalBalls: 0,
    };
    if (b.extraType !== "BYE" && b.extraType !== "LEG_BYE") {
      bowler.runsConceded += b.runs + b.extras;
    }
    if (b.isLegal) bowler.legalBalls += 1;
    if (b.isWicket) bowler.wickets += 1;
    bowlerMap.set(b.bowler, bowler);

    if (b.isWicket) {
      wickets.push({
        seq: b.seq,
        innings: b.innings,
        over: b.over,
        ballInOver: b.ballInOver,
        batter: b.batter,
        bowler: b.bowler,
        wicketType: b.wicketType,
      });
    }
  }

  return {
    match: {
      id: match.id,
      title: match.title,
      teamA: match.teamA,
      teamB: match.teamB,
      venue: match.venue,
      oversLimit: match.oversLimit,
      status: match.status,
      currentInnings: match.currentInnings,
      score: `${match.totalRuns}/${match.totalWickets}`,
      overs: formatOvers(match.legalBalls),
      runRate: calculateRunRate(match.totalRuns, match.legalBalls),
      target: match.target,
      totalBallsRecorded: balls.length,
    },
    overTotals: Array.from(overMap.values()),
    batters: Array.from(batterMap.values()).sort((a, b) => b.runs - a.runs),
    bowlers: Array.from(bowlerMap.values()).sort((a, b) => b.wickets - a.wickets),
    wickets,
    recentBalls: balls.slice(-12).map((b) => ({
      seq: b.seq,
      innings: b.innings,
      over: b.over,
      ballInOver: b.ballInOver,
      runs: b.runs,
      extras: b.extras,
      extraType: b.extraType,
      isWicket: b.isWicket,
      batter: b.batter,
      bowler: b.bowler,
    })),
  };
}
