import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';

interface SpeechRecognitionResultItem {
  0?: { transcript?: string };
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  results?: ArrayLike<SpeechRecognitionResultItem>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

interface UseVoiceDictationOptions {
  lang: 'en' | 'bn';
  getCurrentText: () => string;
  setText: (next: string) => void;
}

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const mime of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function useVoiceDictation({ lang, getCurrentText, setText }: UseVoiceDictationOptions) {
  const bn = lang === 'bn';
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const baseTextRef = useRef<string>('');
  const maxTimerRef = useRef<number | null>(null);
  const forceMediaFallbackRef = useRef<boolean>(false);
  const latestTextGetterRef = useRef(getCurrentText);
  const textSetterRef = useRef(setText);

  latestTextGetterRef.current = getCurrentText;
  textSetterRef.current = setText;

  const supported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const hasSpeech = Boolean(getSpeechCtor());
    const hasMedia = Boolean(navigator?.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
    return hasSpeech || hasMedia;
  }, []);

  const releaseMediaResources = useCallback(() => {
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        releaseMediaResources();
      }
    } else {
      releaseMediaResources();
    }
    setIsListening(false);
    setStatusText(null);
  }, [releaseMediaResources]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort?.();
        } catch {
          // ignore
        }
      }
      releaseMediaResources();
    };
  }, [releaseMediaResources]);

  const startMediaRecorderFallback = useCallback(async () => {
    if (!navigator?.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorText(
        bn
          ? 'এই ব্রাউজারে মাইক্রোফোন রেকর্ডিং সাপোর্টেড নয় — Chrome বা Edge ব্যবহার করুন।'
          : 'Microphone capture is unavailable in this browser. Please try Chrome or Edge.'
      );
      setIsListening(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const mime = recorder.mimeType || mimeType || 'audio/webm';
        const chunks = [...audioChunksRef.current];
        releaseMediaResources();
        mediaRecorderRef.current = null;
        setIsListening(false);
        setStatusText(null);

        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 1600) {
          setErrorText(bn ? 'কোনো কথা রেকর্ড হয়নি — আবার চেষ্টা করুন।' : 'Audio too short — please speak again.');
          return;
        }

        try {
          setIsTranscribing(true);
          setStatusText(bn ? 'ভয়েস টেক্সটে রূপান্তর হচ্ছে…' : 'Transcribing voice…');
          const fd = new FormData();
          fd.append('audio', blob, mime.includes('mp4') ? 'voice.mp4' : 'voice.webm');
          fd.append('language', lang);
          const res = await apiFetch<{ transcript?: string; provider?: string }>('/api/v1/agent/transcribe', {
            method: 'POST',
            body: fd,
          });
          const transcript = (res.transcript || '').trim();
          if (transcript) {
            const prefix = baseTextRef.current;
            textSetterRef.current(prefix ? `${prefix} ${transcript}` : transcript);
            setErrorText(null);
          } else {
            setErrorText(
              bn
                ? 'কথা স্পষ্ট বোঝা যায়নি — মাইকের কাছে বলুন বা লিখে প্রশ্ন করুন।'
                : 'No clear speech recognized — please speak closer or type.'
            );
          }
        } catch {
          setErrorText(
            bn ? 'ভয়েস ট্রান্সক্রিপশন সার্ভারে সংযোগ ব্যর্থ হয়েছে।' : 'Voice transcription request failed.'
          );
        } finally {
          setIsTranscribing(false);
          setStatusText(null);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsListening(true);
      setStatusText(
        bn
          ? 'কথা বলুন… শেষ হলে আবার মাইক বোতামে চাপুন'
          : 'Recording audio… Click mic again when finished'
      );
      maxTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      }, 12000);
    } catch (err) {
      releaseMediaResources();
      setIsListening(false);
      setStatusText(null);
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorText(
          bn
            ? 'মাইক্রোফোন অনুমতি বন্ধ আছে — ব্রাউজার অ্যাড্রেস বার থেকে Mic Allow করুন।'
            : 'Microphone permission denied — please allow Mic access in your browser.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorText(
          bn ? 'ডিভাইসে কোনো মাইক্রোফোন পাওয়া যায়নি।' : 'No microphone hardware found on this device.'
        );
      } else {
        setErrorText(
          bn ? 'মাইক্রোফোন চালু করা যায়নি — সাইট পারমিশন চেক করুন।' : 'Could not open microphone.'
        );
      }
    }
  }, [bn, lang, releaseMediaResources]);

  const toggleListening = useCallback(() => {
    if (!supported || isTranscribing) return;
    setErrorText(null);

    if (isListening) {
      stopListening();
      return;
    }

    baseTextRef.current = latestTextGetterRef.current().trim();

    const SpeechRec = !forceMediaFallbackRef.current ? getSpeechCtor() : null;
    if (!SpeechRec) {
      void startMediaRecorderFallback();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = bn ? 'bn-BD' : 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      let switchingToFallback = false;

      rec.onresult = (event) => {
        const results = event?.results;
        if (!results) return;
        let combined = '';
        for (let i = 0; i < results.length; i += 1) {
          const chunk = results[i]?.[0]?.transcript || '';
          if (chunk) combined += `${chunk} `;
        }
        const clean = combined.trim();
        if (clean) {
          const prefix = baseTextRef.current;
          textSetterRef.current(prefix ? `${prefix} ${clean}` : clean);
        }
      };

      rec.onerror = (ev) => {
        const errCode = ev?.error || '';
        recognitionRef.current = null;
        if (errCode === 'network' || errCode === 'service-not-allowed') {
          // Seamless auto-fallback when Edge/Brave/offline blocks browser cloud speech servers
          forceMediaFallbackRef.current = true;
          switchingToFallback = true;
          setIsListening(false);
          void startMediaRecorderFallback();
          return;
        }
        setIsListening(false);
        setStatusText(null);
        if (errCode === 'not-allowed') {
          setErrorText(
            bn
              ? 'মাইক্রোফোন অনুমতি বন্ধ আছে — ব্রাউজার অ্যাড্রেস বার থেকে Mic Allow করুন।'
              : 'Microphone blocked — please allow Mic access in your browser.'
          );
        } else if (errCode === 'audio-capture') {
          setErrorText(bn ? 'কোনো মাইক্রোফোন ডিভাইস পাওয়া যায়নি।' : 'No microphone hardware detected.');
        } else if (errCode === 'no-speech') {
          setErrorText(
            bn ? 'কোনো কথা শোনা যায়নি — মাইকের কাছে স্পষ্ট বলুন।' : 'No speech heard — try speaking closer.'
          );
        } else if (errCode !== 'aborted') {
          setErrorText(bn ? `ভয়েস ত্রুটি: ${errCode}` : `Voice error: ${errCode}`);
        }
      };

      rec.onend = () => {
        if (switchingToFallback) return;
        recognitionRef.current = null;
        setIsListening(false);
        setStatusText(null);
      };

      recognitionRef.current = rec;
      setIsListening(true);
      setStatusText(
        bn ? 'শুনছি (বাংলা)… কথা বলুন, টেক্সট লাইভ উঠবে' : 'Listening (EN/Banglish)… Speak clearly'
      );
      rec.start();
    } catch {
      recognitionRef.current = null;
      forceMediaFallbackRef.current = true;
      void startMediaRecorderFallback();
    }
  }, [bn, isListening, isTranscribing, startMediaRecorderFallback, stopListening, supported]);

  return {
    supported,
    isListening,
    isTranscribing,
    statusText,
    errorText,
    toggleListening,
    stopListening,
  };
}
