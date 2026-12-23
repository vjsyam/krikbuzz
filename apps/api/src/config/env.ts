import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  INSTANCE_ID: z.string().min(1).default("api-a"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  CORS_ORIGIN: z.string().default("http://localhost:3000,http://localhost:8080"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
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

  // Demo Match Simulator
  DEMO_ENABLED: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v !== "false"),
  DEMO_BALL_INTERVAL_MS: z.coerce.number().int().min(500).max(2500).default(2000),
  COMMENTARY_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(1),
  AI_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(60),
  EMBEDDED_WORKER: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v !== "false"),

  // AI Provider
  AI_PROVIDER: z.enum(["gemini", "groq", "none"]).default("none"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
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

if (
  parsed.data.NODE_ENV === "production" &&
  (parsed.data.JWT_SECRET.length < 32 ||
    parsed.data.CORS_ORIGIN.split(",").includes("*") ||
    !process.env.JWT_SECRET ||
    parsed.data.JWT_SECRET.startsWith("dev-insecure-") ||
    parsed.data.JWT_SECRET.startsWith("change-me-"))
) {
  throw new Error("Use a private 32+ character JWT_SECRET and explicit CORS origins in production");
}
export const env: AppEnv = parsed.data;
