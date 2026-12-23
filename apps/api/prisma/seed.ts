import "dotenv/config";
import { ensureFixtures } from "../src/services/fixtures.js";
import { prisma } from "../src/lib/prisma.js";
import argon2 from "argon2";

async function main() {
  await ensureFixtures();

  // Optionally bootstrap an admin user if env vars are supplied
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminName = process.env.SEED_ADMIN_NAME?.trim() || "Match Admin";

  if (adminEmail && adminPassword) {
    if (adminPassword.length < 12) throw new Error("Use at least 12 characters for the seed admin password.");
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
    });
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: "ADMIN", passwordHash },
      create: {
        email: adminEmail,
        name: adminName,
        passwordHash,
        role: "ADMIN",
      },
    });
    console.log("Seeded admin account.");
  } else {
    console.log("Skipped admin seed (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set).");
  }

  console.log("Seed completed: demo match ensured.");
}

main()
  .catch(() => {
    console.error("Seed failed. Check migrations, database access and admin credentials.");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
