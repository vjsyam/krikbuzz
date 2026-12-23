"use client";

import { useMemo } from "react";
import type { BallDTO } from "@krikbuzz/shared";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  AreaChart,
  Area,
} from "recharts";

export function AnalyticsCharts({ balls }: { balls: BallDTO[] }) {
  const overData = useMemo(() => {
    const map = new Map<
      string,
      { label: string; runs: number; wickets: number; cumulative: number }
    >();
    let runningTotal = 0;

    for (const ball of balls) {
      const key = `${ball.innings}-${ball.over}`;
      runningTotal = ball.totalRuns;
      const existing = map.get(key) ?? {
        label: `I${ball.innings} O${ball.over}`,
        runs: 0,
        wickets: 0,
        cumulative: runningTotal,
      };
      existing.runs += ball.runs + ball.extras;
      if (ball.isWicket) existing.wickets += 1;
      existing.cumulative = runningTotal;
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [balls]);

  return (
    <section
      className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4"
      aria-label="Match scoring analytics"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium text-[var(--kb-text)]">Scoring progression</h2>
        <span className="text-xs text-[var(--kb-muted)]">Runs per over & cumulative</span>
      </div>

      {overData.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--kb-muted)]">
          Charts render from stored deliveries once the match is underway.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-52 w-full rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] p-3">
            <p className="mb-1 text-xs text-[var(--kb-muted)]">Runs per over</p>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={overData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--kb-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--kb-muted)", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--kb-muted)", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--kb-surface)",
                    borderColor: "var(--kb-border)",
                    borderRadius: "6px",
                    fontSize: "12px",
                    color: "var(--kb-text)",
                  }}
                />
                <Bar dataKey="runs" fill="var(--kb-accent)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="h-52 w-full rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] p-3">
            <p className="mb-1 text-xs text-[var(--kb-muted)]">Cumulative runs</p>
            <ResponsiveContainer width="100%" height="88%">
              <AreaChart data={overData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--kb-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--kb-muted)", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "var(--kb-muted)", fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--kb-surface)",
                    borderColor: "var(--kb-border)",
                    borderRadius: "6px",
                    fontSize: "12px",
                    color: "var(--kb-text)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  stroke="var(--kb-accent)"
                  strokeWidth={2}
                  fill="var(--kb-accent)"
                  fillOpacity={0.12}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}
