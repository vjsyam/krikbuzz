"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Mic, MicOff, Sparkles, Volume2, Send } from "lucide-react";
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

export function AskMatchPanel({ matchId, token, onRequireAuth }: AskMatchPanelProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<{
    text: string;
    grounded?: boolean;
    refused?: boolean;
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
        grounded?: boolean;
        refused?: boolean;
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
        grounded: res.grounded,
        refused: res.refused,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to query match analyst");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(question);
  };

  // Bonus B3: Voice input via Web Speech API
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
        // Place transcript in editable input so user confirms before sending
        setQuestion(transcript);
        setError(null);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError("Voice capture failed or was denied by the browser.");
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
    const utterance = new SpeechSynthesisUtterance(answer.text);
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <section
      className="rounded-xl border border-stadium-border bg-stadium-surface p-4"
      aria-label="Ask the Match AI"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">Ask the Match</h2>
        </div>
        <span className="text-[11px] text-stadium-muted">Grounded in DB facts · Voice ready</span>
      </div>

      <p className="mt-1.5 text-xs text-stadium-muted">
        Ask about score, overs, top scorer, or wickets. Unsupported questions are safely refused.
      </p>

      <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. Who has scored the most runs?"
          aria-label="Ask a question about this match"
          className="flex-1 rounded-lg border border-stadium-border bg-stadium-bg px-3 py-2 text-sm text-slate-100 placeholder:text-stadium-muted focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
        />
        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            aria-label={listening ? "Stop voice input" : "Ask with voice"}
            title={listening ? "Stop listening" : "Ask with voice"}
            className={`inline-flex items-center justify-center rounded-lg border px-3 py-2 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
              listening
                ? "border-rose-400 bg-rose-500/20 text-rose-200 animate-pulse"
                : "border-stadium-border bg-stadium-elevated text-slate-200 hover:border-emerald-500/50"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          aria-label="Submit question"
          className="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-3 py-2 text-stadium-bg hover:bg-emerald-400 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {error && (
        <p className="mt-2.5 text-xs text-rose-300" role="alert">
          {error}
        </p>
      )}

      {loading && (
        <p className="mt-3 text-xs text-stadium-muted">Checking verified match data...</p>
      )}

      {answer && (
        <div
          className={`mt-3 rounded-lg border p-3 text-sm leading-relaxed ${
            answer.refused
              ? "border-amber-500/30 bg-amber-500/10 text-amber-100"
              : "border-emerald-500/25 bg-emerald-500/10 text-slate-100"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p>{answer.text}</p>
            {typeof window !== "undefined" && "speechSynthesis" in window && (
              <button
                type="button"
                onClick={speakAnswer}
                className="shrink-0 rounded p-1 text-stadium-muted hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                aria-label="Read answer aloud"
                title="Read answer aloud"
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
