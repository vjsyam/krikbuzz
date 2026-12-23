"use client";
import { useRef, useState, useEffect } from "react";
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
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

export function useVoiceInput(setText: (s: string) => void, setError: (e: string | null) => void) {
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("en-IN");
  const [speechSupported, setSupported] = useState(false);
  const mic = useRef<SpeechRecognitionLike | null>(null);
  const timer = useRef<number>();
  const cancel = () => {
    const current = mic.current;
    mic.current = null;
    clearTimeout(timer.current);
    current?.abort();
    setListening(false);
  };
  useEffect(() => {
    const w = window as SpeechWindow;
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      clearTimeout(timer.current);
      const current = mic.current;
      mic.current = null;
      current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);
  const toggleVoice = () => {
    if (mic.current) {
      mic.current.stop();
      return;
    }
    const w = window as SpeechWindow;
    const Speech = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Speech) return;
    const r = new Speech();
    mic.current = r;
    r.lang = language;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (event) => {
      if (mic.current === r)
        setText(
          Array.from(event.results, (row) => row[0].transcript)
            .join(" ")
            .trim(),
        );
    };
    r.onerror = () => {
      if (mic.current === r) setError("Speech unavailable. Check microphone permission or type a question.");
    };
    r.onend = () => {
      if (mic.current === r) {
        clearTimeout(timer.current);
        mic.current = null;
        setListening(false);
      }
    };
    try {
      setError(null);
      r.start();
      setListening(true);
      timer.current = window.setTimeout(() => {
        cancel();
        setError("Listening timed out. Review the text or try again.");
      }, 20000);
    } catch {
      cancel();
      setError("Voice input could not start. Type your question instead.");
    }
  };
  return { speechSupported, listening, language, setLanguage, cancel, toggleVoice };
}
