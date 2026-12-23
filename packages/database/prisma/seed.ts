import "dotenv/config";
import { PrismaClient, type PlayerRole } from "../generated/client/index.js";
import argon2 from "argon2";

const prisma = new PrismaClient();

const TEAM_A_SQUAD: Array<{ name: string; role: PlayerRole }> = [
  { name: "Aarav Mehta", role: "BATTER" },
  { name: "Rohan Nair", role: "BATTER" },
  { name: "Kabir Deshmukh", role: "BATTER" },
  { name: "Devansh Kulkarni", role: "WICKET_KEEPER" },
  { name: "Siddharth Rao", role: "ALL_ROUNDER" },
  { name: "Nikhil Joshi", role: "ALL_ROUNDER" },
  { name: "Vikram Menon", role: "ALL_ROUNDER" },
  { name: "Pranav Iyer", role: "BOWLER" },
  { name: "Harsh Verma", role: "BOWLER" },
  { name: "Arjun Bansal", role: "BOWLER" },
  { name: "Karan Gill", role: "BOWLER" },
];

const TEAM_B_SQUAD: Array<{ name: string; role: PlayerRole }> = [
  { name: "Liam Brooks", role: "BATTER" },
  { name: "Mason Carter", role: "BATTER" },
  { name: "Noah Hayes", role: "BATTER" },
  { name: "Ethan Parker", role: "WICKET_KEEPER" },
  { name: "Oliver Reed", role: "ALL_ROUNDER" },
  { name: "Lucas Shaw", role: "ALL_ROUNDER" },
  { name: "Jack Turner", role: "ALL_ROUNDER" },
  { name: "Ben Foster", role: "BOWLER" },
  { name: "Sam Dawson", role: "BOWLER" },
  { name: "Max Bennett", role: "BOWLER" },
  { name: "Leo Mitchell", role: "BOWLER" },
];

async function upsertSquad(teamId: string, squad: Array<{ name: string; role: PlayerRole }>) {
  for (let idx = 0; idx < squad.length; idx++) {
    const member = squad[idx]!;
    await prisma.player.upsert({
      where: {
        teamId_battingOrder: { teamId, battingOrder: idx + 1 },
      },
      update: { name: member.name, role: member.role, isActive: true },
      create: {
        teamId,
        name: member.name,
        role: member.role,
        battingOrder: idx + 1,
        isActive: true,
      },
    });
  }
}

async function main() {
  const teamA = await prisma.team.upsert({
    where: { abbreviation: "MUM" },
    update: { name: "Mumbai Mavericks" },
    create: { name: "Mumbai Mavericks", abbreviation: "MUM" },
  });

  const teamB = await prisma.team.upsert({
    where: { abbreviation: "SYD" },
    update: { name: "Sydney Strikers" },
    create: { name: "Sydney Strikers", abbreviation: "SYD" },
  });

  await upsertSquad(teamA.id, TEAM_A_SQUAD);
  await upsertSquad(teamB.id, TEAM_B_SQUAD);

  // Permanent demo match — never reset lastSeq when re-seeding
  await prisma.match.upsert({
    where: { id: "demo" },
    update: {},
    create: {
      id: "demo",
      slug: "mavericks-vs-strikers-demo",
      title: "Mumbai Mavericks vs Sydney Strikers",
      venue: "Harbour Cricket Ground",
      format: "T20",
      oversLimit: 20,
      status: "SCHEDULED",
      teamAId: teamA.id,
      teamBId: teamB.id,
      currentCycle: 1,
      currentInnings: 1,
      lastSeq: 0,
      simulationState: {
        create: { running: false, intervalMs: 2000 },
      },
    },
  });

  const cycle1 = await prisma.matchCycle.upsert({
    where: {
      matchId_cycleNumber: { matchId: "demo", cycleNumber: 1 },
    },
    update: {},
    create: {
      matchId: "demo",
      cycleNumber: 1,
      teamAId: teamA.id,
      teamBId: teamB.id,
    },
  });

  await prisma.innings.upsert({
    where: {
      cycleId_inningsNumber: { cycleId: cycle1.id, inningsNumber: 1 },
    },
    update: {},
    create: {
      cycleId: cycle1.id,
      inningsNumber: 1,
      battingTeamId: teamA.id,
      bowlingTeamId: teamB.id,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      completed: false,
    },
  });

  // Admin creation requires explicit env vars; no fake fan activity is seeded.
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || "Match Admin";

  if (adminEmail && adminPassword) {
    if (adminPassword.length < 12) {
      throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters.");
    }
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
    console.log(`Seeded ADMIN account: ${adminEmail}`);
  } else {
    console.log("Skipped admin seed (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set).");
  }

  console.log("Idempotent seed complete: teams, fictional squads, demo match, cycle #1, innings #1.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
