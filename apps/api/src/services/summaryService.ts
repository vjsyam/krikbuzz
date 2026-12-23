import type { InningsSummaryDTO } from "@krikbuzz/shared";
import { summaryFacts } from "../ai/guardrails.js";
import { getAiProvider } from "../ai/provider.js";
import { prisma } from "../lib/prisma.js";
import { buildVerifiedMatchFacts } from "./matchFactsService.js";
import type { Prisma } from "@prisma/client";

export async function generateAndSaveInningsSummary(
  matchId: string,
  innings: number,
  cycle?: number,
): Promise<InningsSummaryDTO | null> {
  const ai = getAiProvider();
  if (!ai.configured) {
    return null;
  }

  const round = cycle ?? (await prisma.match.findUniqueOrThrow({ where: { id: matchId } })).cycle;
  if (
    await prisma.inningsSummary.findUnique({
      where: { matchId_cycle_innings: { matchId, cycle: round, innings } },
    })
  ) {
    return (await getInningsSummaries(matchId, round)).find((s) => s.innings === innings) ?? null;
  }
  const facts = await buildVerifiedMatchFacts(matchId, innings, round);
  if (facts.match.totalBallsRecorded === 0) {
    return null;
  }

  const active = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
  if (round === active.cycle && active.currentInnings <= innings && active.status !== "COMPLETED")
    return null;
  const generated = await ai.generateInningsSummary(JSON.stringify(summaryFacts(facts)));
  if (!generated) {
    return null;
  }

  return prisma.$transaction(async (tx) => {
    const saved = await tx.inningsSummary.upsert({
      where: { matchId_cycle_innings: { matchId, cycle: round, innings } },
      create: {
        matchId,
        cycle: round,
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
      cycle: round,
      highlights: saved.highlights as unknown as [string, string, string],
      model: saved.model,
      generatedAt: saved.generatedAt.toISOString(),
    };

    await tx.outboxEvent.create({
      data: {
        matchId,
        eventType: "summary",
        payload: { type: "summary", matchId, summary: dto } as unknown as Prisma.InputJsonValue,
      },
    });

    return dto;
  });
}

export async function getInningsSummaries(matchId: string, cycle?: number): Promise<InningsSummaryDTO[]> {
  const rows = await prisma.inningsSummary.findMany({
    where: {
      matchId,
      cycle: cycle ?? (await prisma.match.findUniqueOrThrow({ where: { id: matchId } })).cycle,
    },
    orderBy: { innings: "asc" },
  });

  return rows.map((row) => ({
    innings: row.innings,
    cycle: row.cycle,
    highlights: row.highlights as unknown as [string, string, string],
    model: row.model,
    generatedAt: row.generatedAt.toISOString(),
  }));
}
