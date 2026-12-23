#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

/**
 * Safe environment verifier — NEVER prints secret values!
 */
const envPath = path.resolve(process.cwd(), ".env");
const envMap = new Map();

if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    envMap.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
  }
}

const checks = [
  { key: "DATABASE_URL", level: "REQUIRED" },
  { key: "REDIS_URL", level: "REQUIRED" },
  { key: "JWT_SECRET", level: "REQUIRED" },
  { key: "CRICBUZZ_API_KEY", level: "REQUIRED FOR CRICBUZZ FEEDS" },
  { key: "GEMINI_API_KEY", level: "REQUIRED FOR GEMINI" },
  { key: "GROQ_API_KEY", level: "REQUIRED FOR GROQ" },
  { key: "CRICAPI_KEY", level: "OPTIONAL FALLBACK" },
  { key: "VAPID_PUBLIC_KEY", level: "OPTIONAL (WEB PUSH)" },
  { key: "VAPID_PRIVATE_KEY", level: "OPTIONAL (WEB PUSH)" },
];

console.log(`Env file: ${fs.existsSync(envPath) ? ".env found" : ".env MISSING"}`);
for (const c of checks) {
  const val = process.env[c.key] || envMap.get(c.key) || "";
  const status = val.length > 0 && !val.startsWith("change-me") ? "CONFIGURED" : "MISSING";
  console.log(`  [${status.padEnd(10)}] ${c.key.padEnd(22)} (${c.level})`);
}
