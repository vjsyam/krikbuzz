"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Mic, MicOff, Volume2, Send } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";

interface AskMatchPanelProps {
  matchId: string;
  token: string | null;
  onRequireAuth: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

const SUGGESTIONS = [
  "Current score",
  "Top scorer",
  "Most wickets",
  "Last wicket",
];

export function AskMatchPanel({ matchId, token, onRequireAuth }: AskMatchPanelProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<{
    text: string;
    refused?: boolean;
    asOfSeq?: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as SpeechWindow;
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const askQuestion = async (prompt: string) => {
    if (!token) {
      onRequireAuth();
      return;
    }
    const trimmed = prompt.trim();
    if (trimmed.length < 2) return;

    setLoading(true);
    setError(null);
    setAnswer(null);

    try {
      const res = await apiFetch<{
        answer: string;
        refused?: boolean;
        asOfSeq?: number;
      }>(
        `/api/matches/${encodeURIComponent(matchId)}/ask`,
        {
          method: "POST",
          body: JSON.stringify({ question: trimmed }),
        },
        token
      );
      setAnswer({
        text: res.answer,
        refused: res.refused,
        asOfSeq: res.asOfSeq,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to query match facts");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(question);
  };

  const toggleVoice = () => {
    const win = window as SpeechWindow;
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechCtor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (transcript) {
        // User reviews and confirms editable transcript before submitting
        setQuestion(transcript);
        setError(null);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError("Microphone access denied or unavailable");
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const speakAnswer = () => {
    if (!answer || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(answer.text));
  };

  return (
    <section
      className="rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4"
      aria-label="Ask the Match"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-[var(--kb-text)]">Ask the Match</h2>
        <span className="text-[11px] text-[var(--kb-muted)]">
          {speechSupported ? "Voice ready" : "Text query"}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setQuestion(s);
              void askQuestion(s);
            }}
            className="rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-2 py-1 text-[11px] text-[var(--kb-muted)] hover:text-[var(--kb-text)] transition-colors duration-150"
          >
            {s}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, overs, or wickets"
          aria-label="Ask a match question"
          className="flex-1 rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-2 text-sm text-[var(--kb-text)] placeholder:text-[var(--kb-muted)] focus:border-[var(--kb-accent)] focus:outline-none"
        />
        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={listening ? "Stop voice input" : "Start voice input"}
            title={listening ? "Stop listening" : "Voice input"}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-md border transition-colors duration-150 ${
              listening
                ? "border-[var(--kb-danger)] bg-[var(--kb-danger)]/15 text-[var(--kb-danger)]"
                : "border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          aria-label="Submit question"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-[var(--kb-accent)] text-[var(--kb-accent-fg)] hover:opacity-90 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {error && (
        <p className="mt-2 text-xs text-[var(--kb-danger)]" role="alert">
          {error}
        </p>
      )}
      {loading && (
        <p className="mt-2.5 text-xs text-[var(--kb-muted)]">Checking verified match facts...</p>
      )}

      {answer && (
        <div
          className={`mt-3 rounded-md border p-3 text-xs leading-relaxed ${
            answer.refused
              ? "border-amber-500/30 bg-amber-500/10 text-[var(--kb-text)]"
              : "border-[var(--kb-border)] bg-[var(--kb-bg)] text-[var(--kb-text)]"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p>{answer.text}</p>
              {typeof answer.asOfSeq === "number" && (
                <p className="mt-1 text-[10px] text-[var(--kb-muted)] tabular-nums">
                  Verified as of seq #{answer.asOfSeq}
                </p>
              )}
            </div>
            {typeof window !== "undefined" && "speechSynthesis" in window && (
              <button
                type="button"
                onClick={speakAnswer}
                className="shrink-0 rounded p-1 text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
                aria-label="Read answer aloud"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
