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

    // For allowlisted intents and prompt-injection/unsupported refusals,
    // return exact verified DB facts deterministically with zero hallucinated numbers.
    if (deterministic.grounded || deterministic.refused) {
      res.status(200).json({
        answer: deterministic.answer,
        intent: deterministic.intent,
        grounded: deterministic.grounded,
        refused: deterministic.refused,
        asOfSeq: deterministic.asOfSeq,
        innings: deterministic.innings,
        source: deterministic.source,
        aiConfigured: getAiProvider().configured,
      });
      return;
    }

    res.status(200).json({
      answer: deterministic.answer,
      grounded: false,
      refused: true,
      asOfSeq: deterministic.asOfSeq,
      innings: deterministic.innings,
      aiConfigured: getAiProvider().configured,
    });
  } catch (err) {
    next(err);
  }
});
