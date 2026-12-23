"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, MessageSquare, Send, ShieldAlert } from "lucide-react";
import type { ChatMessageDTO } from "@krikbuzz/shared";
import { apiFetch, ApiError } from "@/lib/api";

interface ChatPanelProps {
  matchId: string;
  token: string | null;
  messages: ChatMessageDTO[];
  onRequireAuth: () => void;
}

const MAX_LENGTH = 300;

export function ChatPanel({ matchId, token, messages, onRequireAuth }: ChatPanelProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distanceFromBottom < 48;
    if (nearBottomRef.current) {
      setHasNewMessages(false);
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messages.length === 0) return;
    if (nearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setHasNewMessages(false);
    } else {
      setHasNewMessages(true);
    }
  }, [messages.length]);

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    nearBottomRef.current = true;
    setHasNewMessages(false);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      await apiFetch(
        `/api/matches/${encodeURIComponent(matchId)}/chat`,
        {
          method: "POST",
          body: JSON.stringify({ text: trimmed }),
        },
        token
      );
      setText("");
      jumpToBottom();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError(`Blocked by moderation: ${err.message}`);
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Rate limited: maximum 5 messages per 10 seconds.");
      } else if (err instanceof ApiError && err.status === 503) {
        setError("Moderation is temporarily unavailable. Please try again shortly.");
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Failed to send message");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      className="relative flex h-[460px] flex-col rounded-xl border border-stadium-border bg-stadium-surface overflow-hidden"
      aria-label="Live match chat"
    >
      <div className="flex items-center justify-between border-b border-stadium-border px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-white">Fan Chat</h2>
        </div>
        <span className="text-[11px] text-stadium-muted">5 msgs / 10s · Moderated</span>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="py-12 text-center text-xs text-stadium-muted">
            No messages yet. Share your take on the match!
          </p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="rounded-lg bg-stadium-elevated/60 px-3 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-300">{msg.userName}</span>
                <span className="text-[10px] text-stadium-muted tabular-nums">
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {/* Rendered strictly as plain text (XSS-safe) */}
              <p className="mt-0.5 text-sm text-slate-100 break-words whitespace-pre-wrap">
                {msg.text}
              </p>
            </div>
          ))
        )}
      </div>

      {hasNewMessages && (
        <button
          type="button"
          onClick={jumpToBottom}
          className="absolute bottom-20 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-xs font-semibold text-stadium-bg shadow-lg hover:bg-emerald-400"
        >
          <ArrowDown className="h-3 w-3" />
          New messages
        </button>
      )}

      {error && (
        <div
          className="mx-3 mb-2 flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-200"
          role="alert"
        >
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="border-t border-stadium-border p-3 space-y-1.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_LENGTH}
            placeholder={token ? "Write a message..." : "Sign in to join chat..."}
            aria-label="Chat message"
            className="flex-1 rounded-lg border border-stadium-border bg-stadium-bg px-3 py-2 text-sm text-slate-100 placeholder:text-stadium-muted focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-3 py-2 text-stadium-bg hover:bg-emerald-400 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center justify-between px-0.5 text-[10px] text-stadium-muted">
          <span>Plain text only (no HTML)</span>
          <span className={text.length >= 280 ? "text-amber-300 tabular-nums" : "tabular-nums"}>
            {text.length}/{MAX_LENGTH}
          </span>
        </div>
      </form>
    </section>
  );
}
