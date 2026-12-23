import { Router } from "express";
import { env } from "../config/env.js";
import { cricbuzzProvider } from "../providers/cricbuzzProvider.js";
import { iplProvider } from "../providers/iplProvider.js";
import { IPL_FRANCHISE_CODES, type ProviderCapabilities } from "../providers/types.js";

export const cricketRouter = Router();

function simulatorCapabilities(): ProviderCapabilities {
  return {
    provider: "simulator",
    configured: env.DEMO_ENABLED,
    scoreSnapshots: env.DEMO_ENABLED,
    structuredDeliveries: env.DEMO_ENABLED,
    completeDeliveryHistory: env.DEMO_ENABLED,
    squads: env.DEMO_ENABLED,
    playingXI: env.DEMO_ENABLED,
    fixtures: false,
    standings: false,
    reliablePredictionLocking: env.DEMO_ENABLED,
    wicketDetection: env.DEMO_ENABLED,
    providerPushEvents: env.DEMO_ENABLED,
  };
}

cricketRouter.get("/cricket/capabilities", (_req, res) => {
  res.status(200).json({
    providers: [
      simulatorCapabilities(),
      cricbuzzProvider.getCapabilities(),
      iplProvider.getCapabilities(),
    ],
    iplSeason: env.IPL_API_SEASON,
  });
});

cricketRouter.get("/cricket/live", async (_req, res, next) => {
  try {
    const result = await cricbuzzProvider.getLiveMatches();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/cricket/upcoming", async (_req, res, next) => {
  try {
    const result = await cricbuzzProvider.getUpcomingMatches();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/cricket/recent", async (_req, res, next) => {
  try {
    const result = await cricbuzzProvider.getRecentMatches();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/cricket/matches/:externalId/scorecard", async (req, res, next) => {
  try {
    const externalId = String(req.params.externalId).replace(/^cb-/, "");
    const result = await cricbuzzProvider.getScorecard(externalId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/ipl/overview", async (_req, res, next) => {
  try {
    const [schedule, standings] = await Promise.all([
      iplProvider.getSchedule(),
      iplProvider.getPointsTable(),
    ]);
    res.status(200).json({
      season: env.IPL_API_SEASON,
      franchises: IPL_FRANCHISE_CODES,
      capabilities: iplProvider.getCapabilities(),
      schedule,
      standings,
    });
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/ipl/schedule", async (_req, res, next) => {
  try {
    res.status(200).json({
      season: env.IPL_API_SEASON,
      ...(await iplProvider.getSchedule()),
    });
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/ipl/points-table", async (_req, res, next) => {
  try {
    res.status(200).json({
      season: env.IPL_API_SEASON,
      ...(await iplProvider.getPointsTable()),
    });
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/ipl/winners", async (_req, res, next) => {
  try {
    res.status(200).json(await iplProvider.getWinners());
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/ipl/teams/:code", async (req, res, next) => {
  try {
    const code = String(req.params.code).toLowerCase();
    const result = await iplProvider.getSquad(code);
    res.status(result.available || !result.configured ? 200 : 404).json({
      season: env.IPL_API_SEASON,
      teamCode: code,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});
