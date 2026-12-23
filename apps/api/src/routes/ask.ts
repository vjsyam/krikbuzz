import { Router } from "express";
import { AskMatchSchema } from "@krikbuzz/shared";
import { getAiProvider } from "../ai/provider.js";
import { requireAuth } from "../middleware/auth.js";
import { buildVerifiedMatchFacts } from "../services/matchFactsService.js";

export const askRouter = Router();

askRouter.post("/matches/:id/ask", requireAuth, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const input = AskMatchSchema.parse(req.body);

    const facts = await buildVerifiedMatchFacts(matchId);
    const ai = getAiProvider();

    if (!ai.configured) {
      res.status(200).json({
        answer:
          "AI provider is not configured on this server. Set AI_PROVIDER with GEMINI_API_KEY or GROQ_API_KEY to enable grounded match Q&A.",
        grounded: false,
        refused: true,
        aiConfigured: false,
      });
      return;
    }

    const result = await ai.answerMatchQuestion(input.question, JSON.stringify(facts));
    res.status(200).json({
      answer: result.answer,
      grounded: result.grounded,
      refused: result.refused,
      model: result.model,
      aiConfigured: true,
    });
  } catch (err) {
    next(err);
  }
});
