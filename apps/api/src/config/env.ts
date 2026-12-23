import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  INSTANCE_ID: z.string().min(1).default("api-a"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  CORS_ORIGIN: z.string().default("http://localhost:3000,http://localhost:8080"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://krikbuzz:krikbuzz@localhost:5432/krikbuzz?schema=public"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters")
    .default("dev-insecure-jwt-secret-change-me-in-production"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  JWT_ISSUER: z.string().min(1).default("krikbuzz-live"),
  JWT_AUDIENCE: z.string().min(1).default("krikbuzz-live-users"),
  COOKIE_NAME: z.string().min(1).default("kb_session"),

  // Primary Cricket Provider: Cricbuzz (RapidAPI)
  CRICKET_PROVIDER: z.enum(["cricbuzz", "none"]).default("cricbuzz"),
  CRICKET_API_ENABLED: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v !== "false"),
  CRICBUZZ_API_KEY: z.string().optional().default(""),
  CRICBUZZ_API_HOST: z.string().default("cricbuzz-cricket.p.rapidapi.com"),
  CRICBUZZ_API_BASE_URL: z.string().default("https://cricbuzz-cricket.p.rapidapi.com"),

  // Optional Secondary Fallback: CricketData.org (CricAPI)
  CRICAPI_ENABLED: z
    .string()
    .optional()
    .default("false")
    .transform((v) => v === "true"),
  CRICAPI_KEY: z.string().optional().default(""),
  CRICAPI_BASE_URL: z.string().default("https://api.cricapi.com/v1"),
  CRICAPI_DAILY_REQUEST_BUDGET: z.coerce.number().int().min(1).max(100000).default(90),

  // Polling & Quota Safeguards
  CRICKET_LIVE_POLL_INTERVAL_MS: z.coerce.number().int().min(5000).default(15000),
  CRICKET_DISCOVERY_POLL_INTERVAL_MS: z.coerce.number().int().min(30000).default(120000),
  CRICKET_FIXTURE_POLL_INTERVAL_MS: z.coerce.number().int().min(60000).default(900000),
  CRICKET_REQUEST_BUDGET_PER_MINUTE: z.coerce.number().int().min(1).default(30),
  CRICKET_REQUEST_BUDGET_PER_HOUR: z.coerce.number().int().min(1).default(500),

  DEMO_ENABLED: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v !== "false"),
  DEMO_BALL_INTERVAL_MS: z.coerce.number().int().min(500).default(2000),

  // AI Provider
  AI_PROVIDER: z.enum(["gemini", "groq", "none"]).default("none"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-2.0-flash"),
  GROQ_API_KEY: z.string().optional().default(""),
  GROQ_MODEL: z.string().default("llama-3.3-70b-versatile"),

  // Web Push
  VAPID_PUBLIC_KEY: z.string().optional().default(""),
  VAPID_PRIVATE_KEY: z.string().optional().default(""),
  VAPID_SUBJECT: z.string().default("mailto:ops@krikbuzz.local"),
});

export type AppEnv = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env: AppEnv = parsed.data;
