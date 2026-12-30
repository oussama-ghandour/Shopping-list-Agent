import { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useVoiceControl } from '../hooks/useVoiceControl';
import {
  ASSISTANT_STARTERS,
  createAssistantWelcome,
  replyFromAssistant,
  type AssistantAction,
  type AssistantContext,
  type AssistantMessage,
} from '../lib/assistant';

interface AssistantWidgetProps {
  context: AssistantContext;
  onAction: (action: AssistantAction) => void;
}

const HISTORY_KEY = 'cymbalmart_assistant_history_v1';

function loadMessages(): AssistantMessage[] | null {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AssistantMessage[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function AssistantWidget({ context, onAction }: AssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>(
    () => loadMessages() ?? [createAssistantWelcome(context)]
  );
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const voice = useVoiceControl();

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
    voice.stopListening();
    voice.stopSpeaking();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const sendText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const { userMessage, assistantMessage } = replyFromAssistant(trimmed, context);
    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput('');
    voice.clearError();
    if (voice.autoSpeak) {
      voice.speak(assistantMessage.text);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendText(input);
  };

  const handleToggleMic = () => {
    if (voice.isListening) {
      voice.stopListening();
    } else {
      voice.startListening((transcript) => {
        sendText(transcript);
      });
    }
  };

  const handleReset = () => {
    voice.stopSpeaking();
    voice.stopListening();
    voice.clearError();
    setMessages([createAssistantWelcome(context)]);
  };

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6 print:hidden">
      {open ? (
        <section
          role="dialog"
          aria-label="CymbalMart Assistant"
          className="flex h-[540px] max-h-[calc(100vh-2rem)] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-[#DCE0DC] bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E5E7E5] bg-[#143D36] px-4 py-3 text-white">
            <div className="min-w-0">
              <h2 className="font-display text-base font-medium leading-tight">
                CymbalMart Assistant
              </h2>
              <p className="text-[11px] text-white/80">
                Voice &amp; text helper · No API key needed
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {voice.isSynthesisSupported && (
                <button
                  type="button"
                  onClick={() => voice.setAutoSpeak(!voice.autoSpeak)}
                  aria-label={voice.autoSpeak ? 'Mute voice replies' : 'Enable voice replies'}
                  title={voice.autoSpeak ? 'Voice replies on' : 'Voice replies off'}
                  className={`rounded-md p-1.5 transition-colors ${
                    voice.autoSpeak
                      ? 'bg-white/20 text-white'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {voice.autoSpeak ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset conversation"
                title="Reset conversation"
                className="rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close CymbalMart Assistant"
                className="rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-[#F8F9F8] px-4 py-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={msg.role === 'user' ? 'flex justify-end' : 'flex flex-col items-start gap-2'}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#143D36] text-white'
                      : 'border border-[#E5E7E5] bg-white text-[#1F2937]'
                  }`}
                >
                  <p>{msg.text}</p>
                  <div
                    className={`mt-1.5 flex items-center justify-between gap-3 text-[10px] ${
                      msg.role === 'user' ? 'text-white/70' : 'text-[#6B7280]'
                    }`}
                  >
                    <span>{msg.timestamp}</span>
                    {msg.role === 'assistant' && voice.isSynthesisSupported && (
                      <button
                        type="button"
                        onClick={() =>
                          voice.isSpeaking ? voice.stopSpeaking() : voice.speak(msg.text)
                        }
                        aria-label="Read reply aloud"
                        className="inline-flex items-center gap-1 font-medium text-[#143D36] hover:underline"
                      >
                        {voice.isSpeaking ? (
                          <>
                            <Square className="h-2.5 w-2.5 fill-current" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3 w-3" />
                            Read aloud
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {msg.role === 'assistant' && msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {msg.actions.map((action, idx) => (
                      <button
                        key={`${msg.id}-act-${idx}`}
                        type="button"
                        onClick={() => onAction(action)}
                        className="rounded-md border border-[#143D36]/30 bg-white px-2.5 py-1 text-xs font-medium text-[#143D36] transition-colors hover:border-[#143D36] hover:bg-[#E9F0EE]"
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {/* Voice Status / Fallback Banner */}
          {(voice.isListening || voice.isSpeaking || voice.error || !voice.isRecognitionSupported) && (
            <div className="border-t border-[#E5E7E5] bg-[#FAFAFA] px-3 py-2 text-[11px]">
              {voice.isListening ? (
                <div className="flex items-center justify-between gap-2 text-[#143D36]">
                  <span className="truncate font-medium">
                    Listening: {voice.interimTranscript || 'Speak your question now...'}
                  </span>
                  <button
                    type="button"
                    onClick={voice.stopListening}
                    className="shrink-0 font-medium underline"
                  >
                    Cancel
                  </button>
                </div>
              ) : voice.isSpeaking ? (
                <div className="flex items-center justify-between gap-2 text-[#143D36]">
                  <span className="font-medium">Reading reply aloud...</span>
                  <button
                    type="button"
                    onClick={voice.stopSpeaking}
                    className="shrink-0 font-medium underline"
                  >
                    Stop
                  </button>
                </div>
              ) : voice.error ? (
                <p role="alert" className="text-[#991B1B]">
                  {voice.error}
                </p>
              ) : (
                <p className="text-[#6B7280]">
                  Voice input isn’t supported in this browser — type your message below instead.
                </p>
              )}
            </div>
          )}

          {/* Quick Starters */}
          <div className="border-t border-[#E5E7E5] bg-white px-3 pt-2.5 pb-1">
            <div className="flex gap-1.5 overflow-x-auto pb-1.5">
              {ASSISTANT_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => sendText(starter)}
                  className="shrink-0 rounded-md border border-[#E5E7E5] bg-[#FAFAFA] px-2.5 py-1 text-[11px] text-[#374151] transition-colors hover:border-[#143D36] hover:text-[#143D36] whitespace-nowrap"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>

          {/* Input with Mic & Manual Text Fallback */}
          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-[#E5E7E5] bg-white p-3">
            <label htmlFor="cymbalmart-assistant-input" className="sr-only">
              Message CymbalMart Assistant
            </label>
            <input
              ref={inputRef}
              id="cymbalmart-assistant-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={voice.isListening ? 'Listening...' : 'Speak or type a question...'}
              className="flex-1 rounded-lg border border-[#D4D8D4] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#143D36] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#143D36]/20"
            />
            {voice.isRecognitionSupported ? (
              <button
                type="button"
                onClick={handleToggleMic}
                aria-label={voice.isListening ? 'Stop voice input' : 'Start voice input'}
                title={voice.isListening ? 'Stop listening' : 'Speak your question'}
                className={`inline-flex items-center justify-center rounded-lg border px-2.5 py-2 transition-colors ${
                  voice.isListening
                    ? 'border-[#991B1B] bg-[#991B1B] text-white'
                    : 'border-[#D4D8D4] bg-white text-[#374151] hover:border-[#143D36] hover:text-[#143D36]'
                }`}
              >
                {voice.isListening ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled
                aria-label="Voice input unavailable in this browser"
                title="Voice input unavailable — use text input"
                className="inline-flex cursor-not-allowed items-center justify-center rounded-lg border border-[#E5E7E5] bg-[#F4F6F4] px-2.5 py-2 text-[#9CA3AF]"
              >
                <MicOff className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              aria-label="Send message"
              className="inline-flex items-center justify-center rounded-lg bg-[#143D36] px-3 py-2 text-white transition-colors hover:bg-[#0E2C27]"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#143D36] px-4 py-2.5 text-sm font-medium text-white shadow-lg transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#0E2C27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#143D36] whitespace-nowrap"
        >
          <MessageSquare className="h-4 w-4" />
          CymbalMart Assistant
        </button>
      )}
    </div>
  );
}
