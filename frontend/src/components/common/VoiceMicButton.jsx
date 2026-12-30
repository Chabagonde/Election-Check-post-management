import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import toast from 'react-hot-toast';

const VOICE_LANGUAGES = [
  { code: 'kn-IN', label: 'ಕನ್ನಡ (kn-IN)' },
  { code: 'hi-IN', label: 'हिन्दी (hi-IN)' },
  { code: 'en-IN', label: 'English (en-IN)' },
];

const getSpeechRecognitionCtor = () => {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

export default function VoiceMicButton({
  onTranscript,
  defaultLang = 'kn-IN',
  className = '',
}) {
  const [lang, setLang] = useState(defaultLang);
  const [listening, setListening] = useState(false);
  const [supported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setListening(false);
  };

  const handleToggle = () => {
    if (listening) {
      stopListening();
      return;
    }

    const SpeechRecognition = getSpeechRecognitionCtor();
    if (!SpeechRecognition) {
      toast.error('Voice-to-text is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      const chunks = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal && event.results[i][0]?.transcript) {
          chunks.push(event.results[i][0].transcript.trim());
        }
      }
      const combined = chunks.filter(Boolean).join(' ').trim();
      if (combined && typeof onTranscript === 'function') {
        onTranscript(combined);
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        toast.error('Microphone permission denied. Allow mic access to use voice typing.');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        toast.error(`Voice input error: ${event.error}`);
      }
      setListening(false);
      recognitionRef.current = null;
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      toast.error('Could not start microphone listening.');
    }
  };

  if (!supported) {
    return (
      <span
        className={`inline-flex items-center rounded-sm border border-[#D7C9BA] bg-[#FAF7F2] px-2 py-1 text-[10px] font-medium text-[#6D4C41] ${className}`}
      >
        Voice typing unavailable (use Chrome / Edge)
      </span>
    );
  }

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <select
        value={lang}
        disabled={listening}
        onChange={(e) => setLang(e.target.value)}
        aria-label="Voice input language"
        className="min-h-[34px] rounded-sm border border-[#C8B29A] bg-white px-2 text-[10px] font-bold text-[#3E2723] focus:border-[#4E342E] focus:outline-none disabled:bg-[#EFE6D8]"
      >
        {VOICE_LANGUAGES.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={handleToggle}
        title={listening ? 'Stop listening' : `Speak notes in ${lang}`}
        aria-label={listening ? 'Stop voice typing' : 'Start voice typing'}
        className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-sm border px-2.5 text-[10px] font-bold transition-colors ${
          listening
            ? 'animate-pulse border-[#B91C1C] bg-[#B91C1C] text-white'
            : 'border-[#5D4037] bg-[#F5EFE6] text-[#3E2723] hover:bg-[#4E342E] hover:text-white'
        }`}
      >
        {listening ? (
          <>
            <MicOff className="h-3.5 w-3.5 shrink-0" />
            <span>Listening...</span>
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5 shrink-0" />
            <span>Voice</span>
          </>
        )}
      </button>
    </div>
  );
}
