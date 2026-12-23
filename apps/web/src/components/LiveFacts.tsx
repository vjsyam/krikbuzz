"use client";
import { useMemo } from "react";
import { formatOvers, type MatchDTO, type BallDTO } from "@krikbuzz/shared";

export function LiveFacts({ match: m, balls }: { match: MatchDTO; balls: BallDTO[] }) {
  const list = useMemo(() => balls.filter((b) => b.innings === m.currentInnings), [balls, m.currentInnings]);
  const last = list.at(-1);
  const bat = m.squads?.[m.currentInnings - 1];
  const pair = [bat?.[m.striker], bat?.[m.partner]];
  const wicket = list.filter((b) => b.isWicket).at(-1);
  const stand = list.filter((b) => b.seq > (wicket?.seq ?? 0));
  const bowler = m.squads?.[2 - m.currentInnings]?.[6 + (Math.floor(m.legalBalls / 6) % 5)] ?? last?.bowler;
  const spells = list.filter((b) => b.bowler === bowler);
  const remain = m.oversLimit * 6 - m.legalBalls;
  return (
    <section className="panel mb-3 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{m.status === "COMPLETED" ? "Result" : "At the crease"}</h2>
        <span className="text-xs text-[var(--kb-muted)]">
          Round {m.cycle} {m.freeHit && " · Free hit"}
        </span>
      </div>
      {m.status !== "COMPLETED" && (
        <div className="my-3 grid gap-3 sm:grid-cols-2">
          <div>
            {pair.map((name, i) => {
              const faced = list.filter((b) => b.batter === name);
              return (
                <div className="flex justify-between py-1" key={i}>
                  <span>
                    {name ?? "Awaiting lineup"}
                    {i === 0 && " *"}
                  </span>
                  <b className="tabular-nums">
                    {faced.reduce((n, b) => n + b.runs, 0)} (
                    {faced.filter((b) => b.extraType !== "WIDE").length})
                  </b>
                </div>
              );
            })}
          </div>
          <div className="rounded-md bg-[var(--kb-bg)] px-3 py-2">
            <div className="text-xs text-[var(--kb-muted)]">
              Bowling · {formatOvers(spells.filter((b) => b.isLegal).length)} ov
            </div>
            <div className="flex justify-between">
              <span>{bowler}</span>
              <b>
                {spells.filter((b) => b.isWicket && !/^run[ _]out$/.test(b.wicketType ?? "")).length}/
                {spells.reduce(
                  (n, b) => n + b.runs + (b.extraType === "BYE" || b.extraType === "LEG_BYE" ? 0 : b.extras),
                  0,
                )}
              </b>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-3 text-xs text-[var(--kb-muted)]">
        {m.status !== "COMPLETED" && (
          <span>
            Partnership {stand.reduce((n, b) => n + b.runs + b.extras, 0)} (
            {stand.filter((b) => b.isLegal).length})
          </span>
        )}
        {wicket && (
          <span>
            Last wicket · {wicket.batter} at {wicket.totalRuns}/{wicket.totalWickets}
          </span>
        )}
        {m.target && remain > 0 && m.status !== "COMPLETED" && (
          <span>Required rate {(((m.target - m.totalRuns) * 6) / remain).toFixed(2)}</span>
        )}
      </div>
    </section>
  );
}

export function Lineups({ m }: { m: MatchDTO }) {
  return (
    <section className="panel">
      <h2 className="font-semibold">Simulated playing XIs</h2>
      {!m.squads ? (
        <p>Lineups unavailable for this round.</p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {m.squads.map((s, i) => (
            <div key={i}>
              <h3 className="mb-2 font-semibold text-[var(--kb-accent)]">{i ? m.teamB : m.teamA}</h3>
              <ol className="divide-y divide-[var(--kb-border)] text-sm">
                {s.map((p, j) => (
                  <li className="py-2" key={p}>
                    {p}
                    <div className="text-xs text-[var(--kb-muted)]">
                      {j === 3 ? "Keeper" : j >= 6 ? "Bowler" : j >= 4 ? "All-rounder" : "Batter"}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
