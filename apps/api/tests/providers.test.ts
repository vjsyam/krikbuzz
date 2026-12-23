import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import {
  extractIplSeriesFromCricbuzz,
  normalizeCricbuzzMatchList,
} from "../src/providers/cricbuzzProvider.js";
import { signToken } from "../src/lib/auth.js";

describe("suspended IPL service regression", () => {
  it("contains zero runtime references to suspended ipl-okn0.onrender.com", () => {
    const providersDir = path.resolve(process.cwd(), "src/providers");
    const files = fs.readdirSync(providersDir);
    for (const f of files) {
      const content = fs.readFileSync(path.join(providersDir, f), "utf8");
      expect(content).not.toContain("ipl-okn0.onrender.com");
      expect(content).not.toContain("IPL-2026-API-Free");
    }
    expect(fs.existsSync(path.join(providersDir, "iplProvider.ts"))).toBe(false);
  });
});

describe("Cricbuzz normalization & dynamic IPL discovery", () => {
  it("normalizes nested typeMatches -> seriesMatches -> matches cleanly", () => {
    const sample = {
      typeMatches: [
        {
          matchType: "International",
          seriesMatches: [
            {
              seriesAdWrapper: {
                seriesName: "Sample Bilateral Series",
                matches: [
                  {
                    matchInfo: {
                      matchId: 98765,
                      matchDesc: "1st T20I",
                      matchFormat: "T20",
                      state: "In Progress",
                      status: "Team A opt to bat",
                      startDate: String(Date.UTC(2026, 11, 23, 14, 0, 0)),
                      team1: { teamName: "Team Alpha", teamSName: "ALP" },
                      team2: { teamName: "Team Beta", teamSName: "BET" },
                      venueInfo: { ground: "Central Oval", city: "City X" },
                    },
                    matchScore: {
                      team1Score: { inngs1: { runs: 112, wickets: 3, overs: 13.4 } },
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const normalized = normalizeCricbuzzMatchList(sample, "2026-12-23T14:00:00.000Z");
    expect(normalized).toHaveLength(1);
    expect(normalized[0]!.id).toBe("cb-98765");
    expect(normalized[0]!.category).toBe("international");
    expect(normalized[0]!.status).toBe("LIVE");
  });

  it("distinguishes IPL from WPL and unrelated franchise leagues", () => {
    const payload = {
      seriesMapProto: [
        {
          series: [
            { id: 1001, name: "Indian Premier League 2026" },
            { id: 1002, name: "Women's Premier League 2026" },
            { id: 1003, name: "Big Bash League 2025-26" },
          ],
        },
      ],
    };
    const found = extractIplSeriesFromCricbuzz(payload);
    expect(found).toHaveLength(1);
    expect(found[0]!.seriesId).toBe("1001");
    expect(found[0]!.season).toBe("2026");
  });
});

describe("multi-match API routes & capabilities", () => {
  const app = createApp();

  it("exposes GET /api/cricket/capabilities with simulator, cricbuzz, cricketdata", async () => {
    const res = await request(app).get("/api/cricket/capabilities");
    expect(res.status).toBe(200);
    const names = res.body.providers.map((p: { provider: string }) => p.provider);
    expect(names).toEqual(["simulator", "cricbuzz", "cricketdata"]);
  });

  it("blocks simulated deliveries on external real-world match IDs (cb-* & cricapi-*)", async () => {
    const adminToken = signToken({
      id: "admin-1",
      email: "admin@krikbuzz.local",
      name: "Admin",
      role: "ADMIN",
    });
    expect(
      (
        await request(app)
          .post("/api/matches/cb-98765/simulate")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ action: "step" })
      ).status
    ).toBe(403);
    expect(
      (
        await request(app)
          .post("/api/matches/cricapi-123/simulate")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ action: "step" })
      ).status
    ).toBe(403);
  });
});
