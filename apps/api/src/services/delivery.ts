import type { Match } from "@prisma/client";
import type { ExtraType } from "@krikbuzz/shared";

export function generateDelivery(match: Match, random = Math.random) {
  const roll = random();
  const extraType: ExtraType =
    roll < 0.04 ? "WIDE" : roll < 0.06 ? "NO_BALL" : roll < 0.075 ? "BYE" : roll < 0.09 ? "LEG_BYE" : "NONE";
  const isWicket = extraType === "NONE" && roll < 0.145;
  const methods = ["caught", "bowled", "lbw", "run out"];
  const wicketType = isWicket ? (match.freeHit ? "run out" : methods[Math.floor(random() * 4)]) : null;
  const runs =
    extraType === "NO_BALL"
      ? random() < 0.5
        ? 1
        : 0
      : isWicket || extraType !== "NONE" || roll < 0.37
        ? 0
        : roll < 0.68
          ? 1
          : roll < 0.78
            ? 2
            : roll < 0.8
              ? 3
              : roll < 0.93
                ? 4
                : 6;
  const squads = match.squads as string[][] | null;
  const batting = squads?.[match.currentInnings - 1];
  const bowling = squads?.[2 - match.currentInnings];
  const team = match.currentInnings === 1 ? match.teamA : match.teamB;
  const opponent = match.currentInnings === 1 ? match.teamB : match.teamA;
  const index = 6 + (Math.floor(match.legalBalls / 6) % 5);
  return {
    runs,
    extraType,
    extras: extraType === "NONE" ? 0 : 1,
    isWicket,
    wicketType,
    batter: batting?.[match.striker] ?? team + " " + (match.striker + 1),
    nonStriker: batting?.[match.partner] ?? team + " " + (match.partner + 1),
    bowler: bowling?.[index] ?? opponent + " " + (index + 1),
  };
}

export function nextPair(
  m: Pick<Match, "striker" | "partner" | "totalWickets" | "freeHit">,
  delivery: {
    runs: number;
    extras: number;
    extraType: ExtraType;
    isWicket: boolean;
  },
  overEnd: boolean,
  inningsEnd: boolean,
) {
  if (inningsEnd) return { striker: 0, partner: 1, freeHit: false };
  const striker = delivery.isWicket ? m.totalWickets + 2 : m.striker;
  const completed = delivery.runs + (["BYE", "LEG_BYE"].includes(delivery.extraType) ? delivery.extras : 0);
  const swap = (completed % 2 === 1) !== overEnd;
  return {
    striker: swap ? m.partner : striker,
    partner: swap ? striker : m.partner,
    freeHit: delivery.extraType === "NO_BALL" || (delivery.extraType === "WIDE" && m.freeHit),
  };
}
