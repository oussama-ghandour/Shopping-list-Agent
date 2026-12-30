import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const PREFS_KEY = 'cymbalmart_voice_prefs_v1';

function loadAutoSpeak(): boolean {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { autoSpeak?: boolean };
    return Boolean(parsed.autoSpeak);
  } catch {
    return false;
  }
}

function mapRecognitionError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. You can type your request below instead.';
    case 'no-speech':
      return 'No speech was detected. Try again or type your request below.';
    case 'audio-capture':
      return 'No microphone was found. Type your request below instead.';
    case 'network':
      return 'Browser speech recognition is unavailable right now. Please type below.';
    default:
      return 'Voice input stopped unexpectedly. You can type your request below.';
  }
}

export function useVoiceControl() {
  const [isRecognitionSupported] = useState<boolean>(
    () => getSpeechRecognitionConstructor() !== null
  );
  const [isSynthesisSupported] = useState<boolean>(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeakState] = useState<boolean>(() => loadAutoSpeak());

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  const setAutoSpeak = useCallback((next: boolean) => {
    setAutoSpeakState(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ autoSpeak: next }));
    } catch {
      // Ignore storage quota errors
    }
    if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!isSynthesisSupported || typeof window === 'undefined') return;
      const cleaned = text.replace(/\s+/g, ' ').trim();
      if (!cleaned) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = 'en-US';
      utterance.rate = 1;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [isSynthesisSupported]
  );

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  const startListening = useCallback(
    (onFinalTranscript: (transcript: string) => void) => {
      setError(null);
      const Ctor = getSpeechRecognitionConstructor();
      if (!Ctor) {
        setError('Voice input is not supported in this browser. Type your message below instead.');
        return;
      }

      // Stop TTS before listening so mic does not capture assistant audio
      stopSpeaking();

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
      }

      try {
        const rec = new Ctor();
        rec.lang = 'en-US';
        rec.interimResults = true;
        rec.continuous = false;

        let finalBuffer = '';

        rec.onresult = (event: SpeechRecognitionEventLike) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const chunk = event.results[i][0]?.transcript ?? '';
            if (event.results[i].isFinal) {
              finalBuffer += chunk;
            } else {
              interim += chunk;
            }
          }
          setInterimTranscript(interim.trim());
        };

        rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
          if (event.error !== 'aborted') {
            setError(mapRecognitionError(event.error));
          }
          setIsListening(false);
          setInterimTranscript('');
        };

        rec.onend = () => {
          setIsListening(false);
          setInterimTranscript('');
          const finalized = finalBuffer.trim();
          if (finalized) {
            onFinalTranscript(finalized);
          }
        };

        recognitionRef.current = rec;
        setIsListening(true);
        rec.start();
      } catch {
        setIsListening(false);
        setError('Could not start the microphone. Type your request below instead.');
      }
    },
    [stopSpeaking]
  );

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    isRecognitionSupported,
    isSynthesisSupported,
    isListening,
    isSpeaking,
    interimTranscript,
    error,
    clearError: () => setError(null),
    autoSpeak,
    setAutoSpeak,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
