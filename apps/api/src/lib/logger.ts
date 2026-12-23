import pino from "pino";
import { env } from "../config/env.js";

export const logger = pino({
  level: env.LOG_LEVEL,
  base: {
    service: "krikbuzz-api",
    instanceId: env.INSTANCE_ID,
  },
  redact: {
    paths: [
      "req.headers.authorization",
      "password",
      "passwordHash",
      "token",
      "*.password",
      "*.passwordHash",
      "*.apiKey",
      "GEMINI_API_KEY",
      "GROQ_API_KEY",
      "JWT_SECRET",
      "VAPID_PRIVATE_KEY",
    ],
    censor: "[REDACTED]",
  },
});
