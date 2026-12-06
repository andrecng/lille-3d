"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, Mic, Square } from "lucide-react";
import type { AgentName } from "@/lib/types";
import styles from "./conversation.module.css";

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal?: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export { styles as conversationStyles };

const AGENT_DOT: Record<AgentName, string> = {
  Ingénieure: "#78e4e0",
  Chercheur: "#b0edc4",
  Designer: "#8ba6f7",
  Juriste: "#c4b5fd",
};

export function Composer({
  value,
  onChange,
  onSend,
  label,
  placeholder,
  busy = false,
  disabled = false,
  enableVoice = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: (value: string) => void;
  label: string;
  placeholder: string;
  busy?: boolean;
  disabled?: boolean;
  enableVoice?: boolean;
}) {
  const hint = useId();
  const canSend = !busy && !disabled && Boolean(value.trim());
  const voiceSupported = useSyncExternalStore(
    () => () => {},
    () => Boolean(enableVoice && getSpeechRecognitionCtor()),
    () => false
  );
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const baseTextRef = useRef("");

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = "fr-FR";
    recognition.continuous = false;
    recognition.interimResults = true;
    baseTextRef.current = value.trim();

    recognition.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const transcript = event.results[i]?.[0]?.transcript;
        if (transcript) parts.push(transcript);
      }
      const spoken = parts.join(" ").trim();
      const combined = baseTextRef.current
        ? `${baseTextRef.current} ${spoken}`
        : spoken;
      onChange(combined);
    };

    recognition.onerror = () => {
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <form
      className={styles.command}
      onSubmit={(event) => {
        event.preventDefault();
        if (listening) {
          recognitionRef.current?.stop();
          setListening(false);
        }
        if (canSend) onSend(value);
      }}
    >
      <div className={styles.inputSizer} data-value={value}>
        <textarea
          aria-label={label}
          aria-describedby={hint}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key !== "Enter" ||
              event.shiftKey ||
              event.nativeEvent.isComposing ||
              event.keyCode === 229
            ) {
              return;
            }
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
          disabled={disabled}
          placeholder={listening ? "Écoute en cours… parlez naturellement" : placeholder}
          enterKeyHint="send"
          rows={1}
        />
      </div>
      <span className="sr-only" id={hint}>
        Entrée pour envoyer. Maj et Entrée pour aller à la ligne.
      </span>
      {enableVoice && voiceSupported && (
        <button
          type="button"
          onClick={toggleVoice}
          disabled={disabled || busy}
          aria-label={listening ? "Arrêter la dictée vocale" : "Dicter à la voix"}
          title={listening ? "Arrêter la dictée vocale" : "Dicter à la voix"}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${
            listening
              ? "border-rose-400/60 bg-rose-500/20 text-rose-200 animate-pulse"
              : "border-[#ecf7f1]/12 bg-[#ecf7f1]/[0.05] text-[#8ca8a3] hover:border-[#b0edc4]/45 hover:text-[#b0edc4]"
          }`}
        >
          {listening ? (
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}
      <button
        type="submit"
        className={`${styles.primary} ${styles.send}`}
        aria-label="Envoyer"
        disabled={!canSend}
      >
        <ArrowUp size={17} aria-hidden="true" />
      </button>
    </form>
  );
}

export function Message({
  author,
  agentRole,
  children,
  after,
  animate = false,
  showAuthor = true,
}: {
  author: string;
  agentRole?: AgentName;
  children: ReactNode;
  after?: ReactNode;
  animate?: boolean;
  showAuthor?: boolean;
}) {
  return (
    <li
      className={`${styles.message} ${!agentRole ? styles.mine : ""} ${
        animate ? styles.arrival : ""
      }`}
    >
      <div className={styles.messageBody}>
        {agentRole && showAuthor ? (
          <p className={styles.author}>
            <span
              className={styles.authorDot}
              style={{ background: AGENT_DOT[agentRole] }}
              aria-hidden="true"
            />
            {author}
          </p>
        ) : (
          <p className="sr-only">{author}</p>
        )}
        <div className={styles.messageText}>{children}</div>
        {after}
      </div>
    </li>
  );
}

export function Thinking({ children }: { children: ReactNode }) {
  return (
    <p className={styles.thinking} role="status">
      <span className={styles.dots} aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {children}
    </p>
  );
}

export function Transcript({
  children,
  empty,
  thinking,
  follow,
}: {
  children: ReactNode;
  empty?: ReactNode;
  thinking?: ReactNode;
  follow: number;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [canJump, setCanJump] = useState(false);

  useLayoutEffect(() => {
    const scroller = viewport.current;
    const body = content.current;
    if (!scroller || !body) return;

    const keepBottom = () => {
      if (pinned.current) scroller.scrollTop = scroller.scrollHeight;
    };

    keepBottom();
    const observer = new ResizeObserver(keepBottom);
    observer.observe(scroller);
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    pinned.current = true;
    const scroller = viewport.current;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }, [follow]);

  return (
    <div className={styles.transcript}>
      <div
        ref={viewport}
        className={styles.scroller}
        tabIndex={0}
        role="region"
        aria-label="Historique de la conversation"
        onScroll={(event) => {
          const element = event.currentTarget;
          pinned.current =
            element.scrollHeight - element.clientHeight - element.scrollTop < 72;
          setCanJump(!pinned.current);
        }}
      >
        <div ref={content} className={styles.transcriptContent}>
          {empty}
          <div role="log" aria-label="Messages">
            <ol className={styles.messageList}>{children}</ol>
          </div>
          {thinking}
        </div>
      </div>
      <div className={styles.gradual} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      {canJump && (
        <button
          type="button"
          className={`${styles.secondary} ${styles.jump}`}
          onClick={() => {
            const scroller = viewport.current;
            if (!scroller) return;
            pinned.current = true;
            scroller.focus({ preventScroll: true });
            scroller.scrollTo({
              top: scroller.scrollHeight,
              behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                .matches
                ? "instant"
                : "smooth",
            });
          }}
        >
          <ArrowDown size={15} aria-hidden="true" /> Derniers messages
        </button>
      )}
    </div>
  );
}

function renderBold(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#ecf7f1]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-2.5">
      {text.split(/\n{2,}/).map((block, index) => {
        const lines = block.split("\n").filter((l) => l.trim().length > 0);
        const numbered =
          lines.length > 0 && lines.every((line) => /^\s*\d+\.\s+/.test(line));
        const bulleted =
          lines.length > 0 && lines.every((line) => /^\s*[-•*]\s+/.test(line));

        if (numbered || bulleted) {
          const List = numbered ? "ol" : "ul";
          return (
            <List
              key={index}
              className={`space-y-1.5 pl-4 ${
                numbered
                  ? "list-decimal"
                  : "list-disc marker:text-[#b0edc4]/70"
              }`}
            >
              {lines.map((line, lineIdx) => (
                <li key={lineIdx}>
                  {renderBold(line.replace(/^\s*(?:\d+\.|[-•*])\s+/, ""))}
                </li>
              ))}
            </List>
          );
        }

        return (
          <p key={index} className="whitespace-pre-wrap">
            {renderBold(block)}
          </p>
        );
      })}
    </div>
  );
}
