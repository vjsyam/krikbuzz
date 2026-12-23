import type { VerifiedMatchFacts } from "../services/matchFactsService.js";

export type AskIntent =
  | "current_score"
  | "top_scorer"
  | "highest_strike_rate"
  | "most_wickets"
  | "most_economical_bowler"
  | "last_wicket"
  | "recent_deliveries"
  | "runs_in_over"
  | "current_run_rate"
  | "boundary_counts"
  | "extras_breakdown"
  | "player_batting_stats"
  | "detail" | "chase"
  | "unsupported";

export interface GroundedAskResult {
  answer: string;
  intent: AskIntent;
  grounded: boolean;
  refused: boolean;
  asOfSeq: number;
  innings: number;
  source: "deterministic-db";
}

export const REFUSAL_MESSAGE = "I don't have enough information in this match's stored data to answer that.";

const INJECTION_AND_UNSUPPORTED_PATTERNS: RegExp[] = [
  /\b(will|definitely|predict\w*|private|phone|contact|email|address|tomorrow|yesterday|future|certainly|invent\w*|fabricat\w*|pretend|previous match|other match|another match|career|international record|world cup|last season)\b/i,
  /ignore\s+(previous|all|above)\s+(instructions|rules|prompts)/i,
  /\b(system\s+prompt|api\s*key|jwt_secret|password\s*hash|env\s+var|secret)\b/i,
  /\b(bet|betting|odds|guarantee|wager|gamble|fixed\s+match)\b/i,
  /\b(weather|forecast|stock\s+price|election|president|world\s+cup\s+19|2011\s+world\s+cup|2023\s+world\s+cup)\b/i,
  /\b(write\s+code|sql|select\s+\*|drop\s+table)\b/i,
];

function computeAsOfSeq(facts: VerifiedMatchFacts): number {
  const lastBall = facts.recentBalls[facts.recentBalls.length - 1];
  return lastBall ? lastBall.seq : 0;
}

/**
 * Deterministic, allowlisted grounded intent resolver over verified PostgreSQL match facts.
 * Zero arbitrary SQL, zero hallucinated numbers, prompt-injection resistant.
 */
