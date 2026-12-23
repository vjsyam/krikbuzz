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
  details?:Record<string,string>;
  overTotals: Array<{ innings: number; over: number; runs: number; wickets: number }>;
  batters: Array<{ name: string; runs: number; ballsFaced: number; fours: number; sixes: number }>;
  bowlers: Array<{ name: string; runsConceded: number; wickets: number; legalBalls: number }>;
  wickets: Array<{
    seq: number;
    innings: number;
    over: number;
    ballInOver: number;
    batter: string;
    bowler: string;
    wicketType: string | null;
  }>;
  recentBalls: Array<{
    seq: number;
    innings: number;
    over: number;
    ballInOver: number;
    runs: number;
    extras: number;
    extraType: string;
    isWicket: boolean;
    batter: string;
    bowler: string;
  }>;
}

export async function buildVerifiedMatchFacts(
  matchId: string,
  inningsFilter?: number,
  cycle?: number,
): Promise<VerifiedMatchFacts> {
  const { match, balls } = await prisma.$transaction(
    async (tx) => {
      const active = await tx.match.findUnique({ where: { id: matchId } });
      if (!active) throw new HttpError(404, "Match not found", "MATCH_NOT_FOUND");
      const match =
        cycle && cycle !== active.cycle
          ? ((
              await tx.matchCycle.findUniqueOrThrow({
                where: { matchId_cycle: { matchId, cycle } },
              })
            ).score as unknown as typeof active)
          : active;
      const balls = await tx.ball.findMany({
        where: { matchId, cycle: match.cycle, innings: inningsFilter },
        orderBy: { seq: "asc" },
      });
      return { match, balls };
    },
    { isolationLevel: "RepeatableRead" },
  );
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
    if (b.isWicket && !/^run[ _]out$/i.test(b.wicketType ?? "")) bowler.wickets += 1;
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

  const details:Record<string,string>={};
  const active=balls.filter(b=>b.innings===match.currentInnings);
  const squads=match.squads as string[][]|null;
  if(match.status!=="COMPLETED"&&squads){
    const bat=squads[match.currentInnings-1];
    if(bat)details.batting=bat[match.striker]+" and "+bat[match.partner];
    const bowler=squads[2-match.currentInnings]?.[6+Math.floor(match.legalBalls/6)%5];
    if(bowler)details.bowling=bowler;
    const stand=active.filter(b=>b.seq>(wickets.at(-1)?.seq??0));
    details.partnership=stand.reduce((s,b)=>s+b.runs+b.extras,0)+" runs from "+stand.filter(b=>b.isLegal).length+" legal balls";
  }
  const first=balls.filter(b=>b.innings===1).at(-1);
  if(first)details.first=first.totalRuns+"/"+first.totalWickets+" in "+formatOvers(first.legalBalls)+" overs";
  const boundary=balls.filter(b=>b.runs===4||b.runs===6).at(-1);
  if(boundary)details.boundary=boundary.batter+" hit "+boundary.runs+" off "+boundary.bowler+" at delivery #"+boundary.seq;
  const complete=balls.filter(b=>b.isLegal&&b.legalBalls%6===0).at(-1);
  const previous=complete&&overMap.get(complete.innings+"-"+complete.over);
  if(previous)details.previous="Innings "+previous.innings+", over "+previous.over+" produced "+previous.runs+" runs and "+previous.wickets+" wickets";
  const last = inningsFilter ? balls.at(-1) : undefined;
  const runs = last?.totalRuns ?? match.totalRuns;
  const legal = last?.legalBalls ?? match.legalBalls;
  return {
    match: {
      id: match.id,
      title: match.title,
      teamA: match.teamA,
      teamB: match.teamB,
      venue: match.venue,
      oversLimit: match.oversLimit,
      status: match.status,
      currentInnings: inningsFilter ?? match.currentInnings,
      score: `${runs}/${last?.totalWickets ?? match.totalWickets}`,
      overs: formatOvers(legal),
      runRate: calculateRunRate(runs, legal),
      target: inningsFilter === 1 ? null : match.target,
      totalBallsRecorded: balls.length,
    },
    details, overTotals: Array.from(overMap.values()),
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
