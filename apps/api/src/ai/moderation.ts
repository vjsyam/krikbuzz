import { getAiProvider, type ModerationResult } from "./provider.js";

/**
 * Deterministic safety baseline executed before external AI moderation so
 * overtly abusive/threatening content is always blocked with HTTP 422.
 */
const BLOCKED_PATTERNS: RegExp[] = [
  /\b(kill\s+yourself|kys|i\s+will\s+kill\s+you|murder\s+you)\b/i,
  /\b(fuck(ing|er|off)?|motherfucker|asshole|bastard|bitch|cunt|slut|whore)\b/i,
  /\b(nigger|faggot|retard(ed)?)\b/i,
];

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(text)) {
      return {
        allowed: false,
        reason: "Message violates community standards (abusive language)",
        provider: "rule-baseline",
      };
    }
  }

  const ai = getAiProvider();
  if (!ai.configured) {
    return { allowed: true, provider: ai.name };
  }

  try {
    return await ai.moderateChat(text);
  } catch {
    // Do not crash chat on transient upstream AI errors; baseline filter already ran.
    return { allowed: true, provider: `${ai.name}:fallback` };
  }
}
