import type { BallFactInput } from "./provider.js";
import type { VerifiedMatchFacts } from "../services/matchFactsService.js";

export function commentaryFacts(b: BallFactInput) {
  const { batter, bowler, runs, extras, extraType, isWicket, wicketType, totalRuns, totalWickets, overs } = b;
  return {
    batter,
    bowler,
    runs,
    extras,
    extraType,
    isWicket,
    wicketType,
    score: totalRuns + "/" + totalWickets,
    overs,
  };
}

// Reject unsupported numbers, delivery outcomes and unrecorded colour before persistence.
export function verifiedLine(raw: string, b: BallFactInput) {
  const line = raw.replace(/\s+/g, " ").trim();
  const clean = line.replaceAll(b.batter, "").replaceAll(b.bowler, "");
  const numbers = clean.match(/\d+(?:[./]\d+)?/g) ?? [];
  const allowed = [b.runs, b.extras, b.runs + b.extras, b.overs, b.totalRuns + "/" + b.totalWickets].map(
    String,
  );
  if (
    !line ||
    line.split(" ").length > 24 ||
    line.length > 200 ||
    !(line.includes(b.batter) || line.includes(b.bowler)) ||
    numbers.some((n) => !allowed.includes(n)) ||
    /\b(crowd|fans|stadium|mph|kph|km|record|thrill|nerves|cover|midwicket|mid-off|mid-on|slip|rope|drive|pull|cut|sweep|flick|loft|yorker|bouncer|spin|pace|fine leg|square leg|long on|long off|dive|smile|cheer|historic|fifty|century)\w*\b/i.test(
      clean,
    ) ||
    (!b.isWicket && /\b(out|gone|dismiss\w*|wicket|caught|lbw|bowled)\b/i.test(clean)) ||
    (b.isWicket && !/\b(out|gone|dismiss\w*|wicket|caught|lbw|bowled)\b/i.test(clean)) ||
    (b.runs !== 6 && /\bsix\b/i.test(clean)) ||
    (b.runs !== 4 && /\bfour\b/i.test(clean)) ||
    (b.runs < 4 && /\bboundary\b/i.test(clean)) ||
    (b.runs + b.extras !== 0 && /\bdot\b/i.test(clean)) ||
    (b.extraType !== "WIDE" && /\bwide\b/i.test(clean)) ||
    (b.extraType !== "NO_BALL" && /\bno[- ]?ball\b/i.test(clean))
  )
    throw new Error("Unverified commentary");
  return line;
}

export function summaryFacts(f: VerifiedMatchFacts) {
  const batter = f.batters[0],
    bowler = f.bowlers[0],
    over = [...f.overTotals].sort((a, b) => b.runs - a.runs)[0];
  return [
    "Innings " + f.match.currentInnings + " ended at " + f.match.score + " in " + f.match.overs + " overs.",
    batter && batter.name + " scored " + batter.runs + " from " + batter.ballsFaced + " balls.",
    bowler && bowler.name + " took " + bowler.wickets + " wickets for " + bowler.runsConceded + " runs.",
    over && "Over " + over.over + " yielded " + over.runs + " runs.",
    "The run rate was " + f.match.runRate.toFixed(2) + " per over.",
  ].filter((s): s is string => !!s);
}
export function resolveHighlights(lines: [string, string, string], facts: string[]) {
  if (new Set(lines).size !== 3 || !lines.every((line) => facts.includes(line)))
    throw new Error("Unverified innings highlights");
  return lines;
}
