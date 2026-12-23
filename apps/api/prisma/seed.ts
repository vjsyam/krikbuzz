import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  // Seed primary demo match (id: "demo") matching required WS & REST contract
  await prisma.match.upsert({
    where: { id: "demo" },
    update: {},
    create: {
      id: "demo",
      slug: "ind-vs-aus-demo",
      title: "India vs Australia — 1st T20I",
      teamA: "India",
      teamB: "Australia",
      venue: "Wankhede Stadium, Mumbai",
      oversLimit: 20,
      status: "LIVE",
      currentInnings: 1,
      currentOver: 1,
      currentLegalBall: 0,
      totalRuns: 0,
      totalWickets: 0,
      legalBalls: 0,
      nextSeq: 1,
      simulationState: {
        create: {
          running: false,
          intervalMs: 2000,
        },
      },
    },
  });

  // Optionally bootstrap an admin user if env vars are supplied
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || "Match Admin";

  if (adminEmail && adminPassword) {
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
    });
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: "ADMIN" },
      create: {
        email: adminEmail,
        name: adminName,
        passwordHash,
        role: "ADMIN",
      },
    });
    console.log(`Seeded admin account: ${adminEmail}`);
  } else {
    console.log("Skipped admin seed (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set).");
  }

  console.log("Seed completed: demo match ensured.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
