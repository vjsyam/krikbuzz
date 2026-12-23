import { Router } from "express";
import { AskMatchSchema } from "@krikbuzz/shared";
import { answerFromVerifiedFacts } from "../ai/intentEngine.js";
import { getAiProvider } from "../ai/provider.js";
import { requireAuth } from "../middleware/auth.js";
import { buildVerifiedMatchFacts } from "../services/matchFactsService.js";

export const askRouter = Router();

askRouter.post("/matches/:id/ask", requireAuth, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const input = AskMatchSchema.parse(req.body);

    const facts = await buildVerifiedMatchFacts(matchId);
    const deterministic = answerFromVerifiedFacts(input.question, facts);

    const ai = getAiProvider();
    let source: string = deterministic.source;
    let answer = deterministic.answer;
    if (ai.configured && deterministic.grounded && !deterministic.refused) {
      const options = [
        answer,
        "So far, the scorecard shows this. " + answer,
        "Here’s the latest update. " + answer,
      ];
      try {
        const pick = await ai.answerMatchQuestion(input.question, JSON.stringify(options));
        if (options.includes(pick.answer.trim())) {
          answer = pick.answer.trim();
          source = ai.name + "-verified-selection";
        }
      } catch {
        /* The verified DB answer remains available while inference is unavailable. */
      }
    }
    res.json({ ...deterministic, answer, source, aiConfigured: ai.configured });
  } catch (err) {
    next(err);
  }
});
