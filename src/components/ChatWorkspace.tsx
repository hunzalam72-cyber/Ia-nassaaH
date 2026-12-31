import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  FileDown,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  Radio,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest, getAuthToken } from '../lib/api';
import { COPY } from '../lib/i18n';
import { exportMessageToPdf } from '../lib/pdfExport';
import { MarkdownRenderer } from './MarkdownRenderer';
import type { ChatMessage, ChatSession, Language, UserProfile } from '../types/hassan';

interface ChatWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  initialPrompt?: string;
  onConsumeInitialPrompt: () => void;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
  activeSessionIdFromHistory?: string | null;
  autoStartCallToken?: number;
}

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (ev: {
    resultIndex?: number;
    results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
  }) => void;
  onerror: (event?: { error?: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

const VOICE_ACTORS = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;

function getSpeechRecConstructor(): (new () => SpeechRecInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, (new () => SpeechRecInstance) | undefined>;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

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

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  language,
  user,
  initialPrompt,
  onConsumeInitialPrompt,
  onCreditsUpdated,
  onRequireAuth,
  activeSessionIdFromHistory,
  autoStartCallToken,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [guestRemaining, setGuestRemaining] = useState<number | null>(null);

  // Unified Voice Input & Output state inside Chat
  const [voice, setVoice] = useState<string>('Kore');
  const [autoSpeakReplies, setAutoSpeakReplies] = useState<boolean>(false);
  const [dictating, setDictating] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [msgAudioCache, setMsgAudioCache] = useState<Record<string, string>>({});

  // Integrated Live Phone Call state inside Chat
  const [callState, setCallState] = useState<'idle' | 'connecting' | 'active'>('idle');
  const [callMode, setCallMode] = useState<'live-ws' | 'hands-free'>('live-ws');
  const [callPhase, setCallPhase] = useState<'listening' | 'thinking' | 'speaking' | 'muted'>('listening');
  const [muted, setMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micGranted, setMicGranted] = useState<boolean | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [liveDraftText, setLiveDraftText] = useState('');
  const [callStatusNote, setCallStatusNote] = useState<string | null>(null);
  const [recordingClip, setRecordingClip] = useState(false);
  const [callLang, setCallLang] = useState<Language>(language);

  const bottomRef = useRef<HTMLDivElement>(null);
  const autoSentRef = useRef(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const unlockCtxRef = useRef<AudioContext | null>(null);
  const dictRecRef = useRef<SpeechRecInstance | null>(null);
  const dictMediaRecRef = useRef<MediaRecorder | null>(null);

  const callActiveRef = useRef(false);
  const mutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);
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
  const callMediaRecRef = useRef<MediaRecorder | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const greetingSafetyTimerRef = useRef<number | null>(null);
  const callLangRef = useRef<Language>(language);
  const callTimerRef = useRef<number | null>(null);
  const pendingInputTextRef = useRef('');
  const pendingOutputTextRef = useRef('');
  const lastCallTokenRef = useRef<number | undefined>(undefined);

  const loadSessions = async () => {
    if (!user) return;
    try {
      const data = await apiRequest<{ sessions: ChatSession[] }>('/api/chats');
      setSessions(data.sessions);
    } catch {
      // Ignore silent list fetch failure
    }
  };

  useEffect(() => {
    if (user) {
      loadSessions();
    } else {
      setSessions([]);
      apiRequest<{ remaining: number }>('/api/guest/quota')
        .then((d) => setGuestRemaining(d.remaining))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (activeSessionIdFromHistory && user) {
      void loadSessionMessages(activeSessionIdFromHistory);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSessionIdFromHistory, user]);

  useEffect(() => {
    messagesRef.current = messages;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, liveDraftText]);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speakerMuted]);

  useEffect(() => {
    callLangRef.current = callLang;
  }, [callLang]);

  useEffect(() => {
    setCallLang(language);
  }, [language]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
    return () => {
      try {
        dictRecRef.current?.stop();
      } catch {
        // ignore
      }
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
    setSpeakingMsgId(null);
  };

  const speechQueueAbortRef = useRef<number>(0);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);

  const splitSpeechChunks = (raw: string, maxLen = 155): string[] => {
    const cleaned = raw
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#*_~>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return [];
    const sentences = cleaned.split(/(?<=[.!?؟۔\n])\s+/);
    const chunks: string[] = [];
    let current = '';
    for (const s of sentences) {
      const part = s.trim();
      if (!part) continue;
      if ((current + ' ' + part).trim().length <= maxLen) {
        current = (current + ' ' + part).trim();
      } else {
        if (current) chunks.push(current);
        if (part.length <= maxLen) {
          current = part;
        } else {
          // Hard split long sentence on word boundaries so browser TTS never stalls/truncates
          const words = part.split(/\s+/);
          let buf = '';
          for (const w of words) {
            if ((buf + ' ' + w).trim().length <= maxLen) {
              buf = (buf + ' ' + w).trim();
            } else {
              if (buf) chunks.push(buf);
              buf = w;
            }
          }
          current = buf;
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  };

  const speakWithBrowser = (text: string, msgId?: string, onDone?: () => void) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || speakerMutedRef.current) {
      setSpeakingMsgId(null);
      onDone?.();
      return;
    }
    const chunks = splitSpeechChunks(text, 155);
    if (chunks.length === 0) {
      setSpeakingMsgId(null);
      onDone?.();
      return;
    }

    const token = ++speechQueueAbortRef.current;
    window.speechSynthesis.cancel();
    if (msgId) setSpeakingMsgId(msgId);

    const hasUrduChars = /[\u0600-\u06FF]/.test(text);
    const targetLang = hasUrduChars || language === 'ur' ? 'ur' : 'en';
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang)) ||
      (targetLang === 'ur' ? voices.find((v) => v.lang.toLowerCase().startsWith('hi')) : null) ||
      voices[0];

    let index = 0;
    let finished = false;
    const finalize = () => {
      if (finished || speechQueueAbortRef.current !== token) return;
      finished = true;
      setSpeakingMsgId(null);
      onDone?.();
    };

    const speakNext = () => {
      if (speechQueueAbortRef.current !== token || speakerMutedRef.current) {
        finalize();
        return;
      }
      if (index >= chunks.length) {
        finalize();
        return;
      }
      const chunk = chunks[index++];
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = targetLang === 'ur' ? 'ur-PK' : 'en-US';
      utterance.rate = 0.98;
      if (preferred) utterance.voice = preferred;
      utterance.onend = () => {
        if (speechQueueAbortRef.current === token) {
          speakNext();
        }
      };
      utterance.onerror = () => {
        if (speechQueueAbortRef.current === token) {
          speakNext();
        }
      };
      window.speechSynthesis.speak(utterance);
      if (typeof window.speechSynthesis.resume === 'function') {
        window.speechSynthesis.resume();
      }
    };

    speakNext();
  };

  const playAudioUrlOrSpeak = (url: string | null | undefined, fallbackText: string, msgId?: string, onDone?: () => void) => {
    if (speakerMutedRef.current) {
      setSpeakingMsgId(null);
      onDone?.();
      return;
    }
    const el = audioElRef.current;
    if (!url || !el) {
      speakWithBrowser(fallbackText, msgId, onDone);
      return;
    }

    el.pause();
    el.currentTime = 0;
    el.src = url;
    el.muted = false;
    el.volume = 1;

    let doneCalled = false;
    const finish = () => {
      if (doneCalled) return;
      doneCalled = true;
      setSpeakingMsgId(null);
      onDone?.();
    };

    el.onended = finish;
    el.onerror = () => speakWithBrowser(fallbackText, msgId, onDone);

    if (msgId) setSpeakingMsgId(msgId);
    el.play().catch(() => speakWithBrowser(fallbackText, msgId, onDone));
  };

  const handleToggleSpeakMessage = async (msg: ChatMessage) => {
    if (speakingMsgId === msg.id) {
      speechQueueAbortRef.current++;
      stopAllOutputAudio();
      return;
    }
    unlockBrowserAudio();
    speechQueueAbortRef.current++;
    stopAllOutputAudio();

    const cached = msgAudioCache[msg.id];
    if (cached && msg.content.length <= 1200) {
      playAudioUrlOrSpeak(cached, msg.content, msg.id);
      return;
    }

    // For shorter replies, use high-quality server TTS voice first; for long replies (papers/notes),
    // use chunked browser read-aloud so the ENTIRE message is read without truncation!
    if (user && msg.content.length <= 1200) {
      setSpeakingMsgId(msg.id);
      try {
        const res = await apiRequest<{ audioDataUrl: string; creditsRemaining?: number }>('/api/ai/video/voice', {
          method: 'POST',
          body: JSON.stringify({ text: msg.content, voice, language }),
        });
        if (typeof res.creditsRemaining === 'number') {
          onCreditsUpdated(res.creditsRemaining);
        }
        if (res.audioDataUrl) {
          setMsgAudioCache((prev) => ({ ...prev, [msg.id]: res.audioDataUrl }));
          playAudioUrlOrSpeak(res.audioDataUrl, msg.content, msg.id);
          return;
        }
      } catch {
        // Fall through cleanly to full chunked browser speech
      }
    }

    speakWithBrowser(msg.content, msg.id);
  };

  const handleDownloadPdf = async (msg: ChatMessage) => {
    if (pdfBusyId) return;
    setPdfBusyId(msg.id);
    setError(null);
    try {
      await exportMessageToPdf({
        content: msg.content,
        language,
        imageUrl: msg.imageUrl,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isUr
            ? 'پی ڈی ایف بنانے میں مسئلہ پیش آیا۔'
            : 'Could not generate PDF file.'
      );
    } finally {
      setPdfBusyId(null);
    }
  };

  const sendMessageText = async (textToSend: string, forceSpeakOutput = false) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    // If user is currently in a live voice call and types a message, route straight into the active call
    if (callActiveRef.current) {
      setInput('');
      unlockBrowserAudio();
      if (callMode === 'live-ws' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN && liveReadyRef.current) {
        appendChatMessage('user', trimmed);
        setCallPhase('thinking');
        wsRef.current.send(JSON.stringify({ text: trimmed }));
      } else {
        void sendHandsFreeTurn(trimmed);
      }
      return;
    }

    setError(null);
    const optimisticUserMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const priorHistory = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInput('');
    setLoading(true);
    if (autoSpeakReplies || forceSpeakOutput) {
      unlockBrowserAudio();
    }

    // Respect explicit "do NOT generate an image" requests cleanly!
    const explicitlyNoImage =
      /تصویر\s*(نہ|مت|نہیں|بغیر)|بغیر\s*تصویر|امیج\s*(نہ|مت|نہیں)|tasveer\s*(na|mat|nahi)|image\s*(na|mat|nahi)|\b(no|without|don'?t|do\s+not|never|skip)\s+(make|create|generate|draw|show|include|send)?\s*(an?\s+)?(image|picture|photo|drawing|illustration|pic)\b/i.test(
        trimmed
      );

    // Detect direct image-generation message requests (Urdu, Roman Urdu, English) and generate inline!
    const isImagePrompt =
      !explicitlyNoImage &&
      /تصویر\s*بنا|امیج\s*بنا|پکچر\s*بنا|فوٹو\s*بنا|ڈرائنگ\s*بنا|تصویر\s*بناؤ|تصویر\s*بنا\s*دو|تصویر\s*بنا\s*دیں|کی\s*تصویر|tasveer\s*bana|tasvir\s*bana|image\s*bana|pic\s*bana|photo\s*bana|\b(generate|create|make|draw|paint|render)\b.{0,22}\b(image|picture|photo|portrait|drawing|illustration|artwork|logo|cartoon)\b/i.test(
        trimmed
      );

    if (isImagePrompt) {
      if (!user) {
        setLoading(false);
        setError(
          isUr
            ? 'چیٹ میں تصویر بنانے کے لیے براہِ کرم لاگ ان یا سائن اپ کریں۔'
            : 'Please sign in to generate images directly inside chat.'
        );
        return;
      }
      try {
        const imgRes = await apiRequest<{
          imageGenerated: boolean;
          imageDataUrl: string | null;
          svgDataUrl: string | null;
          limitationReason: string | null;
          creditsRemaining: number;
        }>('/api/ai/image', {
          method: 'POST',
          body: JSON.stringify({
            prompt: trimmed,
            style: /کارٹون|cartoon|pixar|3d/i.test(trimmed) ? '3D Pixar Cartoon' : 'Photorealistic Cinema',
            aspectRatio: '16:9',
            language,
          }),
        });
        const imgUrl = imgRes.imageDataUrl || imgRes.svgDataUrl || undefined;
        const caption = imgRes.limitationReason
          ? imgRes.limitationReason
          : isUr
            ? 'آپ کی تصویر تیار ہے!'
            : 'Your image is ready!';
        const assistantMsg: ChatMessage = {
          id: `a-img-${Date.now()}`,
          role: 'assistant',
          content: caption,
          imageUrl: imgUrl,
          imageAlt: trimmed,
          imageIsVector: !imgRes.imageDataUrl && Boolean(imgRes.svgDataUrl),
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        if (typeof imgRes.creditsRemaining === 'number') {
          onCreditsUpdated(imgRes.creditsRemaining);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate image.');
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const shouldSpeak = autoSpeakReplies || forceSpeakOutput;
      const res = await apiRequest<{
        reply: string;
        audioDataUrl?: string | null;
        sessionId: string | null;
        creditsRemaining?: number;
        guestRemaining?: number;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: priorHistory,
          language,
          sessionId,
          speakReply: shouldSpeak,
          voice,
        }),
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      if (res.audioDataUrl) {
        setMsgAudioCache((prev) => ({ ...prev, [assistantMsg.id]: res.audioDataUrl! }));
      }
      if (shouldSpeak) {
        playAudioUrlOrSpeak(res.audioDataUrl, res.reply, assistantMsg.id);
      }
      if (res.sessionId) setSessionId(res.sessionId);
      if (typeof res.creditsRemaining === 'number') {
        onCreditsUpdated(res.creditsRemaining);
      }
      if (typeof res.guestRemaining === 'number') {
        setGuestRemaining(res.guestRemaining);
      }
      if (user) {
        void loadSessions();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach AI service.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && !autoSentRef.current) {
      autoSentRef.current = true;
      const prompt = initialPrompt;
      onConsumeInitialPrompt();
      void sendMessageText(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  // Voice Input Dictation (Mic in ChatGPT input bar)
  const toggleMicInput = async () => {
    if (dictating) {
      try {
        dictRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (dictMediaRecRef.current && dictMediaRecRef.current.state !== 'inactive') {
        try {
          dictMediaRecRef.current.stop();
        } catch {
          // ignore
        }
      }
      setDictating(false);
      return;
    }

    unlockBrowserAudio();
    setError(null);
    const SpeechRec = getSpeechRecConstructor();

    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = language === 'ur' ? 'ur-PK' : 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      let captured = '';

      rec.onresult = (event) => {
        let txt = '';
        for (let i = 0; i < event.results.length; i++) {
          txt += event.results[i][0].transcript + ' ';
        }
        captured = txt.trim();
        setInput(captured);
      };
      rec.onerror = () => setDictating(false);
      rec.onend = () => {
        setDictating(false);
        if (captured.trim()) {
          void sendMessageText(captured, true);
        }
      };

      dictRecRef.current = rec;
      setDictating(true);
      try {
        rec.start();
      } catch {
        setDictating(false);
      }
      return;
    }

    // Fallback: record short audio clip -> /api/ai/voice/transcribe
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(
        isUr
          ? 'اس براؤزر میں مائیک دستیاب نہیں ہے۔ آپ لکھ کر چیٹ کر سکتے ہیں۔'
          : 'Microphone capture is not available in this browser.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        for (const tr of stream.getTracks()) tr.stop();
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const raw = String(reader.result || '');
            const base64Audio = raw.includes(',') ? raw.split(',')[1] : raw;
            const trRes = await apiRequest<{ transcript: string; creditsRemaining: number }>('/api/ai/voice/transcribe', {
              method: 'POST',
              body: JSON.stringify({ base64Audio, mimeType: blob.type || 'audio/webm' }),
            });
            onCreditsUpdated(trRes.creditsRemaining);
            if (trRes.transcript.trim()) {
              void sendMessageText(trRes.transcript, true);
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Voice transcription failed.');
          }
        };
        reader.readAsDataURL(blob);
      };
      dictMediaRecRef.current = rec;
      rec.start();
      setDictating(true);
    } catch {
      setError(isUr ? 'مائیک کی اجازت نہیں ملی۔' : 'Microphone permission denied.');
    }
  };

  // --- Unified Live Phone Call inside Chat ---
  const appendChatMessage = (role: 'user' | 'assistant', content: string) => {
    const clean = content.trim();
    if (!clean) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `${role}-${Date.now()}-${Math.random()}`,
        role,
        content: clean,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const flushPendingLiveTranscripts = () => {
    if (pendingInputTextRef.current.trim()) {
      appendChatMessage('user', pendingInputTextRef.current);
      pendingInputTextRef.current = '';
    }
    if (pendingOutputTextRef.current.trim()) {
      appendChatMessage('assistant', pendingOutputTextRef.current);
      pendingOutputTextRef.current = '';
    }
  };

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
    setCallPhase('speaking');

    source.onended = () => {
      activeOutputSourcesRef.current.delete(source);
      if (activeOutputSourcesRef.current.size === 0 && callActiveRef.current) {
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

    if (callMediaRecRef.current && callMediaRecRef.current.state !== 'inactive') {
      try {
        callMediaRecRef.current.stop();
      } catch {
        // Ignore
      }
    }
    callMediaRecRef.current = null;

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

    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (greetingSafetyTimerRef.current !== null) {
      window.clearTimeout(greetingSafetyTimerRef.current);
      greetingSafetyTimerRef.current = null;
    }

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

  const startVadTurnCapture = () => {
    if (!callActiveRef.current || mutedRef.current) return;
    const stream = mediaStreamRef.current;
    const inCtx = inputAudioCtxRef.current;
    if (!stream || !inCtx || typeof MediaRecorder === 'undefined') return;

    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }

    try {
      if (inCtx.state === 'suspended') {
        inCtx.resume().catch(() => {});
      }
      const analyser = inCtx.createAnalyser();
      analyser.fftSize = 1024;
      const src = inCtx.createMediaStreamSource(stream);
      src.connect(analyser);
      const dataArray = new Float32Array(analyser.fftSize);

      const preferredRecMimes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const chosenMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredRecMimes.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      const rec = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      let heardSpeech = false;
      let lastSpeechAt = Date.now();
      const startedAt = Date.now();
      let stopped = false;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      rec.onstop = () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
        if (vadTimerRef.current !== null) {
          window.clearInterval(vadTimerRef.current);
          vadTimerRef.current = null;
        }
        if (!callActiveRef.current || !heardSpeech) {
          if (callActiveRef.current && !mutedRef.current) {
            window.setTimeout(() => startVadTurnCapture(), 250);
          }
          return;
        }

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
              await sendHandsFreeTurn(tr.transcript);
            } else if (callActiveRef.current && !mutedRef.current) {
              setCallPhase('listening');
              startVadTurnCapture();
            }
          } catch {
            if (callActiveRef.current && !mutedRef.current) {
              setCallPhase('listening');
              startVadTurnCapture();
            }
          }
        };
        reader.readAsDataURL(blob);
      };

      callMediaRecRef.current = rec;
      rec.start(250);
      setCallPhase('listening');

      vadTimerRef.current = window.setInterval(() => {
        if (stopped || !callActiveRef.current || mutedRef.current) {
          stopped = true;
          try {
            if (rec.state !== 'inactive') rec.stop();
          } catch {
            // ignore
          }
          return;
        }
        analyser.getFloatTimeDomainData(dataArray);
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i += 4) {
          sumSq += dataArray[i] * dataArray[i];
        }
        const rms = Math.sqrt(sumSq / (dataArray.length / 4));
        setMicLevel(Math.min(100, Math.round(rms * 900)));

        const now = Date.now();
        if (rms > 0.005) {
          heardSpeech = true;
          lastSpeechAt = now;
        } else if (heardSpeech && now - lastSpeechAt > 1100) {
          stopped = true;
          try {
            if (rec.state !== 'inactive') rec.stop();
          } catch {
            // ignore
          }
        } else if (!heardSpeech && now - startedAt > 12000) {
          stopped = true;
          try {
            if (rec.state !== 'inactive') rec.stop();
          } catch {
            // ignore
          }
        }
      }, 120);
      rec.onerror = () => {
        stopped = true;
      };
    } catch {
      // Fall back to push-to-talk if MediaRecorder fails
    }
  };

  const armHandsFreeRecognition = () => {
    if (!callActiveRef.current || mutedRef.current) return;
    const SpeechRec = getSpeechRecConstructor();
    if (!SpeechRec) {
      startVadTurnCapture();
      return;
    }

    try {
      handsFreeRecRef.current?.stop();
    } catch {
      // Ignore
    }

    const rec = new SpeechRec();
    rec.lang = callLangRef.current === 'ur' ? 'ur-PK' : 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    let finalCaptured = '';
    let fellBackToVad = false;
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
      if (fellBackToVad) return;
      const spoken = finalCaptured.trim();
      setLiveDraftText('');
      if (!callActiveRef.current) return;
      if (spoken) {
        void sendHandsFreeTurn(spoken);
      } else if (!mutedRef.current) {
        // If browser speech recognition returned nothing, switch to reliable MediaRecorder VAD capture
        if (mediaStreamRef.current) {
          startVadTurnCapture();
        } else {
          window.setTimeout(() => {
            if (callActiveRef.current && !mutedRef.current) {
              armHandsFreeRecognition();
            }
          }, 250);
        }
      }
    };

    rec.onerror = (ev) => {
      setLiveDraftText('');
      const errCode = (ev as { error?: string })?.error || '';
      if (
        callActiveRef.current &&
        !mutedRef.current &&
        mediaStreamRef.current &&
        (errCode === 'service-not-allowed' ||
          errCode === 'network' ||
          errCode === 'audio-capture' ||
          errCode === 'not-allowed' ||
          errCode === 'no-speech' ||
          errCode === 'aborted')
      ) {
        fellBackToVad = true;
        try {
          rec.stop();
        } catch {
          // ignore
        }
        startVadTurnCapture();
      }
    };

    handsFreeRecRef.current = rec;
    setCallPhase('listening');
    try {
      rec.start();
    } catch {
      if (mediaStreamRef.current) {
        startVadTurnCapture();
      }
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

    appendChatMessage('user', cleaned);
    setCallPhase('thinking');
    setError(null);

    try {
      const historyPayload = messagesRef.current.slice(-10).map((item) => ({
        role: item.role,
        content: item.content,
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
          language: callLangRef.current,
          voice,
        }),
      });

      if (!callActiveRef.current) return;
      onCreditsUpdated(res.creditsRemaining);
      appendChatMessage('assistant', res.reply);
      setCallPhase('speaking');

      const afterSpeak = () => {
        if (!callActiveRef.current) return;
        setCallPhase(mutedRef.current ? 'muted' : 'listening');
        if (!mutedRef.current) {
          armHandsFreeRecognition();
        }
      };

      playAudioUrlOrSpeak(res.audioDataUrl, res.reply, undefined, afterSpeak);
    } catch (err) {
      if (!callActiveRef.current) return;
      setError(err instanceof Error ? err.message : 'Voice call reply failed.');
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
          ? 'فون کال چیٹ کے اندر کنیکٹ ہے — آپ بولیں یا نیچے لکھیں، AI فوراً بول کر جواب دے گا۔'
          : 'Live call connected inside chat — speak naturally or type below and AI speaks right back.'
      );
    }

    if (skipGreeting) {
      if (!mutedRef.current) armHandsFreeRecognition();
      return;
    }

    const activeLang = callLangRef.current;
    const greeting =
      activeLang === 'ur'
        ? 'السلام علیکم! میں حسن اے آئی بول رہا ہوں، بتائیں آج میں آپ کی کیا مدد کر سکتا ہوں؟'
        : 'Assalam-o-Alaikum! This is HASSAN AI on the line. How can I help you today?';
    appendChatMessage('assistant', greeting);
    setCallPhase('speaking');

    let armed = false;
    const beginListening = () => {
      if (armed) return;
      armed = true;
      if (greetingSafetyTimerRef.current !== null) {
        window.clearTimeout(greetingSafetyTimerRef.current);
        greetingSafetyTimerRef.current = null;
      }
      if (callActiveRef.current && !mutedRef.current) {
        armHandsFreeRecognition();
      }
    };

    // Safety timer guarantees mic always arms even if browser speechSynthesis stalls onend
    greetingSafetyTimerRef.current = window.setTimeout(beginListening, 4500);
    speakWithBrowser(greeting, undefined, beginListening);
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
    stopAllOutputAudio();
    setError(null);
    setCallStatusNote(null);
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
              ? 'مائیک کی اجازت نہیں ملی — آپ نیچے لکھ کر بھیجیں، AI کال پر بول کر جواب دے گا۔'
              : 'Microphone not permitted — you can still type below and AI will speak back on the call.'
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
    const wsUrl = `${wsProtocol}//${window.location.host}/ws/voice-call?token=${encodeURIComponent(token)}&voice=${encodeURIComponent(voice)}&lang=${encodeURIComponent(callLangRef.current)}`;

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
            const silentGain = inCtx.createGain();
            // Non-zero tiny gain prevents Chromium/Android from optimizing away onaudioprocess ticks
            silentGain.gain.value = 0.0001;

            sourceNodeRef.current = src;
            processorRef.current = proc;
            silenceGainRef.current = silentGain;

            src.connect(proc);
            proc.connect(silentGain);
            silentGain.connect(inCtx.destination);

            let ticksSeen = 0;
            let nonZeroTicks = 0;
            const watchdog = window.setTimeout(() => {
              if ((ticksSeen === 0 || nonZeroTicks === 0) && callActiveRef.current && liveReadyRef.current && micStream) {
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

              const rawChannel = ev.inputBuffer.getChannelData(0);
              let sumSq = 0;
              let peak = 0;
              for (let i = 0; i < rawChannel.length; i += 4) {
                const v = rawChannel[i];
                const abs = Math.abs(v);
                if (abs > peak) peak = abs;
                sumSq += v * v;
              }
              if (peak > 0.0005) {
                nonZeroTicks += 1;
                if (nonZeroTicks === 1) window.clearTimeout(watchdog);
              }
              const rms = Math.sqrt(sumSq / (rawChannel.length / 4));
              setMicLevel(Math.min(100, Math.round(rms * 900)));

              // Gentle software preamp boost so quiet mobile microphones reach Gemini Live loud & clear
              const boost = peak > 0.001 && peak < 0.35 ? Math.min(3.5, 0.45 / peak) : 1;
              const boosted = boost > 1.05 ? new Float32Array(rawChannel.length) : rawChannel;
              if (boost > 1.05) {
                for (let i = 0; i < rawChannel.length; i++) {
                  const s = rawChannel[i] * boost;
                  boosted[i] = Math.max(-0.98, Math.min(0.98, s));
                }
              }

              const pcmBase64 = downsampleToPcm16Base64(boosted, inCtx.sampleRate, 16000);
              try {
                wsRef.current.send(JSON.stringify({ audio: pcmBase64 }));
              } catch {
                // ignore transient send errors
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
          appendChatMessage('user', pendingInputTextRef.current);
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
        setError(msg.message || 'Voice call error.');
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

  useEffect(() => {
    if (!autoStartCallToken || autoStartCallToken === lastCallTokenRef.current) return;
    lastCallTokenRef.current = autoStartCallToken;
    if (callState === 'idle') {
      void startVoiceCall();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartCallToken]);

  const togglePushToTalkClip = async () => {
    if (!callActiveRef.current) return;
    if (recordingClip && callMediaRecRef.current) {
      callMediaRecRef.current.stop();
      setRecordingClip(false);
      return;
    }

    const stream = mediaStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setError(isUr ? 'مائیک ریکارڈنگ دستیاب نہیں ہے۔' : 'Voice clip recording is not available.');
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
                appendChatMessage('user', tr.transcript);
                wsRef.current.send(JSON.stringify({ text: tr.transcript }));
              } else {
                await sendHandsFreeTurn(tr.transcript);
              }
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not process voice clip.');
            setCallPhase('listening');
          }
        };
        reader.readAsDataURL(blob);
      };
      callMediaRecRef.current = rec;
      rec.start();
      setRecordingClip(true);
    } catch {
      setError(isUr ? 'مائیک ریکارڈنگ شروع نہ ہو سکی۔' : 'Could not start voice recording.');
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

  const loadSessionMessages = async (id: string) => {
    setError(null);
    try {
      const data = await apiRequest<{ session: ChatSession }>(`/api/chats/${id}`);
      setSessionId(data.session.id);
      setMessages(data.session.messages || []);
      setShowHistoryDrawer(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chat session.');
    }
  };

  const deleteSession = async (id: string) => {
    try {
      await apiRequest(`/api/chats/${id}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (sessionId === id) {
        setSessionId(null);
        setMessages([]);
      }
    } catch {
      // Ignore
    }
  };

  const handleNewChat = () => {
    setSessionId(null);
    setMessages([]);
    setError(null);
    stopAllOutputAudio();
  };

  const handleClearChat = () => {
    setMessages([]);
    setError(null);
    stopAllOutputAudio();
  };

  const handleCopy = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSave = async (msg: ChatMessage) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await apiRequest('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          toolId: 'chat',
          toolName: 'AI Chat, Voice & Call',
          title: msg.content.slice(0, 60),
          prompt: messages.find((m) => m.role === 'user')?.content || 'Chat conversation',
          content: msg.content,
        }),
      });
      setSavedId(msg.id);
      setTimeout(() => setSavedId(null), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save response.');
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-9.5rem)] min-h-[540px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] overflow-hidden">
      <audio ref={audioElRef} playsInline className="hidden" />

      {/* Unified ChatGPT-Style Header: Chat + Voice Output + Live Call */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#090E23]">
        <div>
          <h2 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white">
            {isUr ? 'اے آئی چیٹ، آواز اور لائیو کال' : 'AI Chat, Voice & Live Call'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {user
              ? isUr
                ? 'ایک ہی جگہ پر لکھیں، بول کر سوال کریں، جواب سنیں یا لائیو فون کال کریں'
                : 'Type, speak via mic, listen to spoken replies, or talk live in one unified chat'
              : isUr
                ? `مہمان موڈ · باقی مفت پیغامات: ${guestRemaining ?? 5}`
                : `Guest Trial · ${guestRemaining ?? 5} free messages remaining this hour`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Voice selector */}
          <select
            aria-label={isUr ? 'آواز' : 'Voice'}
            value={voice}
            disabled={callState !== 'idle'}
            onChange={(e) => setVoice(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 disabled:opacity-50"
          >
            {VOICE_ACTORS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>

          {/* Auto-Speak Voice Output Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !autoSpeakReplies;
              setAutoSpeakReplies(next);
              if (next) unlockBrowserAudio();
              else stopAllOutputAudio();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              autoSpeakReplies
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={isUr ? 'AI جواب خودکار بول کر سنائے' : 'Auto-speak AI replies'}
          >
            {autoSpeakReplies ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{isUr ? (autoSpeakReplies ? 'جواب آواز: آن' : 'جواب آواز: آف') : autoSpeakReplies ? 'Voice Out: On' : 'Voice Out: Off'}</span>
          </button>

          {/* Live Call Button right inside Chat */}
          {callState === 'idle' ? (
            <button
              type="button"
              onClick={startVoiceCall}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{isUr ? 'لائیو کال شروع کریں' : 'Start Voice Call'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={teardownCall}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>{isUr ? 'کال بند کریں' : 'End Call'}</span>
            </button>
          )}

          {user && (
            <button
              type="button"
              onClick={() => setShowHistoryDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.chatHistory}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.newChat}</span>
          </button>
          <button
            type="button"
            onClick={handleClearChat}
            disabled={messages.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Voice Call HUD Docked Inside Chat */}
      {callState !== 'idle' && (
        <div className="px-4 sm:px-6 py-3.5 border-b border-emerald-500/30 bg-gradient-to-r from-emerald-950/85 via-[#0B1732] to-indigo-950/85 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border-2 ${
                callPhase === 'speaking'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 animate-pulse'
                  : callPhase === 'thinking'
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : callPhase === 'muted'
                      ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                      : 'border-indigo-400 bg-indigo-500/20 text-indigo-300'
              }`}
            >
              {callState === 'connecting' ? <PhoneCall className="w-5 h-5 animate-pulse" /> : <Radio className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
                <span>
                  {callState === 'connecting'
                    ? isUr
                      ? 'لائیو کال ملائی جا رہی ہے...'
                      : 'Connecting Voice Call...'
                    : callPhase === 'speaking'
                      ? isUr
                        ? 'HASSAN AI بول رہا ہے...'
                        : 'HASSAN AI is speaking...'
                      : callPhase === 'thinking'
                        ? isUr
                          ? 'جواب سوچا جا رہا ہے...'
                          : 'Thinking...'
                        : callPhase === 'muted'
                          ? isUr
                            ? 'مائیک میوٹ ہے'
                            : 'Mic Muted'
                          : isUr
                            ? 'کال جاری ہے — آپ بولیں، میں سن رہا ہوں'
                            : 'Live Call Active — Go ahead and speak'}
                </span>
                <span className="font-mono text-xs text-emerald-300 tabular-nums">{formatCallDuration(callSeconds)}</span>
              </div>
              {liveDraftText ? (
                <p className="text-xs text-emerald-200 truncate">“{liveDraftText}”</p>
              ) : callStatusNote ? (
                <p className="text-xs text-slate-300 truncate">{callStatusNote}</p>
              ) : (
                micGranted &&
                !muted && (
                  <div className="flex items-center gap-1 pt-1 h-3">
                    {[12, 28, 45, 65, 85].map((threshold, idx) => (
                      <span
                        key={threshold}
                        className={`w-1 rounded-full transition-all duration-75 ${
                          micLevel >= threshold ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                        style={{ height: micLevel >= threshold ? `${7 + ((idx % 3) + 1) * 2}px` : '4px' }}
                      />
                    ))}
                  </div>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next: Language = callLang === 'ur' ? 'en' : 'ur';
                setCallLang(next);
                callLangRef.current = next;
                if (callMode === 'hands-free' && !mutedRef.current) {
                  armHandsFreeRecognition();
                }
              }}
              className="px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border bg-white/10 border-white/20 text-white hover:bg-white/20 cursor-pointer"
              title={isUr ? 'کال پر بولنے کی زبان بدلیں' : 'Switch spoken call language'}
            >
              <span>{callLang === 'ur' ? 'بول: اردو' : 'Speak: EN'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleCallMute}
              className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
                muted ? 'bg-rose-500/20 border-rose-400 text-rose-200' : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
              }`}
            >
              {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{muted ? (isUr ? 'ان میوٹ' : 'Unmute') : isUr ? 'میوٹ' : 'Mute'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSpeakerMuted((p) => !p)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
                speakerMuted ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
              }`}
            >
              {speakerMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{speakerMuted ? (isUr ? 'اسپیکر بند' : 'Speaker Off') : isUr ? 'اسپیکر' : 'Speaker'}</span>
            </button>

            {micGranted && (
              <button
                type="button"
                onClick={togglePushToTalkClip}
                className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
                  recordingClip ? 'bg-indigo-600 border-indigo-400 animate-pulse' : 'bg-white/10 border-white/20 hover:bg-white/20'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{recordingClip ? (isUr ? 'روک کر بھیجیں' : 'Stop & Send') : isUr ? 'بول کر بھیجیں' : 'Push-to-Talk'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={teardownCall}
              className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>{isUr ? 'کال کاٹیں' : 'End'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 relative">
        {/* Session History Drawer */}
        {showHistoryDrawer && user && (
          <div className="w-72 border-e border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090E23] overflow-y-auto p-3 space-y-2 shrink-0">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 py-1">
              {isUr ? 'پچھلی گفتگو' : 'Saved Conversations'}
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500 px-2 py-4">{isUr ? 'کوئی چیٹ ہسٹری نہیں ہے۔' : 'No chat sessions yet.'}</p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                    sessionId === s.id
                      ? 'bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 font-medium'
                      : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadSessionMessages(s.id)}
                    className="flex-1 text-start truncate cursor-pointer"
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete session"
                    onClick={() => deleteSession(s.id)}
                    className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* Unified Chat + Voice Conversation Stream */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {messages.length === 0 && !loading && (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4 py-10">
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {isUr ? 'لکھیں، مائیک سے بولیں یا لائیو کال کریں!' : 'Chat, Speak, Listen & Call — All in One Place'}
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {isUr
                    ? 'چیٹ جی پی ٹی کی طرح نیچے مائیک دبا کر بولیں، جواب بول کر سنیں، یا لائیو کال پر دوطرفہ بات کریں۔'
                    : 'Just like ChatGPT Voice: type below, tap the Mic to speak your prompt, hear answers aloud, or start a live 2-way voice call.'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full pt-2">
                  {[
                    isUr
                      ? 'نماز کے فرائض، واجبات اور سنتیں مکمل تفصیل سے بتائیں'
                      : 'Explain the pillars of Islam and daily Sunnah duas clearly',
                    isUr
                      ? 'کلاس دہم اسلامیات کا مکمل امتحانی پرچہ مع MCQs اور جوابات بنائیں'
                      : 'Create a complete Grade 10 Science Exam Paper with MCQs and Answer Key',
                    isUr
                      ? 'میتھ یا فزکس کے اہم نوٹس پی ڈی ایف کے لیے ترتیب سے لکھ دیں'
                      : 'Write structured study notes on Photosynthesis ready to export as PDF',
                    isUr
                      ? 'خوبصورت مسجد اور چاندنی رات کی تصویر بنائیں'
                      : 'Generate an image of a peaceful glowing mosque under the night sky',
                  ].map((example, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void sendMessageText(example)}
                      className="text-start p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 bg-slate-50/70 dark:bg-[#0D132D] text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-3xl rounded-2xl px-4 py-3.5 ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-[#111938] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 w-full sm:w-auto'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm sm:text-[15px] whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  ) : (
                    <div className="space-y-3">
                      {msg.imageUrl && (
                        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-black/5">
                          <img
                            src={msg.imageUrl}
                            alt={msg.imageAlt || 'Generated image'}
                            referrerPolicy="no-referrer"
                            className="w-full max-w-md max-h-96 object-cover block"
                          />
                          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white/80 dark:bg-[#090E23]/90 border-t border-slate-200 dark:border-slate-700 text-xs">
                            <span className="text-slate-600 dark:text-slate-300 truncate">
                              {msg.imageIsVector ? (isUr ? 'AI ویکٹر امیج' : 'AI Vector Image') : (isUr ? 'تیار شدہ تصویر' : 'Generated Image')}
                            </span>
                            <a
                              href={msg.imageUrl}
                              download={msg.imageIsVector ? 'hassan-ai-image.svg' : 'hassan-ai-image.jpg'}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white font-medium shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{isUr ? 'ڈاؤن لوڈ' : 'Download'}</span>
                            </a>
                          </div>
                        </div>
                      )}
                      <MarkdownRenderer content={msg.content} isRtl={isUr} />
                      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-xs text-slate-500 dark:text-slate-400">
                        <button
                          type="button"
                          onClick={() => void handleToggleSpeakMessage(msg)}
                          className={`inline-flex items-center gap-1 cursor-pointer ${
                            speakingMsgId === msg.id
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'hover:text-indigo-600 dark:hover:text-indigo-300'
                          }`}
                        >
                          {speakingMsgId === msg.id ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                          <span>{speakingMsgId === msg.id ? (isUr ? 'روکیں' : 'Stop') : isUr ? 'مکمل سنیں' : 'Listen All'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadPdf(msg)}
                          disabled={pdfBusyId === msg.id}
                          className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 font-medium cursor-pointer disabled:opacity-50"
                        >
                          {pdfBusyId === msg.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                          <span>{isUr ? 'پی ڈی ایف ڈاؤن لوڈ' : 'Download PDF'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer"
                        >
                          {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === msg.id ? t.copiedBtn : t.copyBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSave(msg)}
                          className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>{savedId === msg.id ? t.savedBtn : t.saveBtn}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-[#111938] border border-slate-200 dark:border-slate-800 inline-flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                  <span>{isUr ? 'جواب تیار ہو رہا ہے...' : 'HASSAN AI is thinking...'}</span>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm flex items-center justify-between gap-3">
                <span>{error}</span>
                {!user && error.toLowerCase().includes('sign up') && (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium shrink-0 cursor-pointer"
                  >
                    {t.signUp}
                  </button>
                )}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Unified Input Bar: Text Input + Mic Voice Input + Send + Voice Call Orb */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessageText(input);
            }}
            className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090E23]"
          >
            <div className="flex flex-col sm:flex-row sm:items-end gap-2 bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-700 rounded-xl p-2 focus-within:border-indigo-500">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessageText(input);
                  }
                }}
                placeholder={
                  callState !== 'idle'
                    ? isUr
                      ? 'کال جاری ہے — بولیں یا یہاں لکھ کر بھیجیں...'
                      : 'Call active — speak or type here...'
                    : dictating
                      ? isUr
                        ? 'سن رہا ہوں... اب بولیں'
                        : 'Listening... speak now'
                      : t.heroPlaceholder
                }
                className="w-full sm:flex-1 sm:order-2 resize-none bg-transparent px-2 py-1.5 text-sm sm:text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none max-h-36 min-h-[38px]"
              />

              <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:order-1 shrink-0">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleMicInput}
                    title={isUr ? 'مائیک سے بول کر پیغام بھیجیں' : 'Speak via Microphone'}
                    className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
                      dictating
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>

                  {callState === 'idle' && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        const p = input.trim();
                        if (p) {
                          void sendMessageText(isUr ? `تصویر بنا دیں: ${p}` : `Generate image: ${p}`);
                        } else {
                          setInput(isUr ? 'ایک مولوی کی تصویر بنا دیں' : 'Generate image of ');
                        }
                      }}
                      title={isUr ? 'پیغام کو تصویر میں بنائیں' : 'Generate Image from message'}
                      className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 sm:hidden">
                  {callState === 'idle' && (
                    <button
                      type="button"
                      onClick={startVoiceCall}
                      title={isUr ? 'لائیو وائس کال شروع کریں' : 'Start Live Voice Call'}
                      className="p-2 rounded-lg bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer shrink-0"
                    >
                      <PhoneCall className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span>{t.sendMessage}</span>
                  </button>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 sm:order-3 shrink-0">
                {callState === 'idle' && (
                  <button
                    type="button"
                    onClick={startVoiceCall}
                    title={isUr ? 'لائیو وائس کال شروع کریں' : 'Start Live Voice Call'}
                    className="p-2 rounded-lg bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    <PhoneCall className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>{t.sendMessage}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
