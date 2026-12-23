"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, Send, AlertCircle } from "lucide-react";
import type { ChatMessageDTO } from "@krikbuzz/shared";
import { useMatchStore } from "@/store/useMatchStore";
import { apiFetch, ApiError } from "@/lib/api";

interface ChatPanelProps {
  matchId: string;
  token: string | null;
  messages: ChatMessageDTO[];
  onRequireAuth: () => void;
}

const MAX_LENGTH = 300;

export function ChatPanel({ matchId, token, messages, onRequireAuth }: ChatPanelProps) {
  const viewer = useMatchStore((s) => s.user?.id);
  const signedIn = useMatchStore((state) => Boolean(state.user));
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (nearBottomRef.current) setHasNewMessages(false);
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
  }, [messages.at(-1)?.id]);

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    nearBottomRef.current = true;
    setHasNewMessages(false);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!signedIn) {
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
        token,
      );
      setText("");
      jumpToBottom();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError(`Blocked by moderation: ${err.message}`);
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Rate limit reached: maximum 5 messages per 10 seconds");
      } else if (err instanceof ApiError && err.status === 503) {
        setError("Moderation is temporarily unavailable");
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
      className="relative flex h-[440px] flex-col rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] overflow-hidden"
      aria-label="Fan chat"
    >
      <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-4 py-3">
        <h2 className="text-sm font-medium text-[var(--kb-text)]">Fan chat</h2>
        <span className="text-[11px] text-[var(--kb-muted)]">5 / 10s · Moderated</span>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-3 space-y-2"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="py-12 text-center text-xs text-[var(--kb-muted)]">No messages yet</p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className="rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-[var(--kb-accent)]">
                  {msg.userName}
                  {viewer === msg.userId ? " · You" : ""}
                </span>
                <span className="text-[10px] text-[var(--kb-muted)] tabular-nums">
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-[var(--kb-text)] break-words whitespace-pre-wrap">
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
          className="absolute bottom-20 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-md bg-[var(--kb-accent)] px-3 py-1 text-xs font-medium text-[var(--kb-accent-fg)] shadow"
        >
          <ArrowDown className="h-3 w-3" />
          New messages
        </button>
      )}

      {error && (
        <div
          className="mx-3 mb-2 flex items-start gap-1.5 rounded-md border border-[var(--kb-danger)]/30 bg-[var(--kb-danger)]/10 px-2.5 py-2 text-xs text-[var(--kb-danger)]"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="border-t border-[var(--kb-border)] p-3 space-y-1.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_LENGTH}
            placeholder={signedIn ? "Write a message" : "Sign in to chat"}
            aria-label="Chat message"
            className="flex-1 rounded-md border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 py-2 text-sm text-[var(--kb-text)] placeholder:text-[var(--kb-muted)] focus:border-[var(--kb-accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-[var(--kb-accent)] text-[var(--kb-accent-fg)] hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center justify-between px-0.5 text-[10px] text-[var(--kb-muted)]">
          <span>Plain text only</span>
          <span className="tabular-nums">
            {text.length}/{MAX_LENGTH}
          </span>
        </div>
      </form>
    </section>
  );
}
