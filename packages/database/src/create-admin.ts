import "dotenv/config";
import argon2 from "argon2";
import { prisma, disconnectDatabase } from "./index.js";

/**
 * Secure admin provisioning CLI.
 * Public signup always creates a FAN role. Use this script explicitly:
 *   ADMIN_EMAIL=ops@example.com ADMIN_PASSWORD="StrongPassword123!" pnpm --filter @krikbuzz/database admin:create
 */
async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Match Admin";

  if (!email || !password) {
    console.error("Error: ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required.");
    process.exit(1);
  }
  if (password.length < 12) {
    console.error("Error: ADMIN_PASSWORD must be at least 12 characters long.");
    process.exit(1);
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const admin = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, name, role: "ADMIN" },
    create: { email, name, passwordHash, role: "ADMIN" },
    select: { id: true, email: true, name: true, role: true },
  });

  console.log(`Provisioned ADMIN account: ${admin.email} (${admin.id})`);
}

main()
  .catch((err) => {
    console.error("Failed to provision admin:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  })
  .finally(async () => {
    await disconnectDatabase();
  });
