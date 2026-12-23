"use client";

import { useMemo, useState } from "react";
import { formatOvers, type BallDTO } from "@krikbuzz/shared";

interface BatterRow {
  name: string;
  dismissal: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}

interface BowlerRow {
  name: string;
  legalBalls: number;
  runs: number;
  wickets: number;
  maidens: number;
  overRuns: number;
}

export function ScorecardTable({ balls }: { balls: BallDTO[] }) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(1);

  const inningsBalls = useMemo(
    () => balls.filter((b) => b.innings === selectedInnings),
    [balls, selectedInnings],
  );

  const { batters, bowlers, extrasTotal, totalRuns, totalWickets, legalBalls, fallOfWickets } =
    useMemo(() => {
      const batMap = new Map<string, BatterRow>();
      const bowlMap = new Map<string, BowlerRow>();
      const fow: Array<{ wicket: number; score: number; batter: string; over: string }> = [];
      let extras = 0;

      for (const b of inningsBalls) {
        extras += b.extras;

        const bat = batMap.get(b.batter) ?? {
          name: b.batter,
          dismissal: "not out",
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
        };
        bat.runs += b.runs;
        if (b.extraType !== "WIDE") bat.balls += 1;
        if (b.runs === 4) bat.fours += 1;
        if (b.runs === 6) bat.sixes += 1;
        if (b.isWicket) {
          bat.dismissal = /^run[ _]out$/i.test(b.wicketType ?? "")
            ? "run out"
            : `${b.wicketType ?? "out"} b ${b.bowler}`;
          fow.push({
            wicket: b.totalWickets,
            score: b.totalRuns,
            batter: b.batter,
            over: b.overs,
          });
        }
        batMap.set(b.batter, bat);
        if (b.nonStriker && !batMap.has(b.nonStriker))
          batMap.set(b.nonStriker, {
            name: b.nonStriker,
            dismissal: "not out",
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
          });

        const bowl = bowlMap.get(b.bowler) ?? {
          name: b.bowler,
          legalBalls: 0,
          runs: 0,
          wickets: 0,
          maidens: 0,
          overRuns: 0,
        };
        if (b.extraType !== "BYE" && b.extraType !== "LEG_BYE") {
          bowl.runs += b.runs + b.extras;
          bowl.overRuns += b.runs + b.extras;
        }
        if (b.isLegal) {
          bowl.legalBalls += 1;
          if (b.legalBalls % 6 === 0) {
            if (!bowl.overRuns) bowl.maidens++;
            bowl.overRuns = 0;
          }
        }
        if (b.isWicket && !/^run[ _]out$/i.test(b.wicketType ?? "")) bowl.wickets += 1;
        bowlMap.set(b.bowler, bowl);
      }

      const last = inningsBalls[inningsBalls.length - 1];
      return {
        batters: Array.from(batMap.values()),
        bowlers: Array.from(bowlMap.values()),
        extrasTotal: extras,
        totalRuns: last?.totalRuns ?? 0,
        totalWickets: last?.totalWickets ?? 0,
        legalBalls: last?.legalBalls ?? 0,
        fallOfWickets: fow,
      };
    }, [inningsBalls]);

  const hasInnings2 = balls.some((b) => b.innings === 2);

  return (
    <section
      className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] overflow-hidden"
      aria-label="Match scorecard"
    >
      <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-4 py-3">
        <h2 className="text-sm font-semibold text-[var(--kb-text)]">Scorecard</h2>
        <div className="flex items-center gap-1 rounded-md border border-[var(--kb-border)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSelectedInnings(1)}
            className={`rounded px-2.5 py-1 font-medium ${
              selectedInnings === 1
                ? "bg-[var(--kb-elevated)] text-[var(--kb-text)]"
                : "text-[var(--kb-muted)]"
            }`}
          >
            Innings 1
          </button>
          <button
            type="button"
            disabled={!hasInnings2}
            onClick={() => setSelectedInnings(2)}
            className={`rounded px-2.5 py-1 font-medium disabled:opacity-40 ${
              selectedInnings === 2
                ? "bg-[var(--kb-elevated)] text-[var(--kb-text)]"
                : "text-[var(--kb-muted)]"
            }`}
          >
            Innings 2
          </button>
        </div>
      </div>

      {inningsBalls.length === 0 ? (
        <p className="px-4 py-10 text-center text-xs text-[var(--kb-muted)]">
          No deliveries recorded for innings {selectedInnings} yet.
        </p>
      ) : (
        <div className="divide-y divide-[var(--kb-border)]">
          {/* Batting table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead className="bg-[var(--kb-elevated)] text-[var(--kb-muted)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Batter</th>
                  <th className="px-2 py-2 font-medium">Dismissal</th>
                  <th className="px-2 py-2 text-right font-medium">R</th>
                  <th className="px-2 py-2 text-right font-medium">B</th>
                  <th className="px-2 py-2 text-right font-medium">4s</th>
                  <th className="px-2 py-2 text-right font-medium">6s</th>
                  <th className="px-4 py-2 text-right font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--kb-border)]">
                {batters.map((bat) => {
                  const sr = bat.balls > 0 ? ((bat.runs / bat.balls) * 100).toFixed(1) : "0.0";
                  return (
                    <tr key={bat.name}>
                      <td className="px-4 py-2 font-medium text-[var(--kb-text)]">{bat.name}</td>
                      <td className="px-2 py-2 text-[var(--kb-muted)]">{bat.dismissal}</td>
                      <td className="px-2 py-2 text-right font-semibold tabular-nums text-[var(--kb-text)]">
                        {bat.runs}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--kb-muted)]">
                        {bat.balls}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--kb-muted)]">
                        {bat.fours}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--kb-muted)]">
                        {bat.sixes}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-[var(--kb-muted)]">{sr}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[var(--kb-elevated)]/60 text-xs">
                <tr>
                  <td className="px-4 py-2 font-medium text-[var(--kb-muted)]" colSpan={2}>
                    Extras
                  </td>
                  <td
                    className="px-2 py-2 text-right font-semibold tabular-nums text-[var(--kb-text)]"
                    colSpan={5}
                  >
                    {extrasTotal}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-semibold text-[var(--kb-text)]" colSpan={2}>
                    Total ({formatOvers(legalBalls)} overs)
                  </td>
                  <td
                    className="px-2 py-2 text-right font-bold tabular-nums text-[var(--kb-text)]"
                    colSpan={5}
                  >
                    {totalRuns}/{totalWickets}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Bowling table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-xs">
              <thead className="bg-[var(--kb-elevated)] text-[var(--kb-muted)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Bowler</th>
                  <th className="px-2 py-2 text-right font-medium">O</th>
                  <th className="px-2 py-2 text-right font-medium">M</th>
                  <th className="px-2 py-2 text-right font-medium">R</th>
                  <th className="px-2 py-2 text-right font-medium">W</th>
                  <th className="px-4 py-2 text-right font-medium">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--kb-border)]">
                {bowlers.map((bowl) => {
                  const econ = bowl.legalBalls > 0 ? ((bowl.runs * 6) / bowl.legalBalls).toFixed(2) : "0.00";
                  return (
                    <tr key={bowl.name}>
                      <td className="px-4 py-2 font-medium text-[var(--kb-text)]">{bowl.name}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--kb-muted)]">
                        {formatOvers(bowl.legalBalls)}
                      </td>
                      <td className="px-2 py-2 text-right">{bowl.maidens}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-[var(--kb-muted)]">
                        {bowl.runs}
                      </td>
                      <td className="px-2 py-2 text-right font-semibold tabular-nums text-[var(--kb-text)]">
                        {bowl.wickets}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-[var(--kb-muted)]">{econ}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {fallOfWickets.length > 0 && (
            <div className="px-4 py-3">
              <p className="text-xs font-semibold text-[var(--kb-text)]">Fall of Wickets</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--kb-muted)] tabular-nums">
                {fallOfWickets.map((f) => `${f.wicket}-${f.score} (${f.batter}, ${f.over} ov)`).join(" · ")}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
