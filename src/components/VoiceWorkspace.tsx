import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  Radio,
  Send,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest, getAuthToken } from '../lib/api';
import { COPY } from '../lib/i18n';
import { MarkdownRenderer } from './MarkdownRenderer';
import type { Language, UserProfile } from '../types/hassan';

const VOICE_ACTORS = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;

interface VoiceWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
}

interface CallTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (ev: {
    resultIndex?: number;
    results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
  }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

function getSpeechRecConstructor(): (new () => SpeechRecInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, (new () => SpeechRecInstance) | undefined>;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

// Resamples Float32 audio from device native sampleRate (e.g., 48000 / 44100 Hz) to exact 16kHz 16-bit PCM
function downsampleToPcm16Base64(input: Float32Array, inputSampleRate: number, targetSampleRate = 16000): string {
  let samples: Float32Array;
  if (inputSampleRate === targetSampleRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetSampleRate;
    const newLength = Math.max(1, Math.round(input.length / ratio));
    samples = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = input[idx] ?? 0;
      const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
      samples[i] = s0 + (s1 - s0) * frac;
    }
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function formatCallDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VoiceWorkspace: React.FC<VoiceWorkspaceProps> = ({
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';

  const [activeTab, setActiveTab] = useState<'call' | 'message'>('call');
  const [voice, setVoice] = useState<string>('Kore');
  const [callLang, setCallLang] = useState<Language>(language);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const unlockCtxRef = useRef<AudioContext | null>(null);

  // Voice Message & Transcribe state
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [transcribingFile, setTranscribingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const msgRecRef = useRef<SpeechRecInstance | null>(null);

  // Live Phone Call state
  const [callState, setCallState] = useState<'idle' | 'connecting' | 'active'>('idle');
  const [callMode, setCallMode] = useState<'live-ws' | 'hands-free'>('live-ws');
  const [callPhase, setCallPhase] = useState<'listening' | 'thinking' | 'speaking' | 'muted'>('listening');
  const [muted, setMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micGranted, setMicGranted] = useState<boolean | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callTurns, setCallTurns] = useState<CallTurn[]>([]);
  const [liveDraftText, setLiveDraftText] = useState('');
  const [callTypedInput, setCallTypedInput] = useState('');
  const [callError, setCallError] = useState<string | null>(null);
  const [callStatusNote, setCallStatusNote] = useState<string | null>(null);
  const [recordingClip, setRecordingClip] = useState(false);

  const callActiveRef = useRef(false);
  const mutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const callTurnsRef = useRef<CallTurn[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const liveReadyRef = useRef(false);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const silenceGainRef = useRef<GainNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeOutputSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const handsFreeRecRef = useRef<SpeechRecInstance | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const pendingInputTextRef = useRef('');
  const pendingOutputTextRef = useRef('');

  const speechSupported = Boolean(getSpeechRecConstructor());

  useEffect(() => {
    setCallLang(language);
  }, [language]);

  useEffect(() => {
    mutedRef.current = muted;
    if (callActiveRef.current) {
      setCallPhase(muted ? 'muted' : 'listening');
    }
    if (muted) setMicLevel(0);
  }, [muted]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (audioElRef.current) {
      audioElRef.current.muted = speakerMuted;
    }
    if (speakerMuted) {
      stopAllOutputAudio();
    }
  }, [speakerMuted]);

  useEffect(() => {
    callTurnsRef.current = callTurns;
  }, [callTurns]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    return () => {
      msgRecRef.current?.stop();
      teardownCall();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unlockBrowserAudio = () => {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!unlockCtxRef.current || unlockCtxRef.current.state === 'closed') {
          unlockCtxRef.current = new AudioCtx();
        }
        if (unlockCtxRef.current.state === 'suspended') {
          unlockCtxRef.current.resume().catch(() => {});
        }
      }
      if (audioElRef.current) {
        audioElRef.current.muted = false;
        audioElRef.current.volume = 1;
      }
    } catch {
      // Non-fatal
    }
  };

  // Gentle soft phone ringtone chime when dialing
  const playDialChime = (ctx: AudioContext | null) => {
    if (!ctx || ctx.state === 'closed' || speakerMutedRef.current) return;
    try {
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(440, now);
      osc2.frequency.setValueAtTime(480, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.48);
      osc2.stop(now + 0.48);
    } catch {
      // Ignore oscillator errors
    }
  };

  const speakWithBrowser = (text: string, onDone?: () => void) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || speakerMutedRef.current) {
      onDone?.();
      return;
    }
    const clean = text.replace(/[#*`]/g, '').trim();
    if (!clean) {
      onDone?.();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const hasUrduChars = /[\u0600-\u06FF]/.test(clean);
    const targetLang = hasUrduChars || callLang === 'ur' ? 'ur' : 'en';
    utterance.lang = targetLang === 'ur' ? 'ur-PK' : 'en-US';
    utterance.rate = 1;

    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      const preferred =
        voices.find((v) => v.lang.toLowerCase().startsWith(targetLang)) ||
        (targetLang === 'ur' ? voices.find((v) => v.lang.toLowerCase().startsWith('hi')) : null) ||
        voices[0];
      if (preferred) utterance.voice = preferred;
    }

    let finished = false;
    const finalize = () => {
      if (finished) return;
      finished = true;
      setSpeaking(false);
      onDone?.();
    };

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = finalize;
    utterance.onerror = finalize;

    window.speechSynthesis.speak(utterance);
    if (typeof window.speechSynthesis.resume === 'function') {
      window.speechSynthesis.resume();
    }
  };

  const playMountedAudioDataUrl = (url: string, fallbackText?: string, onDone?: () => void) => {
    if (speakerMutedRef.current) {
      onDone?.();
      return;
    }
    const el = audioElRef.current;
    if (!el) {
      if (fallbackText) speakWithBrowser(fallbackText, onDone);
      else onDone?.();
      return;
    }

    el.pause();
    el.currentTime = 0;
    el.src = url;
    el.muted = false;
    el.volume = 1;

    let doneCalled = false;
    const handleFinish = () => {
      if (doneCalled) return;
      doneCalled = true;
      setSpeaking(false);
      onDone?.();
    };

    el.onended = handleFinish;
    el.onerror = () => {
      if (fallbackText) speakWithBrowser(fallbackText, onDone);
      else handleFinish();
    };

    setSpeaking(true);
    el.play().catch(() => {
      if (fallbackText) speakWithBrowser(fallbackText, onDone);
      else handleFinish();
    });
  };

  const stopAllOutputAudio = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    for (const src of activeOutputSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    activeOutputSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setSpeaking(false);
  };

  // Voice Message Dictation
  const toggleMic = () => {
    const SpeechRec = getSpeechRecConstructor();
    if (!SpeechRec) {
      setError(
        isUr
          ? 'اس براؤزر میں مائیک اسپیچ دستیاب نہیں ہے۔ آپ نیچے لکھ کر یا آڈیو فائل اپلوڈ کر کے بات کر سکتے ہیں۔'
          : 'Live microphone speech recognition is not supported by this browser. You can type below or upload an audio file.'
      );
      return;
    }

    if (listening) {
      msgRecRef.current?.stop();
      setListening(false);
      return;
    }

    setError(null);
    const rec = new SpeechRec();
    rec.lang = language === 'ur' ? 'ur-PK' : 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (event) => {
      let text = '';
      for (let i = 0; i < event.results.length; i++) {
        text += event.results[i][0].transcript + ' ';
      }
      setTranscript(text.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    msgRecRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleSubmitVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!transcript.trim() || loading) return;

    unlockBrowserAudio();
    setLoading(true);
    setError(null);
    setAudioDataUrl(null);
    setSpeechNotice(null);

    try {
      const res = await apiRequest<{
        reply: string;
        audioDataUrl: string | null;
        fallbackToBrowserSpeech: boolean;
        speechNotice?: string;
        creditsRemaining: number;
      }>('/api/ai/voice/respond', {
        method: 'POST',
        body: JSON.stringify({ transcript, language, voice }),
      });

      setReply(res.reply);
      setAudioDataUrl(res.audioDataUrl);
      setSpeechNotice(res.speechNotice || null);
      onCreditsUpdated(res.creditsRemaining);

      if (res.audioDataUrl) {
        playMountedAudioDataUrl(res.audioDataUrl, res.reply);
      } else {
        speakWithBrowser(res.reply);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    if (file.size > 3_500_000) {
      setError('Audio file must be under 3.5 MB.');
      return;
    }

    setTranscribingFile(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultStr = String(reader.result || '');
        const base64Audio = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
        const res = await apiRequest<{ transcript: string; creditsRemaining: number }>('/api/ai/voice/transcribe', {
          method: 'POST',
          body: JSON.stringify({ base64Audio, mimeType: file.type || 'audio/mp3' }),
        });
        setTranscript(res.transcript);
        onCreditsUpdated(res.creditsRemaining);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Audio transcription failed.');
      } finally {
        setTranscribingFile(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // --- Live Phone Call Engine ---
  const appendCallTurn = (role: 'user' | 'assistant', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setCallTurns((prev) => [...prev.slice(-30), { id: `${Date.now()}-${Math.random()}`, role, text: clean }]);
  };

  const flushPendingLiveTranscripts = () => {
    if (pendingInputTextRef.current.trim()) {
      appendCallTurn('user', pendingInputTextRef.current);
      pendingInputTextRef.current = '';
    }
    if (pendingOutputTextRef.current.trim()) {
      appendCallTurn('assistant', pendingOutputTextRef.current);
      pendingOutputTextRef.current = '';
    }
  };

  const schedule24kPcmChunk = (base64Pcm: string) => {
    if (speakerMutedRef.current) return;
    const ctx = outputAudioCtxRef.current;
    if (!ctx || ctx.state === 'closed') return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const floatData = pcm16Base64ToFloat32(base64Pcm);
    if (floatData.length === 0) return;

    const buffer = ctx.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeOutputSourcesRef.current.add(source);
    setSpeaking(true);
    setCallPhase('speaking');

    source.onended = () => {
      activeOutputSourcesRef.current.delete(source);
      if (activeOutputSourcesRef.current.size === 0 && callActiveRef.current) {
        setSpeaking(false);
        setCallPhase(mutedRef.current ? 'muted' : 'listening');
      }
    };

    source.start(startAt);
  };

  const cleanupMediaAndLiveAudio = () => {
    try {
      handsFreeRecRef.current?.stop();
    } catch {
      // Ignore
    }
    handsFreeRecRef.current = null;

    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      try {
        mediaRecRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecRef.current = null;

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (silenceGainRef.current) {
      try {
        silenceGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      silenceGainRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== 'closed') {
      inputAudioCtxRef.current.close().catch(() => {});
    }
    inputAudioCtxRef.current = null;

    if (outputAudioCtxRef.current && outputAudioCtxRef.current.state !== 'closed') {
      outputAudioCtxRef.current.close().catch(() => {});
    }
    outputAudioCtxRef.current = null;
  };

  const teardownCall = () => {
    callActiveRef.current = false;
    liveReadyRef.current = false;
    setMicLevel(0);
    setRecordingClip(false);

    if (callTimerRef.current !== null) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'end' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    stopAllOutputAudio();
    cleanupMediaAndLiveAudio();
    flushPendingLiveTranscripts();
    setLiveDraftText('');
    setCallState('idle');
    setCallPhase('listening');
  };

  const armHandsFreeRecognition = () => {
    if (!callActiveRef.current || mutedRef.current) return;
    const SpeechRec = getSpeechRecConstructor();
    if (!SpeechRec) return;

    try {
      handsFreeRecRef.current?.stop();
    } catch {
      // Ignore
    }

    const rec = new SpeechRec();
    rec.lang = callLang === 'ur' ? 'ur-PK' : 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    let finalCaptured = '';
    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex ?? 0; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalCaptured += chunk + ' ';
        } else {
          interim += chunk + ' ';
        }
      }
      setLiveDraftText((finalCaptured + interim).trim());
    };

    rec.onend = () => {
      const spoken = finalCaptured.trim();
      setLiveDraftText('');
      if (!callActiveRef.current) return;
      if (spoken) {
        void sendHandsFreeTurn(spoken);
      } else if (!mutedRef.current) {
        window.setTimeout(() => {
          if (callActiveRef.current && !mutedRef.current) {
            armHandsFreeRecognition();
          }
        }, 250);
      }
    };

    rec.onerror = () => setLiveDraftText('');

    handsFreeRecRef.current = rec;
    setCallPhase('listening');
    try {
      rec.start();
    } catch {
      // Ignore start race
    }
  };

  const sendHandsFreeTurn = async (userText: string) => {
    const cleaned = userText.trim();
    if (!cleaned || !callActiveRef.current) return;

    try {
      handsFreeRecRef.current?.stop();
    } catch {
      // Ignore
    }

    appendCallTurn('user', cleaned);
    setCallPhase('thinking');
    setCallError(null);

    try {
      const historyPayload = callTurnsRef.current.slice(-10).map((item) => ({
        role: item.role,
        content: item.text,
      }));
      const res = await apiRequest<{
        reply: string;
        audioDataUrl: string | null;
        creditsRemaining: number;
      }>('/api/ai/voice/respond', {
        method: 'POST',
        body: JSON.stringify({
          transcript: cleaned,
          history: historyPayload,
          language: callLang,
          voice,
        }),
      });

      if (!callActiveRef.current) return;
      onCreditsUpdated(res.creditsRemaining);
      appendCallTurn('assistant', res.reply);
      setCallPhase('speaking');

      const afterSpeak = () => {
        if (!callActiveRef.current) return;
        setCallPhase(mutedRef.current ? 'muted' : 'listening');
        if (!mutedRef.current) {
          armHandsFreeRecognition();
        }
      };

      if (res.audioDataUrl) {
        playMountedAudioDataUrl(res.audioDataUrl, res.reply, afterSpeak);
      } else {
        speakWithBrowser(res.reply, afterSpeak);
      }
    } catch (err) {
      if (!callActiveRef.current) return;
      setCallError(err instanceof Error ? err.message : 'Call reply failed.');
      setCallPhase(mutedRef.current ? 'muted' : 'listening');
      if (!mutedRef.current) {
        armHandsFreeRecognition();
      }
    }
  };

  const switchToHandsFreeCall = (reason?: string, skipGreeting = false) => {
    if (!callActiveRef.current) return;
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }

    setCallMode('hands-free');
    setCallState('active');
    if (reason) {
      setCallStatusNote(
        isUr
          ? 'فون کال کنیکٹ ہے — آپ بولیں، AI خود سن کر جواب دے گا (یا نیچے "بول کر بھیجیں" دبائیں)۔'
          : 'Phone call connected — speak naturally and HASSAN AI will listen and speak right back.'
      );
    }

    if (skipGreeting || callTurnsRef.current.length > 0) {
      if (!mutedRef.current) armHandsFreeRecognition();
      return;
    }

    const greeting =
      callLang === 'ur'
        ? 'السلام علیکم! میں حسن اے آئی بول رہا ہوں، بتائیں آج میں آپ کی کیا مدد کر سکتا ہوں؟'
        : 'Assalam-o-Alaikum! This is HASSAN AI on the line. How can I help you today?';
    appendCallTurn('assistant', greeting);
    setCallPhase('speaking');
    speakWithBrowser(greeting, () => {
      if (callActiveRef.current && !mutedRef.current) {
        armHandsFreeRecognition();
      }
    });
  };

  const startVoiceCall = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (callState !== 'idle') return;

    const token = getAuthToken();
    if (!token) {
      onRequireAuth();
      return;
    }

    unlockBrowserAudio();
    setCallError(null);
    setCallStatusNote(null);
    setCallTurns([]);
    setCallSeconds(0);
    setMuted(false);
    mutedRef.current = false;
    setCallState('connecting');
    setCallPhase('listening');
    callActiveRef.current = true;
    liveReadyRef.current = false;
    pendingInputTextRef.current = '';
    pendingOutputTextRef.current = '';

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (AudioCtx) {
      try {
        // Use native hardware sample rate for mic capture so ALL browsers (Android/iOS/Firefox/Chrome) accept it!
        inputAudioCtxRef.current = new AudioCtx();
        inputAudioCtxRef.current.resume().catch(() => {});
      } catch {
        inputAudioCtxRef.current = null;
      }

      try {
        outputAudioCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      } catch {
        try {
          outputAudioCtxRef.current = new AudioCtx();
        } catch {
          outputAudioCtxRef.current = null;
        }
      }
      if (outputAudioCtxRef.current) {
        outputAudioCtxRef.current.resume().catch(() => {});
        playDialChime(outputAudioCtxRef.current);
      }
    }

    // Request microphone access cleanly
    let micStream: MediaStream | null = null;
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = micStream;
        setMicGranted(true);
      } catch {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaStreamRef.current = micStream;
          setMicGranted(true);
        } catch {
          setMicGranted(false);
          setCallStatusNote(
            isUr
              ? 'براؤزر نے مائیک کی اجازت نہیں دی — نیچے باکس میں لکھیں یا "مائیک اجازت دیں" چیک کریں، AI بول کر جواب دے گا۔'
              : 'Microphone permission was not granted — allow mic in browser settings or type below so AI speaks back.'
          );
        }
      }
    } else {
      setMicGranted(false);
    }

    if (!callActiveRef.current) {
      cleanupMediaAndLiveAudio();
      return;
    }

    callTimerRef.current = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);

    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}/ws/voice-call?token=${encodeURIComponent(token)}&voice=${encodeURIComponent(voice)}&lang=${encodeURIComponent(callLang)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    setCallMode('live-ws');

    ws.onmessage = (event) => {
      if (!callActiveRef.current) return;
      let msg: {
        type?: string;
        audio?: string;
        text?: string;
        creditsRemaining?: number;
        message?: string;
        reason?: string;
      };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'ready') {
        liveReadyRef.current = true;
        setCallState('active');
        setCallPhase('speaking');
        if (typeof msg.creditsRemaining === 'number') {
          onCreditsUpdated(msg.creditsRemaining);
        }

        const inCtx = inputAudioCtxRef.current;
        if (micStream && inCtx) {
          try {
            if (inCtx.state === 'suspended') {
              inCtx.resume().catch(() => {});
            }
            const src = inCtx.createMediaStreamSource(micStream);
            const proc = inCtx.createScriptProcessor(4096, 1, 1);
            // Tiny non-zero gain keeps Chrome/Android/Safari ticking onaudioprocess WITHOUT audible echo
            const silentGain = inCtx.createGain();
            silentGain.gain.value = 0.0001;

            sourceNodeRef.current = src;
            processorRef.current = proc;
            silenceGainRef.current = silentGain;

            src.connect(proc);
            proc.connect(silentGain);
            silentGain.connect(inCtx.destination);

            let ticksSeen = 0;
            let nonZeroTicks = 0;
            let switchedToFallback = false;
            const watchdog = window.setTimeout(() => {
              if (
                !switchedToFallback &&
                (ticksSeen === 0 || nonZeroTicks === 0) &&
                callActiveRef.current &&
                liveReadyRef.current &&
                micStream
              ) {
                switchedToFallback = true;
                switchToHandsFreeCall('Switched to reliable mic mode', true);
              }
            }, 3000);

            proc.onaudioprocess = (ev) => {
              ticksSeen += 1;
              if (!callActiveRef.current || mutedRef.current || !liveReadyRef.current) return;
              if (inCtx.state === 'suspended') {
                inCtx.resume().catch(() => {});
              }
              if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

              const raw = ev.inputBuffer.getChannelData(0);
              let sumSq = 0;
              let peak = 0;
              for (let i = 0; i < raw.length; i += 4) {
                const abs = Math.abs(raw[i]);
                if (abs > peak) peak = abs;
                sumSq += raw[i] * raw[i];
              }
              if (peak > 0.0001) {
                nonZeroTicks += 1;
                if (nonZeroTicks === 1) window.clearTimeout(watchdog);
              }
              const rms = Math.sqrt(sumSq / (raw.length / 4));
              setMicLevel(Math.min(100, Math.round(rms * 900)));

              // Gentle preamp boost for quiet mobile mics with soft clipping guard
              const gain = peak > 0.001 && peak < 0.35 ? Math.min(3.5, 0.45 / peak) : 1;
              let pcmInput: Float32Array = raw;
              if (gain > 1.05) {
                const boosted = new Float32Array(raw.length);
                for (let i = 0; i < raw.length; i++) {
                  const v = raw[i] * gain;
                  boosted[i] = v > 0.98 ? 0.98 : v < -0.98 ? -0.98 : v;
                }
                pcmInput = boosted;
              }

              const pcmBase64 = downsampleToPcm16Base64(pcmInput, inCtx.sampleRate, 16000);
              try {
                wsRef.current.send(JSON.stringify({ audio: pcmBase64 }));
              } catch {
                // ignore transient send error
              }
            };
          } catch {
            switchToHandsFreeCall('Hands-free mic mode', true);
          }
        }
      } else if (msg.type === 'audio' && msg.audio) {
        schedule24kPcmChunk(msg.audio);
      } else if (msg.type === 'inputTranscript' && msg.text) {
        pendingInputTextRef.current += msg.text;
        setLiveDraftText(pendingInputTextRef.current);
      } else if (msg.type === 'outputTranscript' && msg.text) {
        if (pendingInputTextRef.current.trim()) {
          appendCallTurn('user', pendingInputTextRef.current);
          pendingInputTextRef.current = '';
          setLiveDraftText('');
        }
        pendingOutputTextRef.current += msg.text;
      } else if (msg.type === 'turnComplete') {
        flushPendingLiveTranscripts();
        setLiveDraftText('');
        if (activeOutputSourcesRef.current.size === 0) {
          setCallPhase(mutedRef.current ? 'muted' : 'listening');
        }
      } else if (msg.type === 'interrupted') {
        stopAllOutputAudio();
        flushPendingLiveTranscripts();
        setCallPhase(mutedRef.current ? 'muted' : 'listening');
      } else if (msg.type === 'fallback') {
        switchToHandsFreeCall(msg.reason, false);
      } else if (msg.type === 'error') {
        setCallError(msg.message || 'Voice call error.');
        teardownCall();
      } else if (msg.type === 'closed') {
        if (callActiveRef.current) {
          switchToHandsFreeCall('Reconnecting to hands-free voice call...', true);
        }
      }
    };

    ws.onerror = () => {
      if (callActiveRef.current && !liveReadyRef.current) {
        switchToHandsFreeCall('Hands-free call active', false);
      }
    };
  };

  // Manual push-to-send voice clip (works on any device with MediaRecorder during call)
  const togglePushToTalkClip = async () => {
    if (!callActiveRef.current) return;
    if (recordingClip && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setRecordingClip(false);
      return;
    }

    const stream = mediaStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setCallError(isUr ? 'مائیک ریکارڈنگ دستیاب نہیں ہے۔' : 'Voice clip recording is not available in this browser.');
      return;
    }

    try {
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            setCallPhase('thinking');
            const raw = String(reader.result || '');
            const base64Audio = raw.includes(',') ? raw.split(',')[1] : raw;
            const tr = await apiRequest<{ transcript: string; creditsRemaining: number }>('/api/ai/voice/transcribe', {
              method: 'POST',
              body: JSON.stringify({ base64Audio, mimeType: blob.type || 'audio/webm' }),
            });
            onCreditsUpdated(tr.creditsRemaining);
            if (tr.transcript.trim()) {
              if (callMode === 'live-ws' && wsRef.current?.readyState === WebSocket.OPEN && liveReadyRef.current) {
                appendCallTurn('user', tr.transcript);
                wsRef.current.send(JSON.stringify({ text: tr.transcript }));
              } else {
                await sendHandsFreeTurn(tr.transcript);
              }
            }
          } catch (err) {
            setCallError(err instanceof Error ? err.message : 'Could not process voice clip.');
            setCallPhase('listening');
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecordingClip(true);
    } catch {
      setCallError(isUr ? 'مائیک ریکارڈنگ شروع نہ ہو سکی۔' : 'Could not start voice recording.');
    }
  };

  const handleToggleCallMute = () => {
    const nextMuted = !mutedRef.current;
    setMuted(nextMuted);
    mutedRef.current = nextMuted;

    if (callMode === 'live-ws') {
      if (nextMuted && wsRef.current?.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ audioStreamEnd: true }));
        } catch {
          // Ignore
        }
      } else if (!nextMuted && inputAudioCtxRef.current?.state === 'suspended') {
        inputAudioCtxRef.current.resume().catch(() => {});
      }
    } else if (callMode === 'hands-free') {
      if (nextMuted) {
        try {
          handsFreeRecRef.current?.stop();
        } catch {
          // Ignore
        }
      } else {
        armHandsFreeRecognition();
      }
    }
  };

  const handleSendInCallText = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = callTypedInput.trim();
    if (!cleaned || !callActiveRef.current) return;
    setCallTypedInput('');
    unlockBrowserAudio();

    if (callMode === 'live-ws' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN && liveReadyRef.current) {
      appendCallTurn('user', cleaned);
      setCallPhase('thinking');
      wsRef.current.send(JSON.stringify({ text: cleaned }));
    } else {
      void sendHandsFreeTurn(cleaned);
    }
  };

  return (
    <div className="space-y-6">
      <audio ref={audioElRef} playsInline className="hidden" />

      {/* Workspace Mode Switcher + Voice & Language Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('call')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'call'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Phone className="w-4 h-4" />
            <span>{isUr ? 'فون کال پر بات کریں' : 'Live Phone Call'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('message')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'message'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>{isUr ? 'وائس میسج و ٹرانسکرائب' : 'Voice Message & Transcribe'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={isUr ? 'کال کی زبان' : 'Call Language'}
            value={callLang}
            disabled={callState !== 'idle'}
            onChange={(e) => setCallLang(e.target.value as Language)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-60"
          >
            <option value="ur">{isUr ? 'زبان: اردو / رومن' : 'Urdu / Bilingual'}</option>
            <option value="en">{isUr ? 'زبان: انگریزی / اردو' : 'English / Urdu'}</option>
          </select>

          <select
            aria-label={isUr ? 'آواز کا انتخاب' : 'Voice Actor'}
            value={voice}
            disabled={callState !== 'idle'}
            onChange={(e) => setVoice(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-60"
          >
            {VOICE_ACTORS.map((actor) => (
              <option key={actor} value={actor}>
                {isUr ? `آواز: ${actor}` : `Voice: ${actor}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB 1: REAL TELEPHONE-STYLE LIVE AI CALL */}
      {activeTab === 'call' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-b from-white to-slate-50 dark:from-[#0B1026] dark:to-[#060918] p-6 sm:p-8 space-y-6">
          {/* Phone Call Screen Header */}
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="relative">
              {callState === 'active' && (callPhase === 'speaking' || callPhase === 'listening') && (
                <span
                  className={`absolute -inset-3 rounded-full animate-ping opacity-20 ${
                    callPhase === 'speaking' ? 'bg-emerald-500' : 'bg-indigo-500'
                  }`}
                />
              )}
              <div
                className={`relative w-28 h-28 rounded-full flex items-center justify-center transition-all ${
                  callState === 'active'
                    ? callPhase === 'speaking'
                      ? 'bg-emerald-500/20 border-2 border-emerald-400 text-emerald-400 shadow-xl shadow-emerald-500/25'
                      : callPhase === 'thinking'
                        ? 'bg-amber-500/20 border-2 border-amber-400 text-amber-400'
                        : callPhase === 'muted'
                          ? 'bg-rose-500/15 border-2 border-rose-400 text-rose-400'
                          : 'bg-indigo-500/20 border-2 border-indigo-400 text-indigo-400 shadow-xl shadow-indigo-500/20'
                    : callState === 'connecting'
                      ? 'bg-amber-500/15 border-2 border-amber-400 text-amber-400'
                      : 'bg-emerald-500/10 border-2 border-emerald-500/30 text-emerald-500'
                }`}
              >
                {callState === 'connecting' ? (
                  <PhoneCall className="w-11 h-11 animate-pulse" />
                ) : callState === 'active' ? (
                  <Radio className={`w-11 h-11 ${callPhase === 'speaking' || micLevel > 10 ? 'animate-pulse' : ''}`} />
                ) : (
                  <Phone className="w-11 h-11" />
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">HASSAN AI</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {callState === 'idle'
                  ? isUr
                    ? 'بالکل فون کال کی طرح بات کریں — آپ بھی بولیں اور AI بھی فوری بول کر جواب دے گا۔'
                    : 'Talk just like a real phone call — speak naturally and HASSAN AI responds out loud in real time.'
                  : callState === 'connecting'
                    ? isUr
                      ? 'گھنٹی بج رہی ہے... کال ملائی جا رہی ہے'
                      : 'Ringing HASSAN AI...'
                    : callPhase === 'speaking'
                      ? isUr
                        ? 'HASSAN AI بول رہا ہے...'
                        : 'HASSAN AI is speaking...'
                      : callPhase === 'thinking'
                        ? isUr
                          ? 'سوچ رہا ہے...'
                          : 'Thinking...'
                        : callPhase === 'muted'
                          ? isUr
                            ? 'آپ کا مائیک بند ہے'
                            : 'Microphone muted'
                          : isUr
                            ? 'کال جاری ہے — آپ بولیں، میں سن رہا ہوں'
                            : 'On call — go ahead and speak'}
              </p>

              {callState !== 'idle' && (
                <div className="flex items-center justify-center gap-3 pt-1">
                  <span className="text-base font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCallDuration(callSeconds)}
                  </span>
                  {micGranted && !muted && (
                    <div className="flex items-center gap-1 h-5" aria-label="Microphone level">
                      {[12, 28, 45, 65, 85].map((threshold, idx) => (
                        <span
                          key={threshold}
                          className={`w-1 rounded-full transition-all duration-75 ${
                            micLevel >= threshold ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                          style={{
                            height: micLevel >= threshold ? `${10 + ((idx % 3) + 1) * 4}px` : '6px',
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary Phone Call Controls */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {callState === 'idle' ? (
                <button
                  type="button"
                  onClick={startVoiceCall}
                  className="px-8 py-4 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm sm:text-base inline-flex items-center gap-3 shadow-xl shadow-emerald-600/30 transition-all cursor-pointer"
                >
                  <Phone className="w-5 h-5" />
                  <span>{user ? (isUr ? 'کال ملائیں (Call HASSAN AI)' : 'Call HASSAN AI') : isUr ? 'کال کے لیے سائن ان کریں' : 'Sign In to Call'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleToggleCallMute}
                    className={`px-4 py-3 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                      muted
                        ? 'bg-rose-600/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{muted ? (isUr ? 'ان میوٹ' : 'Unmute') : isUr ? 'میوٹ' : 'Mute'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpeakerMuted((prev) => !prev)}
                    className={`px-4 py-3 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                      speakerMuted
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    <span>{speakerMuted ? (isUr ? 'اسپیکر بند' : 'Speaker Off') : isUr ? 'اسپیکر آن' : 'Speaker'}</span>
                  </button>

                  {micGranted && (
                    <button
                      type="button"
                      onClick={togglePushToTalkClip}
                      className={`px-4 py-3 rounded-full text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                        recordingClip
                          ? 'bg-indigo-600 border-indigo-500 text-white animate-pulse'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-500'
                      }`}
                    >
                      <Mic className="w-4 h-4" />
                      <span>
                        {recordingClip
                          ? isUr
                            ? 'روک کر بھیجیں'
                            : 'Stop & Send Voice'
                          : isUr
                            ? 'وائس کلپ بولیں'
                            : 'Push-to-Talk'}
                      </span>
                    </button>
                  )}

                  {speaking && (
                    <button
                      type="button"
                      onClick={() => {
                        stopAllOutputAudio();
                        setCallPhase(mutedRef.current ? 'muted' : 'listening');
                      }}
                      className="px-4 py-3 rounded-full border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>{isUr ? 'AI روکیں' : 'Interrupt'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={teardownCall}
                    className="px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-colors cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>{isUr ? 'کال کاٹیں' : 'End Call'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {callStatusNote && (
            <div className="p-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-200 text-xs sm:text-sm text-center">
              {callStatusNote}
            </div>
          )}

          {callError && (
            <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm text-center">
              {callError}
            </div>
          )}

          {/* Live Call Transcript + Backup Type Input */}
          {callState !== 'idle' && (
            <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              <form onSubmit={handleSendInCallText} className="flex gap-2">
                <input
                  type="text"
                  value={callTypedInput}
                  onChange={(e) => setCallTypedInput(e.target.value)}
                  placeholder={
                    isUr
                      ? 'اگر مائیک خاموش ہو تو یہاں لکھ کر بھیجیں — AI بول کر جواب دے گا...'
                      : 'Or type during the call — AI will answer out loud...'
                  }
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={!callTypedInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{isUr ? 'بھیجیں' : 'Send'}</span>
                </button>
              </form>

              {(callTurns.length > 0 || liveDraftText) && (
                <div className="max-h-72 overflow-y-auto space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#060918] p-4">
                  {callTurns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`p-3 rounded-xl text-sm ${
                        turn.role === 'user'
                          ? 'bg-indigo-600/10 border border-indigo-500/20 text-slate-900 dark:text-slate-100'
                          : 'bg-emerald-500/10 border border-emerald-500/20 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 block mb-1">
                        {turn.role === 'user' ? (isUr ? 'آپ' : 'You') : 'HASSAN AI'}
                      </span>
                      <p className="leading-relaxed">{turn.text}</p>
                    </div>
                  ))}
                  {liveDraftText && (
                    <div className="p-3 rounded-xl text-sm bg-indigo-500/5 border border-dashed border-indigo-500/30 text-slate-600 dark:text-slate-300">
                      {liveDraftText}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VOICE MESSAGE & AUDIO TRANSCRIPTION */}
      {activeTab === 'message' && (
        <>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {isUr ? 'وائس میسج اور آڈیو ٹرانسکرپشن' : 'Voice Message & Audio Transcribe'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {isUr
                    ? 'مائیکروفون سے بولیں، آڈیو فائل اپلوڈ کریں اور AI کا صاف صوتی جواب سنیں۔'
                    : 'Speak via microphone, transcribe uploaded audio, and listen to natural spoken AI replies.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={toggleMic}
                className={`px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  listening
                    ? 'bg-rose-600 text-white'
                    : 'bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/20'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>
                  {listening
                    ? isUr
                      ? 'سننا بند کریں'
                      : 'Stop Listening'
                    : speechSupported
                      ? isUr
                        ? 'مائیک سے بولیں'
                        : 'Start Microphone Dictation'
                      : isUr
                        ? 'براؤزر مائیک دستیاب نہیں'
                        : 'Mic Unavailable in Browser'}
                </span>
              </button>

              <label className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer">
                {transcribingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>
                  {transcribingFile
                    ? isUr
                      ? 'ٹرانسکرائب ہو رہا ہے...'
                      : 'Transcribing...'
                    : isUr
                      ? 'آڈیو فائل اپلوڈ کریں'
                      : 'Upload Audio to Transcribe'}
                </span>
                <input type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
              </label>
            </div>

            <form onSubmit={handleSubmitVoice} className="space-y-4">
              <textarea
                rows={4}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder={
                  isUr
                    ? 'مائیک سے بولا گیا متن یہاں نظر آئے گا، یا آپ خود ٹائپ کر سکتے ہیں...'
                    : 'Your spoken words appear here, or type your prompt directly...'
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />

              {error && (
                <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={loading || !transcript.trim()}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>
                    {loading
                      ? t.generatingBtn
                      : user
                        ? isUr
                          ? 'پوچھیں اور آواز میں سنیں'
                          : 'Ask & Speak Response'
                        : isUr
                          ? 'سائن ان کریں'
                          : 'Sign In to Use Voice'}
                  </span>
                </button>
                {speaking && (
                  <button
                    type="button"
                    onClick={stopAllOutputAudio}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>{isUr ? 'آواز روکیں' : 'Stop Audio'}</span>
                  </button>
                )}
              </div>
            </form>
          </div>

          {reply && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display font-bold text-slate-900 dark:text-white">
                  {isUr ? 'صوتی جواب' : 'Voice Response'}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  {audioDataUrl && (
                    <a
                      href={audioDataUrl}
                      download={`hassan-ai-voice-${Date.now()}.wav`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isUr ? 'ڈاؤن لوڈ (.wav)' : 'Download WAV'}</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      unlockBrowserAudio();
                      if (audioDataUrl) {
                        playMountedAudioDataUrl(audioDataUrl, reply);
                      } else {
                        speakWithBrowser(reply);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{isUr ? 'دوبارہ سنیں' : 'Replay Speech'}</span>
                  </button>
                </div>
              </div>
              {audioDataUrl && <audio src={audioDataUrl} controls className="w-full" />}
              {speechNotice && <p className="text-xs text-slate-500 dark:text-slate-400">{speechNotice}</p>}
              <MarkdownRenderer content={reply} isRtl={isUr} />
            </div>
          )}
        </>
      )}
    </div>
  );
};
