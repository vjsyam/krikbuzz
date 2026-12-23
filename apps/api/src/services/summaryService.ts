import type { InningsSummaryDTO } from "@krikbuzz/shared";
import { getAiProvider } from "../ai/provider.js";
import { prisma } from "../lib/prisma.js";
import { buildVerifiedMatchFacts } from "./matchFactsService.js";
import { publishMatchEvent } from "../lib/redis.js";

export async function generateAndSaveInningsSummary(
  matchId: string,
  innings: number
): Promise<InningsSummaryDTO | null> {
  const ai = getAiProvider();
  if (!ai.configured) {
    return null;
  }

  const facts = await buildVerifiedMatchFacts(matchId, innings);
  if (facts.match.totalBallsRecorded === 0) {
    return null;
  }

  const generated = await ai.generateInningsSummary(JSON.stringify(facts));
  if (!generated) {
    return null;
  }

  const saved = await prisma.inningsSummary.upsert({
    where: { matchId_innings: { matchId, innings } },
    create: {
      matchId,
      innings,
      highlights: generated.highlights,
      model: generated.model,
    },
    update: {
      highlights: generated.highlights,
      model: generated.model,
      generatedAt: new Date(),
    },
  });

  const dto: InningsSummaryDTO = {
    innings: saved.innings,
    highlights: saved.highlights as unknown as [string, string, string],
    model: saved.model,
    generatedAt: saved.generatedAt.toISOString(),
  };

  await publishMatchEvent(matchId, {
    type: "summary",
    matchId,
    summary: dto,
  });

  return dto;
}

export async function getInningsSummaries(matchId: string): Promise<InningsSummaryDTO[]> {
  const rows = await prisma.inningsSummary.findMany({
    where: { matchId },
    orderBy: { innings: "asc" },
  });

  return rows.map((row) => ({
    innings: row.innings,
    highlights: row.highlights as unknown as [string, string, string],
    model: row.model,
    generatedAt: row.generatedAt.toISOString(),
  }));
}
