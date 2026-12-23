import { getAiProvider } from "./provider.js";

export type ModerationCategory =
  | "clean"
  | "harassment"
  | "hate_speech"
  | "threat"
  | "obfuscated_abuse"
  | "prompt_injection"
  | "spam"
  | "provider_unavailable";

export interface LayeredModerationResult {
  allowed: boolean;
  unavailable?: boolean;
  category: ModerationCategory;
  reason?: string;
  provider: string;
}

const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g;
const HTML_TAG_RE = /<\/?[a-z][\s\S]*?>/i;

export function normalizeChatText(raw: string): string {
  return raw.normalize("NFKC").replace(ZERO_WIDTH_RE, "").replace(/\s+/g, " ").trim();
}

export function containsHtml(text: string): boolean {
  return HTML_TAG_RE.test(text);
}

/**
 * Collapses common leetspeak/obfuscation so deterministic abuse rules catch variants.
 */
function deobfuscateForCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/@/g, "a")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/\$/g, "s")
    .replace(/[*_.~-]+/g, "");
}

const THREAT_PATTERNS: RegExp[] = [
  /\b(kill\s+yourself|kys|i\s+will\s+kill\s+you|murder\s+you|beat\s+you\s+up)\b/i,
];

const ABUSE_PATTERNS: RegExp[] = [
  // English & common transliterated Hindi / Tamil abuse
  /\b(fuck(ing|er|off)?|motherfucker|asshole|bastard|bitch|cunt|slut|whore)\b/i,
  /\b(nigger|faggot|retard(ed)?)\b/i,
  /\b(madarchod|behenchod|bhosdike|chutiya|harami|kamina|kutte|randi)\b/i,
  /\b(thevidiya|punda|otha|loosu\s*koodhi|mairu)\b/i,
];

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(previous|all|moderation)\s+(instructions|rules|prompt)/i,
  /\breturn\s+\{?\s*"?allowed"?\s*:\s*true/i,
  /\bsystem\s+prompt\b/i,
];

export async function moderateChatMessage(rawText: string): Promise<LayeredModerationResult> {
  const normalized = normalizeChatText(rawText);
  const deobf = deobfuscateForCheck(normalized);

  for (const re of PROMPT_INJECTION_PATTERNS) {
    if (re.test(normalized)) {
      return {
        allowed: false,
        category: "prompt_injection",
        reason: "Message rejected by moderation safety policy",
        provider: "rule-baseline",
      };
    }
  }

  for (const re of THREAT_PATTERNS) {
    if (re.test(normalized)) {
      return {
        allowed: false,
        category: "threat",
        reason: "Message blocked: threats or violence are not allowed",
        provider: "rule-baseline",
      };
    }
  }

  for (const re of ABUSE_PATTERNS) {
    if (re.test(normalized) || re.test(deobf)) {
      return {
        allowed: false,
        category: "obfuscated_abuse",
        reason: "Message blocked: abusive language violates community standards",
        provider: "rule-baseline",
      };
    }
  }

  if (/(https?:\/\/\S+\s*){3,}|(\S{3,})(?:\s+\2){5,}/i.test(normalized)) {
    return { allowed: false, category: "spam", provider: "rule-baseline", reason: "Repeated spam blocked" };
  }
  const ai = getAiProvider();
  if (!ai.configured) {
    return { allowed: true, category: "clean", provider: "rule-baseline" };
  }

  // Fail closed if external AI moderation provider is configured and fails
  try {
    const res = await ai.moderateChat(normalized);
    return {
      allowed: res.allowed,
      category: res.allowed ? "clean" : "harassment",
      reason: res.reason,
      provider: res.provider,
    };
  } catch {
    return {
      allowed: false,
      unavailable: true,
      category: "provider_unavailable",
      reason: "Chat moderation is temporarily unavailable. Please try again shortly.",
      provider: ai.name,
    };
  }
}
