import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { normalizeCricbuzzMatchList } from "../src/providers/cricbuzzProvider.js";
import { signToken } from "../src/lib/auth.js";

describe("Cricbuzz provider normalization", () => {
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
    expect(normalized[0]!.teamA.innings1).toEqual({ runs: 112, wickets: 3, overs: "13.4" });
  });

  it("returns empty array safely on unexpected payload shapes", () => {
    expect(normalizeCricbuzzMatchList(null, "2026-12-23T00:00:00Z")).toEqual([]);
    expect(normalizeCricbuzzMatchList({}, "2026-12-23T00:00:00Z")).toEqual([]);
  });
});

describe("multi-match & IPL API routes", () => {
  const app = createApp();

  it("exposes GET /api/cricket/capabilities with all three providers", async () => {
    const res = await request(app).get("/api/cricket/capabilities");
    expect(res.status).toBe(200);
    expect(res.body.providers).toHaveLength(3);
    const names = res.body.providers.map((p: { provider: string }) => p.provider);
    expect(names).toEqual(["simulator", "cricbuzz", "ipl"]);
  });

  it("blocks simulated deliveries on external real-world match IDs (cb-*)", async () => {
    const adminToken = signToken({
      id: "admin-1",
      email: "admin@krikbuzz.local",
      name: "Admin",
      role: "ADMIN",
    });
    const res = await request(app)
      .post("/api/matches/cb-98765/simulate")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "step" });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("EXTERNAL_MATCH_IMMUTABLE");
  });
});
