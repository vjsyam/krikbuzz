import pino from "pino";
import { env } from "../config/env.js";

export const logger = pino({
  level: env.LOG_LEVEL,
  base: {
    service: "krikbuzz-api",
    env: env.NODE_ENV,
    instanceId: env.INSTANCE_ID,
  },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "res.headers['set-cookie']",
      "authorization",
      "cookie",
      "password",
      "passwordHash",
      "token",
      "*.password",
      "*.passwordHash",
      "*.cookie",
      "*.authorization",
      "*.apiKey",
      "GEMINI_API_KEY",
      "GROQ_API_KEY",
      "JWT_SECRET",
      "VAPID_PRIVATE_KEY",
    ],
    censor: "[REDACTED]",
  },
});
