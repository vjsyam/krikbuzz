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
import { BarChart3 } from "lucide-react";

export function AnalyticsCharts({ balls }: { balls: BallDTO[] }) {
  const overData = useMemo(() => {
    const map = new Map<string, { label: string; runs: number; wickets: number; cumulative: number }>();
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
      className="rounded-xl border border-stadium-border bg-stadium-surface p-4"
      aria-label="Match analytics charts"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-white">Scoring Analytics</h2>
        </div>
        <span className="text-xs text-stadium-muted">Runs per over & progression</span>
      </div>

      {overData.length === 0 ? (
        <div className="py-10 text-center text-xs text-stadium-muted">
          Analytics appear once deliveries are recorded.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-52 w-full rounded-lg border border-stadium-border/60 bg-stadium-bg/40 p-2">
            <p className="mb-1 px-1 text-[11px] font-medium text-stadium-muted">Runs per over</p>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={overData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d40" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#8ea2bc", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#8ea2bc", fontSize: 10 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f1723",
                    borderColor: "#1e2d40",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="runs" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="h-52 w-full rounded-lg border border-stadium-border/60 bg-stadium-bg/40 p-2">
            <p className="mb-1 px-1 text-[11px] font-medium text-stadium-muted">
              Cumulative score
            </p>
            <ResponsiveContainer width="100%" height="88%">
              <AreaChart data={overData}>
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d40" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#8ea2bc", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#8ea2bc", fontSize: 10 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f1723",
                    borderColor: "#1e2d40",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  fill="url(#scoreGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}
