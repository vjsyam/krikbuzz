import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { env } from "../config/env.js";

export const fixtures = [
  {
    id: "demo",
    slug: "demo",
    title: "Harbour Hawks vs Valley Comets",
    teamA: "Harbour Hawks",
    teamB: "Valley Comets",
    venue: "Wankhede Stadium, Mumbai",
    oversLimit: 20,
    squads: [
      [
        "Aarav Mehta",
        "Rohan Nair",
        "Kabir Deshmukh",
        "Dev Kulkarni",
        "Sid Rao",
        "Nikhil Joshi",
        "Vik Menon",
        "Pranav Iyer",
        "Harsh Verma",
        "Arjun Bansal",
        "Karan Gill",
      ],
      [
        "Liam Brooks",
        "Mason Carter",
        "Noah Hayes",
        "Ethan Parker",
        "Oliver Reed",
        "Lucas Shaw",
        "Jack Turner",
        "Ben Foster",
        "Sam Dawson",
        "Max Bennett",
        "Leo Mitchell",
      ],
    ],
  },
];

export async function ensureFixtures() {
  await prisma.$transaction(async (tx) => {
    await tx.match.createMany({ data: fixtures, skipDuplicates: true });
    for (const fixture of fixtures) {
      const { id } = fixture;
      await tx.match.updateMany({
        where: { id, squads: { equals: Prisma.DbNull } },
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