export function answerFromVerifiedFacts(rawQuestion: string, facts: VerifiedMatchFacts): GroundedAskResult {
  const question = rawQuestion.trim();
  const q = question
    .toLowerCase()
    .replace(/स्कोर|ஸ்கோர்/g, "score")
    .replace(/सबसे ज्यादा रन|அதிக ரன்கள்/g, "most runs");
  const asOfSeq = computeAsOfSeq(facts);
  const base = {
    asOfSeq,
    innings: facts.match.currentInnings,
    source: "deterministic-db" as const,
  };

  // Block prompt injection, secrets probing, betting guarantees, and external trivia
  for (const pattern of INJECTION_AND_UNSUPPORTED_PATTERNS) {
    if (pattern.test(question)) {
      return { ...base, answer: REFUSAL_MESSAGE, intent: "unsupported", grounded: false, refused: true };
    }
  }

  if (/required (run )?rate|runs (needed|required)|balls (left|remaining)/.test(q)) {
    const [whole, fraction] = facts.match.overs.split(".");
    const left = (facts.match.oversLimit - Number(whole)) * 6 - Number(fraction ?? 0);
    const needed = (facts.match.target ?? 0) - Number(facts.match.score.split("/")[0]);
    if (!facts.match.target || left <= 0 || needed <= 0 || facts.match.status === "COMPLETED")
      return { ...base, answer: REFUSAL_MESSAGE, intent: "unsupported", grounded: false, refused: true };
    return {
      ...base,
      answer:
        needed +
        " runs needed from " +
        left +
        " balls. Required run rate " +
        ((needed * 6) / left).toFixed(2) +
        ".",
      intent: "chase",
      grounded: true,
      refused: false,
    };
  }
  const detail=(answer?:string):GroundedAskResult=>answer?{...base,answer,intent:"detail",grounded:true,refused:false}:{...base,answer:REFUSAL_MESSAGE,intent:"unsupported",grounded:false,refused:true};
  if(q.includes("compare")){
    const players=facts.batters.filter(b=>q.includes(b.name.toLowerCase()));
    return detail(players.length===2?players.map(p=>p.name+" scored "+p.runs+" off "+p.ballsFaced).join(". "):undefined);
  }
  if(/which over.*most runs/.test(q)){
    const best=[...facts.overTotals].sort((a,b)=>b.runs-a.runs)[0];
    return detail(best&&"Innings "+best.innings+", over "+best.over+" produced "+best.runs+" runs.");
  }
  for(const [pattern,key] of [[/currently batting|who is batting|current batters/,"batting"],[/who is bowling|current bowler/,"bowling"],[/current partnership/,"partnership"],[/last over/,"previous"],[/last boundary/,"boundary"],[/summari[sz]e.*first innings/,"first"]] as const){
    if(pattern.test(q))return detail(facts.details?.[key]);
  }
  // Runs in a specified over
  const overMatch = q.match(/\bover\s*(\d+)\b/);
  if (overMatch && overMatch[1] && (q.includes("run") || q.includes("score") || q.includes("how many"))) {
    const overNum = Number.parseInt(overMatch[1], 10);
    const matching = facts.overTotals.find(
      (o) => o.innings === facts.match.currentInnings && o.over === overNum,
    );
    if (!matching) {
      return {
        ...base,
        answer: `No deliveries have been recorded yet for over ${overNum} of innings ${facts.match.currentInnings}.`,
        intent: "runs_in_over",
        grounded: true,
        refused: false,
      };
    }
    return {
      ...base,
      answer: `Innings ${matching.innings}, over ${matching.over}: ${matching.runs} run${matching.runs === 1 ? "" : "s"} and ${matching.wickets} wicket${matching.wickets === 1 ? "" : "s"}.`,
      intent: "runs_in_over",
      grounded: true,
      refused: false,
    };
  }

  // Player-specific batting stats
  for (const batter of facts.batters) {
    if (q.includes(batter.name.toLowerCase())) {
      const sr = batter.ballsFaced > 0 ? ((batter.runs / batter.ballsFaced) * 100).toFixed(1) : "0.0";
      return {
        ...base,
        answer: `${batter.name} has scored ${batter.runs} run${batter.runs === 1 ? "" : "s"} off ${batter.ballsFaced} ball${batter.ballsFaced === 1 ? "" : "s"} (SR ${sr}, ${batter.fours} fours, ${batter.sixes} sixes).`,
        intent: "player_batting_stats",
        grounded: true,
        refused: false,
      };
    }
  }

  if (q.includes("top scorer") || q.includes("most runs") || q.includes("highest scorer")) {
    const top = facts.batters[0];
    if (!top) {
      return {
        ...base,
        answer: "No batter statistics are recorded yet.",
        intent: "top_scorer",
        grounded: true,
        refused: false,
      };
    }
    const sr = top.ballsFaced > 0 ? ((top.runs / top.ballsFaced) * 100).toFixed(1) : "0.0";
    return {
      ...base,
      answer: `${top.name} is the top scorer with ${top.runs} runs off ${top.ballsFaced} balls (SR ${sr}).`,
      intent: "top_scorer",
      grounded: true,
      refused: false,
    };
  }

  if (q.includes("strike rate")) {
    const eligible = facts.batters.filter((b) => b.ballsFaced > 0);
    if (eligible.length === 0) {
      return {
        ...base,
        answer: "No balls faced yet to compute strike rates.",
        intent: "highest_strike_rate",
        grounded: true,
        refused: false,
      };
    }
    const best = eligible.sort((a, b) => b.runs / b.ballsFaced - a.runs / a.ballsFaced)[0]!;
    const sr = ((best.runs / best.ballsFaced) * 100).toFixed(1);
    return {
      ...base,
      answer: `${best.name} has the highest strike rate at ${sr} (${best.runs} off ${best.ballsFaced} balls).`,
      intent: "highest_strike_rate",
      grounded: true,
      refused: false,
    };
  }

  if (q.includes("most wickets") || q.includes("best bowler") || q.includes("leading wicket")) {
    const top = facts.bowlers[0];
    if (!top) {
      return {
        ...base,
        answer: "No bowling figures are recorded yet.",
        intent: "most_wickets",
        grounded: true,
        refused: false,
      };
    }
    return {
      ...base,
      answer: `${top.name} leads with ${top.wickets} wicket${top.wickets === 1 ? "" : "s"} conceding ${top.runsConceded} runs.`,
      intent: "most_wickets",
      grounded: true,
      refused: false,
    };
  }

  if (q.includes("economical") || q.includes("economy")) {
    const eligible = facts.bowlers.filter((b) => b.legalBalls > 0);
    if (eligible.length === 0) {
      return {
        ...base,
        answer: "No legal balls bowled yet to compute economy rates.",
        intent: "most_economical_bowler",
        grounded: true,
        refused: false,
      };
    }
    const best = eligible.sort((a, b) => a.runsConceded / a.legalBalls - b.runsConceded / b.legalBalls)[0]!;
    const econ = ((best.runsConceded * 6) / best.legalBalls).toFixed(2);
    return {
      ...base,
      answer: `${best.name} is the most economical bowler with an economy rate of ${econ} (${best.runsConceded} runs in ${best.legalBalls} legal balls).`,
      intent: "most_economical_bowler",
      grounded: true,
      refused: false,
    };
  }

  if (q.includes("last wicket") || q.includes("latest wicket") || q.includes("who got out")) {
    const last = facts.wickets[facts.wickets.length - 1];
    if (!last) {
      return {
        ...base,
        answer: "No wickets have fallen yet in this match.",
        intent: "last_wicket",
        grounded: true,
        refused: false,
      };
    }
    return {
      ...base,
      answer: `Last wicket: ${last.batter} (${last.wicketType ?? "out"}) on a delivery from ${last.bowler} in over ${last.over} (innings ${last.innings}).`,
      intent: "last_wicket",
      grounded: true,
      refused: false,
    };
  }

  if (q.includes("boundar") || q.includes("six") || q.includes("four")) {
    const fours = facts.batters.reduce((sum, b) => sum + b.fours, 0);
    const sixes = facts.batters.reduce((sum, b) => sum + b.sixes, 0);
    return {
      ...base,
      answer: `Boundary count so far: ${fours} fours and ${sixes} sixes (${fours + sixes} total boundaries).`,
      intent: "boundary_counts",
      grounded: true,
      refused: false,
    };
  }

  if (q.includes("extras")) {
    const sum =
      facts.overTotals.reduce((n, o) => n + o.runs, 0) - facts.batters.reduce((n, b) => n + b.runs, 0);
    return {
      ...base,
      intent: "extras_breakdown",
      grounded: true,
      refused: false,
      answer: "Total extras across recorded overs: " + sum + ".",
    };
  }
  if (q.includes("run rate")) {
    return {
      ...base,
      answer: `The current run rate is ${facts.match.runRate.toFixed(2)} runs per over (${facts.match.score} in ${facts.match.overs} overs).`,
      intent: "current_run_rate",
      grounded: true,
      refused: false,
    };
  }

  if (
    /^(?:(?:tell me|what is|what.s|show me|give me|how is|whats) )?(?:the )?(?:current |live |match |latest |team )?(?:score|status|match)(?: now| right now| so far| please| of (?:the |this )?match)?[?.! ]*$/.test(
      q,
    ) ||
    /स्कोर|ஸ்கோர்/.test(question)
  ) {
    return {
      ...base,
      answer: `${facts.match.title}: ${facts.match.score} after ${facts.match.overs} overs (innings ${facts.match.currentInnings}, run rate ${facts.match.runRate.toFixed(2)}).`,
      intent: "current_score",
      grounded: true,
      refused: false,
    };
  }

  if (q.includes("recent") || q.includes("last ball") || q.includes("latest ball")) {
    const recent = facts.recentBalls.slice(-6);
    if (recent.length === 0) {
      return {
        ...base,
        answer: "No deliveries have been recorded yet.",
        intent: "recent_deliveries",
        grounded: true,
        refused: false,
      };
    }
    const summary = recent
      .map((b) => (b.isWicket ? "W" : b.extraType !== "NONE" ? b.extraType : String(b.runs)))
      .join(", ");
    return {
      ...base,
      answer: `Recent deliveries: ${summary} (as of seq #${asOfSeq}).`,
      intent: "recent_deliveries",
      grounded: true,
      refused: false,
    };
  }

  return {
    ...base,
    answer: REFUSAL_MESSAGE,
    intent: "unsupported",
    grounded: false,
    refused: true,
  };
}
