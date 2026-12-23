import "./environment.mjs";
import { getAiProvider } from "../apps/api/dist/ai/provider.js";
import { closeRedis } from "../apps/api/dist/lib/redis.js";
const ai = getAiProvider();
if (!ai.configured) {
  console.log("AI unconfigured");
  process.exit(2);
}
const modes = {
  moderation: async () => (await ai.moderateChat("A fine over!")).allowed,
  commentary: async () =>
    !!(await ai.generateCommentary({
      seq: 1,
      innings: 1,
      over: 1,
      ballInOver: 1,
      batter: "Test Batter",
      bowler: "Test Bowler",
      runs: 4,
      extras: 0,
      extraType: "NONE",
      isWicket: false,
      wicketType: null,
      totalRuns: 4,
      totalWickets: 0,
      overs: "0.1",
    })),
  ask: async () => {
    const answer = "Test Batter leads with 4 runs.";
    return (await ai.answerMatchQuestion("Who leads?", JSON.stringify([answer]))).answer === answer;
  },
  summary: async () =>
    !!(await ai.generateInningsSummary(
      JSON.stringify([
        "The innings ended at 4/0.",
        "Test Batter scored 4 runs.",
        "The first over produced 4 runs.",
      ]),
    )),
};
try {
  for (const [name, call] of Object.entries(modes)) {
    const ok = await call();
    console.log(ai.name, name, ok ? "validated" : "validation failed");
    if (!ok) process.exitCode = 1;
  }
} catch (e) {
  console.log(
    ai.name,
    /^AI service returned \d+$/.test(e.message) ? e.message : "inference, quota or validation unavailable",
  );
  process.exitCode = 1;
} finally {
  await closeRedis();
}
