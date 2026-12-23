
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";

/**
 * Permanent always-live simulated demo match.
 * Uses the verified India vs Australia 1st T20I playing XIs (Oct 29, 2025, Canberra).
 * Scores and deliveries are clearly labeled as SIMULATED.
 */
export const fixtures = [
  {
    id: "demo",
    slug: "demo",
    title: "India vs Australia — 1st T20I",
    teamA: "India",
    teamB: "Australia",
    venue: "Manuka Oval, Canberra",
    oversLimit: 20,
    squads: [
      [
        "Abhishek Sharma",
        "Shubman Gill",
        "Tilak Varma",
        "Suryakumar Yadav",
        "Sanju Samson",
        "Shivam Dube",
        "Axar Patel",
        "Harshit Rana",
        "Kuldeep Yadav",
        "Varun Chakaravarthy",
        "Jasprit Bumrah",
      ],
      [
        "Travis Head",
        "Mitchell Marsh",
        "Josh Inglis",
        "Tim David",
        "Mitchell Owen",
        "Marcus Stoinis",
        "Josh Philippe",
        "Xavier Bartlett",
        "Nathan Ellis",
        "Matthew Kuhnemann",
        "Josh Hazlewood",
      ],
    ],
  },
];

export async function ensureFixtures() {
  await prisma.$transaction(async (tx) => {
    await tx.match.createMany({ data: fixtures, skipDuplicates: true });
    for (const fixture of fixtures) {
      const { id } = fixture;
      await tx.match.update({
        where: { id },
        data: { squads: fixture.squads },
      });
      const intervalMs = env.DEMO_BALL_INTERVAL_MS;
      await tx.simulationState.upsert({
        where: { matchId: id },
        create: { matchId: id, running: true, intervalMs },
        update: {},
      });
      await tx.simulationState.updateMany({
        where: {
          matchId: id,
          OR: [{ running: false }, { intervalMs: { not: intervalMs } }, { targetBalls: { not: null } }],
        },
        data: { running: true, intervalMs, targetBalls: null },
      });
    }
  });
}
