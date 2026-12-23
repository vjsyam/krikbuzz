import { Queue } from "bullmq";
import { env } from "../config/env.js";
import type { BallFactInput } from "../ai/provider.js";

const connection = { url: env.REDIS_URL, maxRetriesPerRequest: null };

export interface CommentaryJobData {
  ballId: string;
  matchId: string;
  fact: BallFactInput;
}

export interface SummaryJobData {
  cycle: number;
  matchId: string;
  innings: number;
}

export interface WicketPushJobData {
  matchId: string;
  seq: number;
  title: string;
  body: string;
}

export const commentaryQueue = new Queue<CommentaryJobData>("krikbuzz-commentary", {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: "exponential", delay: 1500 },
    removeOnComplete: 100,
    removeOnFail: 100,
  },
});

export const summaryQueue = new Queue<SummaryJobData>("krikbuzz-summary", {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: 100,
    removeOnFail: 100,
  },
});

export const pushQueue = new Queue<WicketPushJobData>("krikbuzz-push", {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: "fixed", delay: 1000 },
    removeOnComplete: 200,
    removeOnFail: 100,
  },
});

export async function closeQueues(): Promise<void> {
  await Promise.allSettled([commentaryQueue.close(), summaryQueue.close(), pushQueue.close()]);
}
