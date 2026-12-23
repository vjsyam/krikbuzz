import { Router } from "express";
import { env } from "../config/env.js";
import { cricbuzzProvider } from "../providers/cricbuzzProvider.js";
import { cricketDataProvider } from "../providers/cricketDataProvider.js";
import type { ProviderCapabilities } from "../providers/types.js";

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
      cricketDataProvider.getCapabilities(),
    ],
  });
});

cricketRouter.get("/cricket/live", async (_req, res, next) => {
  try {
    res.status(200).json(await cricbuzzProvider.getLiveMatches());
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/cricket/upcoming", async (_req, res, next) => {
  try {
    res.status(200).json(await cricbuzzProvider.getUpcomingMatches());
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/cricket/recent", async (_req, res, next) => {
  try {
    res.status(200).json(await cricbuzzProvider.getRecentMatches());
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/cricket/matches/:externalId/scorecard", async (req, res, next) => {
  try {
    const externalId = String(req.params.externalId).replace(/^cb-/, "");
    res.status(200).json(await cricbuzzProvider.getScorecard(externalId));
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/cricket/series/:type", async (req, res, next) => {
  try {
    const t = String(req.params.type);
    if (t !== "international" && t !== "league" && t !== "domestic" && t !== "women") {
      res.status(400).json({ error: "Invalid series type" });
      return;
    }
    res.status(200).json(await cricbuzzProvider.getSeries(t));
  } catch (err) {
    next(err);
  }
});

/**
 * Dynamic IPL series discovery powered by Cricbuzz (zero hardcoded season IDs).
 */
cricketRouter.get("/ipl/seasons", async (_req, res, next) => {
  try {
    res.status(200).json(await cricbuzzProvider.discoverIplSeries());
  } catch (err) {
    next(err);
  }
});

cricketRouter.get("/ipl/overview", async (req, res, next) => {
  try {
    const seasonsRes = await cricbuzzProvider.discoverIplSeries();
    const requestedSeriesId =
      typeof req.query.seriesId === "string" && req.query.seriesId.trim()
        ? req.query.seriesId.trim()
        : seasonsRes.data[0]?.seriesId;

    if (!requestedSeriesId) {
      res.status(200).json({
        configured: seasonsRes.configured,
        available: seasonsRes.available,
        seasons: seasonsRes.data,
        selectedSeriesId: null,
        message:
          seasonsRes.message ??
          "No IPL series discovered yet. Set CRICBUZZ_API_KEY to discover IPL seasons dynamically.",
        schedule: null,
        standings: null,
        squads: null,
      });
      return;
    }

    const [matches, standings, squads] = await Promise.all([
      cricbuzzProvider.getSeriesMatches(requestedSeriesId),
      cricbuzzProvider.getSeriesPointsTable(requestedSeriesId),
      cricbuzzProvider.getSeriesSquads(requestedSeriesId),
    ]);

    res.status(200).json({
      configured: true,
      available: true,
      seasons: seasonsRes.data,
      selectedSeriesId: requestedSeriesId,
      schedule: matches,
      standings,
      squads,
    });
  } catch (err) {
    next(err);
  }
});
