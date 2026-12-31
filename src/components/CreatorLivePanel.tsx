import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Coins,
  Copy,
  Download,
  Eye,
  Gift,
  Heart,
  Mic,
  MicOff,
  Monitor,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Upload,
  Users,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { apiRequest, getAuthToken } from '../lib/api';
import type {
  CreatorLiveGift,
  CreatorLiveGiftCatalogItem,
  CreatorLiveMessage,
  CreatorLiveSession,
  Language,
  UserProfile,
} from '../types/hassan';

interface CreatorLivePanelProps {
  language: Language;
  user: UserProfile | null;
  activeSession: CreatorLiveSession | null;
  startHosting: boolean;
  initialFormat?: 'long' | 'short';
  onClose: () => void;
  onRequireAuth: () => void;
  onCreditsUpdated: (credits: number) => void;
  onSessionsUpdated: (sessions: CreatorLiveSession[]) => void;
  onSwitchToRecord?: (format: 'long' | 'short') => void;
  onSaveReplayBlob: (blob: Blob, title: string, description: string, format: 'long' | 'short') => Promise<void>;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

type LiveFilterKey = 'normal' | 'glow' | 'warm' | 'cool' | 'vintage' | 'cinema' | 'bw' | 'vivid';

const LIVE_FILTERS: Array<{ key: LiveFilterKey; label: string; labelUr: string; css: string }> = [
  { key: 'normal', label: 'Normal', labelUr: 'اصل', css: 'none' },
  { key: 'glow', label: 'Glow', labelUr: 'گلو', css: 'brightness(1.12) contrast(1.04) saturate(1.12)' },
  { key: 'warm', label: 'Warm', labelUr: 'گرم', css: 'sepia(0.22) saturate(1.25) brightness(1.05)' },
  { key: 'cool', label: 'Cool', labelUr: 'ٹھنڈا', css: 'hue-rotate(15deg) saturate(1.08) contrast(1.05)' },
  { key: 'vintage', label: 'Vintage', labelUr: 'ونٹیج', css: 'sepia(0.45) contrast(1.12) brightness(0.96)' },
  { key: 'cinema', label: 'Cinema', labelUr: 'سنیما', css: 'contrast(1.22) saturate(0.88) brightness(0.95)' },
  { key: 'bw', label: 'B&W', labelUr: 'سیاہ و سفید', css: 'grayscale(1) contrast(1.18)' },
  { key: 'vivid', label: 'Vivid', labelUr: 'شوخ', css: 'saturate(1.48) contrast(1.1)' },
];

const FALLBACK_GIFTS: CreatorLiveGiftCatalogItem[] = [
  { key: 'rose', label: 'Rose', labelUr: 'گلاب', emoji: '🌹', credits: 5 },
  { key: 'heart', label: 'Heart', labelUr: 'دل', emoji: '💖', credits: 10 },
  { key: 'chai', label: 'Chai', labelUr: 'چائے', emoji: '☕', credits: 15 },
  { key: 'star', label: 'Star', labelUr: 'ستارہ', emoji: '⭐', credits: 25 },
  { key: 'crown', label: 'Crown', labelUr: 'تاج', emoji: '👑', credits: 50 },
  { key: 'rocket', label: 'Rocket', labelUr: 'راکٹ', emoji: '🚀', credits: 100 },
  { key: 'diamond', label: 'Diamond', labelUr: 'ہیرا', emoji: '💎', credits: 250 },
];

function playGiftChime() {
  try {
    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioContextCtor();
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.0001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.3);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // ignore autoplay block
  }
}

async function acquireCameraStream(
  mode: 'user' | 'environment'
): Promise<{ stream: MediaStream; audioAvailable: boolean }> {
  const attempts: MediaStreamConstraints[] = [
    { video: { facingMode: { ideal: mode } }, audio: true },
    { video: true, audio: true },
    { video: { facingMode: { ideal: mode } }, audio: false },
    { video: true, audio: false },
  ];
  let lastErr: unknown = null;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      return { stream, audioAvailable: stream.getAudioTracks().length > 0 };
    } catch (err) {
      lastErr = err;
      const name = (err as { name?: string })?.name || '';
      // If user explicitly denied permission, don't keep spamming prompts
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        throw err;
      }
    }
  }
  throw lastErr || new Error('Could not access camera.');
}

interface FloatingHeart {
  id: number;
  leftPct: number;
  color: string;
}

export const CreatorLivePanel: React.FC<CreatorLivePanelProps> = ({
  language,
  user,
  activeSession,
  startHosting,
  initialFormat = 'short',
  onClose,
  onRequireAuth,
  onCreditsUpdated,
  onSessionsUpdated,
  onSwitchToRecord,
  onSaveReplayBlob,
}) => {
  const isUr = language === 'ur';

  // Keep latest callbacks/values in refs so WebSocket lifecycle NEVER resets on parent re-renders
  const isUrRef = useRef(isUr);
  const userRef = useRef(user);
  const activeSessionRef = useRef(activeSession);
  const onCreditsUpdatedRef = useRef(onCreditsUpdated);
  const onSessionsUpdatedRef = useRef(onSessionsUpdated);
  isUrRef.current = isUr;
  userRef.current = user;
  activeSessionRef.current = activeSession;
  onCreditsUpdatedRef.current = onCreditsUpdated;
  onSessionsUpdatedRef.current = onSessionsUpdated;

  const [title, setTitle] = useState('');
  const [description] = useState('');
  const [format, setFormat] = useState<'long' | 'short'>(initialFormat);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [selectedFilter, setSelectedFilter] = useState<LiveFilterKey>('normal');
  const [showFilters, setShowFilters] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [videoOnlyNotice, setVideoOnlyNotice] = useState(false);
  const [audioOnlyMode, setAudioOnlyMode] = useState(false);
  const [copiedAppLink, setCopiedAppLink] = useState(false);

  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'closed'>('connecting');
  const [isLive, setIsLive] = useState(false);
  const [startingLive, setStartingLive] = useState(false);
  const [liveSession, setLiveSession] = useState<CreatorLiveSession | null>(activeSession);
  const [viewersCount, setViewersCount] = useState(activeSession?.viewersCount ?? 0);
  const [likesCount, setLikesCount] = useState(activeSession?.likesCount ?? 0);
  const [giftsCredits, setGiftsCredits] = useState(activeSession?.giftsCredits ?? 0);
  const [messages, setMessages] = useState<CreatorLiveMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [statusError, setStatusError] = useState('');
  const [streamEnded, setStreamEnded] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [replayBlob, setReplayBlob] = useState<Blob | null>(null);
  const [replayUrl, setReplayUrl] = useState('');
  const [savingReplay, setSavingReplay] = useState(false);
  const [replaySaved, setReplaySaved] = useState(false);

  const [giftCatalog, setGiftCatalog] = useState<CreatorLiveGiftCatalogItem[]>(FALLBACK_GIFTS);
  const [showGiftDrawer, setShowGiftDrawer] = useState(false);
  const [giftSendingKey, setGiftSendingKey] = useState<string | null>(null);
  const [activeGiftBanner, setActiveGiftBanner] = useState<CreatorLiveGift | null>(null);
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingStartRef = useRef<Record<string, unknown> | null>(null);
  const startTimeoutRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);
  const sourceVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const rawStreamRef = useRef<MediaStream | null>(null);
  const broadcastStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const hostPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPeerRef = useRef<RTCPeerConnection | null>(null);
  const thumbTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const replayChunksRef = useRef<Blob[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const giftBannerTimerRef = useRef<number | null>(null);
  const heartSeqRef = useRef(0);
  const [remoteConnected, setRemoteConnected] = useState(false);

  const filterRef = useRef<LiveFilterKey>('normal');
  const facingRef = useRef<'user' | 'environment'>('user');
  const formatRef = useRef<'long' | 'short'>(format);
  const micMutedRef = useRef(micMuted);
  filterRef.current = selectedFilter;
  facingRef.current = facingMode;
  formatRef.current = format;
  micMutedRef.current = micMuted;

  const activeFilterCss = LIVE_FILTERS.find((f) => f.key === selectedFilter)?.css || 'none';

  useEffect(() => {
    void apiRequest<{ gifts: CreatorLiveGiftCatalogItem[] }>('/api/creator/live/gifts')
      .then((res) => {
        if (Array.isArray(res.gifts) && res.gifts.length > 0) setGiftCatalog(res.gifts);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (replayUrl) URL.revokeObjectURL(replayUrl);
      if (giftBannerTimerRef.current !== null) window.clearTimeout(giftBannerTimerRef.current);
      if (startTimeoutRef.current !== null) window.clearTimeout(startTimeoutRef.current);
    };
  }, [replayUrl]);

  const spawnHeartsBurst = useCallback((count = 4) => {
    const colors = ['text-rose-500', 'text-pink-400', 'text-red-500', 'text-amber-400'];
    const created: FloatingHeart[] = [];
    for (let i = 0; i < count; i++) {
      heartSeqRef.current += 1;
      created.push({
        id: heartSeqRef.current,
        leftPct: 68 + Math.random() * 24,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
    setFloatingHearts((prev) => [...prev.slice(-14), ...created]);
    const ids = new Set(created.map((c) => c.id));
    window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 1800);
  }, []);

  const showGiftBanner = useCallback(
    (gift: CreatorLiveGift) => {
      setActiveGiftBanner(gift);
      playGiftChime();
      spawnHeartsBurst(6);
      if (giftBannerTimerRef.current !== null) window.clearTimeout(giftBannerTimerRef.current);
      giftBannerTimerRef.current = window.setTimeout(() => {
        setActiveGiftBanner(null);
      }, 3600);
    },
    [spawnHeartsBurst]
  );

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const stopDrawLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startCanvasLoop = useCallback(() => {
    stopDrawLoop();
    const render = () => {
      const video = sourceVideoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        const targetW = formatRef.current === 'short' ? 720 : 1280;
        const targetH = formatRef.current === 'short' ? 1280 : 720;
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const vw = video.videoWidth || targetW;
          const vh = video.videoHeight || targetH;
          const targetAspect = targetW / targetH;
          const videoAspect = vw / vh;
          let sx = 0;
          let sy = 0;
          let sw = vw;
          let sh = vh;
          if (videoAspect > targetAspect) {
            sw = vh * targetAspect;
            sx = (vw - sw) / 2;
          } else {
            sh = vw / targetAspect;
            sy = (vh - sh) / 2;
          }
          ctx.save();
          const f = LIVE_FILTERS.find((x) => x.key === filterRef.current);
          ctx.filter = f ? f.css : 'none';
          if (facingRef.current === 'user') {
            ctx.translate(targetW, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
          ctx.restore();
        }
      }
      rafRef.current = window.requestAnimationFrame(render);
    };
    rafRef.current = window.requestAnimationFrame(render);
  }, [stopDrawLoop]);

  const stopMediaAndPeers = useCallback(() => {
    stopDrawLoop();
    if (thumbTimerRef.current !== null) {
      window.clearInterval(thumbTimerRef.current);
      thumbTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (startTimeoutRef.current !== null) {
      window.clearTimeout(startTimeoutRef.current);
      startTimeoutRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    hostPeersRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore
      }
    });
    hostPeersRef.current.clear();
    if (viewerPeerRef.current) {
      try {
        viewerPeerRef.current.close();
      } catch {
        // ignore
      }
      viewerPeerRef.current = null;
    }
    if (rawStreamRef.current) {
      rawStreamRef.current.getTracks().forEach((t) => t.stop());
      rawStreamRef.current = null;
    }
    broadcastStreamRef.current = null;
    if (sourceVideoRef.current) sourceVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setCameraReady(false);
    setRemoteConnected(false);
    setFlashOn(false);
  }, [stopDrawLoop]);

  const openCamera = useCallback(
    async (mode: 'user' | 'environment' = facingRef.current) => {
      setStatusError('');
      setVideoOnlyNotice(false);
      setCameraLoading(true);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraLoading(false);
        setStatusError(
          isUrRef.current
            ? 'اس براؤزر میں ان ایپ کیمرہ دستیاب نہیں۔ HTTPS یا تازہ Chrome/Safari استعمال کریں۔'
            : 'In-app camera is unavailable in this browser. Use HTTPS or a modern browser.'
        );
        return;
      }
      try {
        const { stream, audioAvailable } = await acquireCameraStream(mode);
        if (unmountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.getAudioTracks().forEach((t) => {
          t.enabled = !micMutedRef.current;
        });

        const prevStream = rawStreamRef.current;
        rawStreamRef.current = stream;
        if (prevStream) {
          prevStream.getTracks().forEach((t) => t.stop());
        }

        setFacingMode(mode);
        setCameraReady(true);
        setVideoOnlyNotice(!audioAvailable);
        setCameraLoading(false);

        const attach = () => {
          const vid = sourceVideoRef.current;
          if (vid) {
            vid.srcObject = stream;
            void vid.play().catch(() => {});
          }
        };
        attach();
        window.requestAnimationFrame(() => {
          attach();
          startCanvasLoop();
        });

        // Swap audio track in existing WebRTC peers cleanly if flipping while live
        const newAudio = stream.getAudioTracks()[0];
        if (newAudio) {
          hostPeersRef.current.forEach((pc) => {
            const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
            if (audioSender) {
              void audioSender.replaceTrack(newAudio).catch(() => {});
            }
          });
        }
      } catch (err) {
        setCameraLoading(false);
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatusError(
            isUrRef.current
              ? 'کیمرہ کی اجازت بند ہے۔ براؤزر کے ایڈریس بار سے Camera اور Mic کو Allow کریں اور دوبارہ کوشش کریں۔'
              : 'Camera permission was blocked. Allow Camera & Mic in your browser address bar, then tap Retry.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setStatusError(
            isUrRef.current ? 'اس ڈیوائس پر کوئی کیمرہ نہیں ملا۔' : 'No camera device was found on this device.'
          );
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setStatusError(
            isUrRef.current
              ? 'کیمرہ کسی اور ایپ میں استعمال ہو رہا ہے۔ اسے بند کر کے دوبارہ کوشش کریں یا آڈیو لائیو جائیں۔'
              : 'Camera is busy in another app/tab. Tap Retry Camera, Share Screen, or go Audio Live.'
          );
        } else {
          setStatusError(
            isUrRef.current
              ? 'کیمرہ اوپن نہیں ہو سکا۔ نیچے "Audio Live" یا "Share Screen" استعمال کریں، یا براہِ راست لنک کاپی کر کے Chrome/Safari میں کھولیں۔'
              : 'Could not open camera here. Try Retry Camera, Audio Live, Share Screen, or open the direct link in your browser.'
          );
        }
      }
    },
    [startCanvasLoop]
  );

  const startAudioLiveMode = useCallback(async () => {
    setStatusError('');
    setAudioOnlyMode(true);
    setCameraReady(true);
    setCameraLoading(false);
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (rawStreamRef.current) rawStreamRef.current.getTracks().forEach((t) => t.stop());
        rawStreamRef.current = audioStream;
        broadcastStreamRef.current = audioStream;
      } catch {
        // Still allow chat/gifts live room even without mic!
        rawStreamRef.current = null;
        broadcastStreamRef.current = null;
      }
    }
  }, []);

  const startScreenShareLive = useCallback(async () => {
    setStatusError('');
    const mediaDevices = navigator.mediaDevices as MediaDevices & {
      getDisplayMedia?: (opts?: DisplayMediaStreamOptions) => Promise<MediaStream>;
    };
    if (!mediaDevices?.getDisplayMedia) {
      setStatusError(
        isUrRef.current ? 'اس براؤزر میں اسکرین شیئر دستیاب نہیں۔' : 'Screen sharing is not supported here.'
      );
      return;
    }
    try {
      const displayStream = await mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (rawStreamRef.current) rawStreamRef.current.getTracks().forEach((t) => t.stop());
      rawStreamRef.current = displayStream;
      broadcastStreamRef.current = displayStream;
      setAudioOnlyMode(false);
      setCameraReady(true);
      setFormat('long');
      if (sourceVideoRef.current) {
        sourceVideoRef.current.srcObject = displayStream;
        void sourceVideoRef.current.play().catch(() => {});
      }
      startCanvasLoop();
    } catch {
      setStatusError(isUrRef.current ? 'اسکرین شیئر منسوخ کر دی گئی۔' : 'Screen share was cancelled.');
    }
  }, [startCanvasLoop]);

  const handleCopyDirectLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedAppLink(true);
      window.setTimeout(() => setCopiedAppLink(false), 2500);
    } catch {
      // ignore
    }
  };

  // Auto-open in-app camera on mount with brief delay so previous camera releases cleanly on mobile
  useEffect(() => {
    unmountedRef.current = false;
    let t: number | null = null;
    if (startHosting) {
      t = window.setTimeout(() => {
        if (!unmountedRef.current) void openCamera('user');
      }, 160);
    }
    return () => {
      unmountedRef.current = true;
      if (t !== null) window.clearTimeout(t);
      stopMediaAndPeers();
    };
  }, [openCamera, startHosting, stopMediaAndPeers]);

  // Sync mic mute live
  useEffect(() => {
    if (rawStreamRef.current) {
      rawStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !micMuted;
      });
    }
  }, [micMuted]);

  const toggleFlash = async () => {
    const next = !flashOn;
    setFlashOn(next);
    const track = rawStreamRef.current?.getVideoTracks()[0];
    if (track && 'applyConstraints' in track) {
      try {
        const caps = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
        if (caps?.torch) {
          await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
        }
      } catch {
        // fallback ring-light glow on screen
      }
    }
  };

  const getOrBuildBroadcastStream = useCallback((): MediaStream | null => {
    const raw = rawStreamRef.current;
    if (!raw) return null;
    if (!broadcastStreamRef.current) {
      const out = new MediaStream();
      const canvas = canvasRef.current;
      let addedCanvasVideo = false;
      if (canvas && typeof canvas.captureStream === 'function') {
        try {
          if (canvas.width < 10) {
            canvas.width = formatRef.current === 'short' ? 720 : 1280;
            canvas.height = formatRef.current === 'short' ? 1280 : 720;
          }
          const cStream = canvas.captureStream(24);
          const vTrack = cStream.getVideoTracks()[0];
          if (vTrack) {
            out.addTrack(vTrack);
            addedCanvasVideo = true;
          }
        } catch {
          addedCanvasVideo = false;
        }
      }
      if (!addedCanvasVideo) {
        raw.getVideoTracks().forEach((t) => out.addTrack(t));
      }
      raw.getAudioTracks().forEach((t) => out.addTrack(t));
      broadcastStreamRef.current = out;
    }
    return broadcastStreamRef.current;
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  // Stable WebSocket connection with auto-reconnect — ONLY depends on [activeSession?.id, startHosting]
  const activeSessionId = activeSession?.id || '';
  useEffect(() => {
    let closedByUs = false;

    const connect = () => {
      if (closedByUs) return;
      setWsStatus('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAuthToken() || '';
      const wsUrl = `${protocol}//${window.location.host}/ws/creator-live${
        token ? `?token=${encodeURIComponent(token)}` : ''
      }`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (closedByUs) {
          ws.close();
          return;
        }
        setWsStatus('open');
        if (!startHosting && activeSessionRef.current) {
          ws.send(
            JSON.stringify({
              type: 'live:join',
              sessionId: activeSessionRef.current.id,
              viewerName: userRef.current?.name || 'Viewer',
            })
          );
        }
        if (pendingStartRef.current) {
          ws.send(JSON.stringify(pendingStartRef.current));
          pendingStartRef.current = null;
        }
      };

      ws.onerror = () => {
        setWsStatus('closed');
      };

      ws.onclose = () => {
        if (closedByUs) return;
        setWsStatus('closed');
        if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = window.setTimeout(connect, 2200);
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data || '{}')) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(msg.type || '');

        if (type === 'live:list' || type === 'live:ready') {
          if (Array.isArray(msg.liveSessions)) {
            onSessionsUpdatedRef.current(msg.liveSessions as CreatorLiveSession[]);
          }
          return;
        }

        if (type === 'live:error') {
          if (startTimeoutRef.current !== null) {
            window.clearTimeout(startTimeoutRef.current);
            startTimeoutRef.current = null;
          }
          setStartingLive(false);
          setGiftSendingKey(null);
          setStatusError(String(msg.error || 'Live error'));
          return;
        }

        if (type === 'live:credits') {
          setGiftSendingKey(null);
          if (typeof msg.credits === 'number' && Number.isFinite(msg.credits)) {
            onCreditsUpdatedRef.current(msg.credits);
          }
          return;
        }

        if (type === 'live:started') {
          if (startTimeoutRef.current !== null) {
            window.clearTimeout(startTimeoutRef.current);
            startTimeoutRef.current = null;
          }
          const s = msg.session as CreatorLiveSession;
          setStartingLive(false);
          setLiveSession(s);
          setIsLive(true);
          setStreamEnded(false);
          setElapsedSec(0);
          setViewersCount(0);
          setLikesCount(0);
          setGiftsCredits(0);
          setMessages([]);
          setReplayBlob(null);
          setReplaySaved(false);

          if (elapsedTimerRef.current !== null) window.clearInterval(elapsedTimerRef.current);
          elapsedTimerRef.current = window.setInterval(() => {
            setElapsedSec((prev) => prev + 1);
          }, 1000);

          if (thumbTimerRef.current !== null) window.clearInterval(thumbTimerRef.current);
          const sendThumb = () => {
            const vid = sourceVideoRef.current;
            const canvas = canvasRef.current;
            const src = canvas && canvas.width >= 10 ? canvas : vid && vid.readyState >= 2 ? vid : null;
            if (!src) return;
            const srcW = src instanceof HTMLCanvasElement ? src.width : src.videoWidth || 320;
            const srcH = src instanceof HTMLCanvasElement ? src.height : src.videoHeight || 180;
            const snap = document.createElement('canvas');
            const tw = 320;
            const th = Math.max(180, Math.round((srcH / Math.max(1, srcW)) * tw));
            snap.width = tw;
            snap.height = th;
            const ctx = snap.getContext('2d');
            if (!ctx) return;
            ctx.drawImage(src, 0, 0, tw, th);
            sendWs({ type: 'live:thumb', thumbnailData: snap.toDataURL('image/jpeg', 0.58) });
          };
          window.setTimeout(sendThumb, 700);
          thumbTimerRef.current = window.setInterval(sendThumb, 3500);

          const outStream = getOrBuildBroadcastStream();
          if (outStream && typeof MediaRecorder !== 'undefined') {
            try {
              const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
                ? 'video/webm;codecs=vp8,opus'
                : MediaRecorder.isTypeSupported('video/webm')
                ? 'video/webm'
                : '';
              const rec = mime
                ? new MediaRecorder(outStream, { mimeType: mime, videoBitsPerSecond: 1_500_000 })
                : new MediaRecorder(outStream);
              replayChunksRef.current = [];
              rec.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) replayChunksRef.current.push(ev.data);
              };
              rec.onstop = () => {
                if (replayChunksRef.current.length > 0) {
                  const blob = new Blob(replayChunksRef.current, { type: rec.mimeType || mime || 'video/webm' });
                  setReplayBlob(blob);
                  setReplayUrl(URL.createObjectURL(blob));
                }
              };
              recorderRef.current = rec;
              rec.start(1000);
            } catch {
              // replay optional
            }
          }
          return;
        }

        if (type === 'live:joined') {
          const s = msg.session as CreatorLiveSession | null;
          if (s) {
            setLiveSession(s);
            setLikesCount(s.likesCount ?? 0);
            setGiftsCredits(s.giftsCredits ?? 0);
          }
          setViewersCount(Number(msg.viewersCount || 0));
          if (Array.isArray(msg.messages)) setMessages(msg.messages as CreatorLiveMessage[]);
          return;
        }

        if (type === 'live:viewers') {
          setViewersCount(Number(msg.viewersCount || 0));
          return;
        }

        if (type === 'live:like') {
          setLikesCount(Number(msg.likesCount || 0));
          spawnHeartsBurst(3);
          return;
        }

        if (type === 'live:gift') {
          setGiftSendingKey(null);
          const gift = msg.gift as CreatorLiveGift | undefined;
          if (typeof msg.giftsCredits === 'number') setGiftsCredits(msg.giftsCredits);
          if (gift) showGiftBanner(gift);
          return;
        }

        if (type === 'live:chat') {
          const m = msg.message as CreatorLiveMessage | undefined;
          if (m) setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          return;
        }

        if (type === 'live:ended') {
          setStreamEnded(true);
          setIsLive(false);
          stopMediaAndPeers();
          return;
        }

        if (type === 'live:viewer-joined') {
          const outStream = getOrBuildBroadcastStream();
          const viewerId = String(msg.viewerId || '');
          if (!outStream || !viewerId) return;
          const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
          hostPeersRef.current.set(viewerId, pc);
          outStream.getTracks().forEach((track) => {
            pc.addTrack(track, outStream);
          });
          pc.onicecandidate = (ev) => {
            if (ev.candidate) {
              sendWs({ type: 'live:ice', targetId: viewerId, candidate: ev.candidate });
            }
          };
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({ type: 'live:offer', targetId: viewerId, sdp: offer });
          } catch {
            pc.close();
            hostPeersRef.current.delete(viewerId);
          }
          return;
        }

        if (type === 'live:viewer-left') {
          const viewerId = String(msg.viewerId || '');
          const pc = hostPeersRef.current.get(viewerId);
          if (pc) {
            pc.close();
            hostPeersRef.current.delete(viewerId);
          }
          return;
        }

        if (type === 'live:answer') {
          const viewerId = String(msg.viewerId || '');
          const pc = hostPeersRef.current.get(viewerId);
          if (pc && msg.sdp) {
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
            } catch {
              // ignore SDP race
            }
          }
          return;
        }

        if (type === 'live:offer') {
          if (viewerPeerRef.current) viewerPeerRef.current.close();
          const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
          viewerPeerRef.current = pc;
          pc.ontrack = (ev) => {
            const remoteStream = ev.streams[0];
            if (remoteStream && remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = remoteStream;
              void remoteVideoRef.current.play().catch(() => {});
              setRemoteConnected(true);
            }
          };
          pc.onicecandidate = (ev) => {
            if (ev.candidate) sendWs({ type: 'live:ice', candidate: ev.candidate });
          };
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendWs({ type: 'live:answer', sdp: answer });
          } catch {
            setStatusError(
              isUrRef.current ? 'لائیو ویڈیو کنیکشن قائم نہیں ہو سکا۔' : 'Could not connect to live video stream.'
            );
          }
          return;
        }

        if (type === 'live:ice' && msg.candidate) {
          try {
            if (msg.fromHost && viewerPeerRef.current) {
              await viewerPeerRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit));
            } else if (msg.viewerId) {
              const pc = hostPeersRef.current.get(String(msg.viewerId));
              if (pc) await pc.addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit));
            }
          } catch {
            // ignore late ICE
          }
        }
      };
    };

    connect();

    return () => {
      closedByUs = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      const ws = wsRef.current;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: startHosting ? 'live:end' : 'live:leave' }));
        }
        ws.close();
        wsRef.current = null;
      }
    };
  }, [activeSessionId, getOrBuildBroadcastStream, sendWs, showGiftBanner, spawnHeartsBurst, startHosting, stopMediaAndPeers]);

  const handleGoLive = () => {
    setStatusError('');
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!cameraReady && !audioOnlyMode) {
      void startAudioLiveMode();
    }
    const cleanTitle =
      title.trim().length >= 3
        ? title.trim()
        : isUr
        ? `${user.name || 'کریئیٹر'} کی لائیو اسٹریم`
        : `${user.name || 'Creator'} is LIVE`;
    setTitle(cleanTitle);
    setStartingLive(true);

    const payload = {
      type: 'live:start',
      title: cleanTitle,
      description: description.trim(),
      format,
    };

    const sent = sendWs(payload);
    if (!sent) {
      // Queue until WS finishes opening instead of silently dropping!
      pendingStartRef.current = payload;
    }

    if (startTimeoutRef.current !== null) window.clearTimeout(startTimeoutRef.current);
    startTimeoutRef.current = window.setTimeout(() => {
      setStartingLive(false);
      pendingStartRef.current = null;
      setStatusError(
        isUr
          ? 'لائیو سرور سے رابطہ نہیں ہو سکا۔ دوبارہ کوشش کریں یا پیج ری فریش کریں۔'
          : 'Could not connect to live server. Please try again.'
      );
    }, 6500);
  };

  const handleEndLive = () => {
    sendWs({ type: 'live:end' });
    setIsLive(false);
    setStreamEnded(true);
    stopMediaAndPeers();
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const text = chatInput.trim();
    if (!text) return;
    sendWs({ type: 'live:chat', body: text });
    setChatInput('');
  };

  const handleLike = () => {
    spawnHeartsBurst(2);
    sendWs({ type: 'live:like' });
  };

  const handleSendGift = (gift: CreatorLiveGiftCatalogItem) => {
    setStatusError('');
    if (!user) {
      onRequireAuth();
      return;
    }
    if (startHosting) return;
    if (user.credits < gift.credits) {
      setStatusError(
        isUr
          ? `آپ کے پاس کم کریڈٹس ہیں۔ ${gift.credits} کریڈٹ درکار ہیں (موجودہ: ${user.credits})۔`
          : `Insufficient credits. Need ${gift.credits} Cr (balance: ${user.credits} Cr).`
      );
      return;
    }
    setGiftSendingKey(gift.key);
    sendWs({ type: 'live:gift', giftKey: gift.key });
    setShowGiftDrawer(false);
  };

  const handleDownloadReplay = () => {
    if (!replayUrl || !replayBlob) return;
    const ext = replayBlob.type.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = replayUrl;
    a.download = `live-replay-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePublishReplay = async () => {
    if (!replayBlob) return;
    const finalTitle = title.trim() || `${user?.name || 'Creator'} Live Replay`;
    setSavingReplay(true);
    setStatusError('');
    try {
      await onSaveReplayBlob(replayBlob, finalTitle, description.trim(), format);
      setReplaySaved(true);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to save replay.');
    } finally {
      setSavingReplay(false);
    }
  };

  const displaySession = liveSession || activeSession;
  const isShortStream = (startHosting ? format : displaySession?.format) === 'short';
  const showCameraStage = (startHosting || (!startHosting && Boolean(displaySession))) && !streamEnded;

  return (
    <div className="space-y-4" dir={isUr ? 'rtl' : 'ltr'}>
      <style>{`
        @keyframes liveHeartRise {
          0% { transform: translateY(0) scale(0.85); opacity: 1; }
          100% { transform: translateY(-180px) scale(1.25); opacity: 0; }
        }
        @keyframes giftSlideIn {
          0% { transform: translateX(-28px) scale(0.92); opacity: 0; }
          15% { transform: translateX(0) scale(1); opacity: 1; }
          85% { transform: translateX(0) scale(1); opacity: 1; }
          100% { transform: translateX(20px) scale(0.96); opacity: 0; }
        }
      `}</style>

      {/* Offscreen canvas strictly for WebRTC filtered outgoing stream + replay recording */}
      <canvas ref={canvasRef} className="hidden" />

      {statusError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
          <span>{statusError}</span>
          {startHosting && !cameraReady && (
            <button
              type="button"
              onClick={() => void openCamera(facingMode)}
              className="px-3 py-1 rounded-full bg-red-600 text-white font-semibold shrink-0"
            >
              {isUr ? 'کیمرہ دوبارہ کھولیں' : 'Retry Camera'}
            </button>
          )}
        </div>
      )}

      {videoOnlyNotice && startHosting && cameraReady && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200">
          {isUr
            ? 'کیمرہ آن ہے لیکن مائیک دستیاب نہیں، اس لیے ویڈیو بغیر آواز کے لائیو ہو گی۔'
            : 'Camera is live, but no microphone was detected — streaming video only.'}
        </div>
      )}

      {showCameraStage && (
        <div className={`grid grid-cols-1 gap-5 items-start ${isLive || !startHosting ? 'lg:grid-cols-12' : ''}`}>
          <div className={isLive || !startHosting ? 'lg:col-span-7' : 'w-full'}>
            <div
              className={`relative mx-auto rounded-3xl overflow-hidden bg-black shadow-2xl select-none ${
                isShortStream ? 'aspect-[9/16] max-h-[650px] max-w-[390px]' : 'aspect-video max-w-4xl'
              } ${flashOn && facingMode === 'user' ? 'ring-[10px] ring-white/90' : 'border border-slate-800'}`}
            >
              {/* VISIBLE LIVE <video> FOR GUARANTEED 60FPS DISPLAY ON ALL MOBILE & DESKTOP BROWSERS */}
              {startHosting ? (
                <>
                  <video
                    ref={sourceVideoRef}
                    muted
                    autoPlay
                    playsInline
                    className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                    style={{ filter: activeFilterCss }}
                  />
                  {!cameraReady ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 text-white gap-3 p-6 text-center">
                      <Camera className="w-10 h-10 text-red-500 animate-pulse" />
                      <p className="text-xs text-slate-300 max-w-xs">
                        {cameraLoading
                          ? isUr
                            ? 'ان ایپ کیمرہ کھل رہا ہے...'
                            : 'Opening in-app camera...'
                          : isUr
                          ? 'کیمرہ اوپن کریں، یا آڈیو لائیو / اسکرین شیئر لائیو شروع کریں:'
                          : 'Open camera, or start Audio Live / Screen Share right here:'}
                      </p>
                      {!cameraLoading && (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openCamera(facingMode)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>{isUr ? 'کیمرہ کھولیں' : 'Open Camera'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void startAudioLiveMode()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                          >
                            <Mic className="w-3.5 h-3.5" />
                            <span>{isUr ? 'آڈیو لائیو' : 'Audio Live'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void startScreenShareLive()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold"
                          >
                            <Monitor className="w-3.5 h-3.5" />
                            <span>{isUr ? 'اسکرین شیئر' : 'Screen Share'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyDirectLink()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/25 text-white/85 hover:bg-white/10 text-[11px] font-semibold"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedAppLink ? (isUr ? 'لنک کاپی ہو گیا!' : 'Copied!') : isUr ? 'ڈائریکٹ لنک کاپی' : 'Copy Link'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : audioOnlyMode ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-950 text-white gap-3 p-6 text-center">
                      <div className="w-20 h-20 rounded-full bg-red-600/25 border-2 border-red-500 flex items-center justify-center animate-pulse">
                        <Mic className="w-9 h-9 text-red-400" />
                      </div>
                      <div className="text-sm font-bold">{user?.name || (isUr ? 'لائیو میزبان' : 'Live Host')}</div>
                      <div className="text-xs text-slate-300">
                        {isUr ? 'آڈیو لائیو موڈ فعال ہے — گفٹس اور چیٹ کھلے ہیں!' : 'Audio Live mode ready — chat & gifts enabled!'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAudioOnlyMode(false);
                          void openCamera(facingMode);
                        }}
                        className="px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold"
                      >
                        {isUr ? 'کیمرہ دوبارہ آن کریں' : 'Try Camera Again'}
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                  {!remoteConnected && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-300 text-xs gap-2 p-4 text-center">
                      <Radio className="w-8 h-8 text-red-500 animate-pulse" />
                      <span>{isUr ? 'لائیو ویڈیو سے جڑ رہے ہیں...' : 'Connecting to live stream...'}</span>
                    </div>
                  )}
                </>
              )}

              {/* TOP OVERLAY BAR */}
              <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2">
                {isLive || !startHosting ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      LIVE
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/60 text-white text-[11px] font-semibold tabular-nums backdrop-blur-sm">
                      <Eye className="w-3.5 h-3.5" />
                      {viewersCount}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/95 text-slate-950 text-[11px] font-bold tabular-nums">
                      <Coins className="w-3.5 h-3.5" />
                      {giftsCredits}
                    </span>
                    {startHosting && (
                      <span className="px-2 py-1 rounded-full bg-black/60 text-white text-[11px] font-mono tabular-nums backdrop-blur-sm">
                        {formatTimer(elapsedSec)}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormat((f) => (f === 'short' ? 'long' : 'short'))}
                      className="px-3 py-1 rounded-full bg-black/60 text-white text-[11px] font-semibold backdrop-blur-sm"
                    >
                      {format === 'short' ? '9:16' : '16:9'}
                    </button>
                    {wsStatus !== 'open' && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-500/80 text-slate-950 text-[10px] font-bold">
                        {isUr ? 'جڑ رہے ہیں...' : 'Connecting...'}
                      </span>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (isLive) handleEndLive();
                    onClose();
                  }}
                  className="p-2 rounded-full bg-black/60 text-white hover:bg-black/80 backdrop-blur-sm"
                  aria-label="Close Live"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* RIGHT VERTICAL TIKTOK TOOL RAIL */}
              {startHosting && (
                <div className="absolute end-2.5 top-16 z-20 flex flex-col items-center gap-3 text-white text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => void openCamera(facingMode === 'user' ? 'environment' : 'user')}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <span className="p-2.5 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-sm">
                      <RefreshCw className="w-4 h-4" />
                    </span>
                    <span>{isUr ? 'فلپ' : 'Flip'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFilters((p) => !p)}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <span
                      className={`p-2.5 rounded-full backdrop-blur-sm ${
                        showFilters || selectedFilter !== 'normal'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-black/55 hover:bg-black/80'
                      }`}
                    >
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <span>{isUr ? 'فلٹرز' : 'Filters'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFlash()}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <span
                      className={`p-2.5 rounded-full backdrop-blur-sm ${
                        flashOn ? 'bg-white text-slate-950' : 'bg-black/55 hover:bg-black/80'
                      }`}
                    >
                      {flashOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                    </span>
                    <span>{isUr ? 'فلیش' : 'Flash'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMicMuted((m) => !m)}
                    className="flex flex-col items-center gap-0.5"
                  >
                    <span
                      className={`p-2.5 rounded-full backdrop-blur-sm ${
                        micMuted ? 'bg-rose-600' : 'bg-black/55 hover:bg-black/80'
                      }`}
                    >
                      {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </span>
                    <span>{micMuted ? (isUr ? 'میوٹ' : 'Muted') : isUr ? 'مائیک' : 'Mic'}</span>
                  </button>
                </div>
              )}

              {/* Animated Gift Combo Banner */}
              {activeGiftBanner && (
                <div
                  key={activeGiftBanner.id}
                  className="absolute top-16 start-3 z-20 flex items-center gap-2.5 rounded-full bg-gradient-to-r from-amber-500/95 via-rose-500/95 to-pink-600/95 text-white ps-3 pe-4 py-1.5 shadow-2xl pointer-events-none"
                  style={{ animation: 'giftSlideIn 3.5s ease forwards' }}
                >
                  <span className="text-3xl leading-none">{activeGiftBanner.giftEmoji}</span>
                  <div className="leading-tight">
                    <div className="text-xs font-extrabold">{activeGiftBanner.senderName}</div>
                    <div className="text-[11px] font-semibold opacity-95">
                      {isUr
                        ? `${activeGiftBanner.giftLabel} بھیجا (+${activeGiftBanner.credits} Cr)`
                        : `Sent ${activeGiftBanner.giftLabel} (+${activeGiftBanner.credits} Cr)`}
                    </div>
                  </div>
                </div>
              )}

              {/* Floating Hearts */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
                {floatingHearts.map((h) => (
                  <span
                    key={h.id}
                    className={`absolute bottom-16 text-2xl ${h.color}`}
                    style={{ left: `${h.leftPct}%`, animation: 'liveHeartRise 1.7s ease-out forwards' }}
                  >
                    ♥
                  </span>
                ))}
              </div>

              {/* BOTTOM OVERLAY */}
              <div className="absolute bottom-0 inset-x-0 z-20 p-3.5 pt-10 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-2.5">
                {startHosting && showFilters && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {LIVE_FILTERS.map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setSelectedFilter(f.key)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          selectedFilter === f.key
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-black/65 text-white hover:bg-black/85'
                        }`}
                      >
                        {isUr ? f.labelUr : f.label}
                      </button>
                    ))}
                  </div>
                )}

                {startHosting && !isLive ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={140}
                      placeholder={
                        isUr ? 'لائیو کا عنوان لکھیں (اختیاری)...' : 'Add a LIVE title (optional)...'
                      }
                      className="w-full rounded-xl bg-black/55 border border-white/25 backdrop-blur-sm px-3.5 py-2 text-xs text-white placeholder:text-white/65 focus:outline-none focus:border-red-400"
                    />

                    <button
                      type="button"
                      disabled={startingLive}
                      onClick={handleGoLive}
                      className="w-full py-3 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-extrabold tracking-wide shadow-xl flex items-center justify-center gap-2 active:scale-95 transition-transform"
                    >
                      <Radio className="w-4 h-4" />
                      <span>
                        {startingLive
                          ? isUr
                            ? 'لائیو شروع ہو رہا ہے...'
                            : 'Starting LIVE...'
                          : !cameraReady
                          ? isUr
                            ? 'کیمرہ آن کریں'
                            : 'Enable Camera'
                          : isUr
                          ? 'ابھی لائیو جائیں'
                          : 'Go LIVE'}
                      </span>
                    </button>

                    {onSwitchToRecord && (
                      <div className="flex items-center justify-center gap-5 text-xs font-bold text-white/75 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            stopMediaAndPeers();
                            onSwitchToRecord('short');
                          }}
                          className="hover:text-white"
                        >
                          {isUr ? 'شارٹ' : 'SHORT'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            stopMediaAndPeers();
                            onSwitchToRecord('long');
                          }}
                          className="hover:text-white"
                        >
                          {isUr ? 'ویڈیو' : 'VIDEO'}
                        </button>
                        <span className="text-white border-b-2 border-red-500 pb-0.5">
                          {isUr ? 'لائیو' : 'LIVE'}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {messages.length > 0 && (
                      <div className="space-y-1 max-w-[78%] lg:hidden pointer-events-none">
                        {messages.slice(-3).map((m) => (
                          <div
                            key={m.id}
                            className="inline-block max-w-full rounded-xl bg-black/50 backdrop-blur-sm px-2.5 py-1 text-[11px] text-white"
                          >
                            <span className="font-bold text-amber-300 me-1">{m.userName}</span>
                            <span className="break-words">{m.body}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-end justify-between gap-2">
                      <div className="min-w-0 bg-black/50 backdrop-blur-sm rounded-xl px-3 py-1.5 text-white">
                        <div className="text-xs font-bold truncate">{displaySession?.creatorName}</div>
                        <div className="text-[11px] text-white/80 truncate">{displaySession?.title}</div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!startHosting && (
                          <button
                            type="button"
                            onClick={() => setShowGiftDrawer((p) => !p)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 text-white text-xs font-bold shadow-lg"
                          >
                            <Gift className="w-4 h-4" />
                            <span>{isUr ? 'گفٹ' : 'Gift'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleLike}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold tabular-nums shadow-lg active:scale-95 transition-transform"
                        >
                          <Heart className="w-4 h-4 fill-current" />
                          <span>{likesCount}</span>
                        </button>
                        {startHosting && (
                          <button
                            type="button"
                            onClick={handleEndLive}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white text-slate-950 text-xs font-bold shadow-lg"
                          >
                            <Square className="w-3.5 h-3.5 fill-current" />
                            <span>{isUr ? 'بند' : 'End'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {showGiftDrawer && !startHosting && (
                <div className="absolute inset-x-0 bottom-0 z-30 rounded-t-2xl bg-slate-950/95 border-t border-white/15 p-3 space-y-2.5 text-white backdrop-blur-md">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold flex items-center gap-1.5">
                      <Gift className="w-4 h-4 text-amber-400" />
                      {isUr ? 'لائیو گفٹ بھیجیں' : 'Send a Live Gift'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-amber-400 font-bold tabular-nums">
                        {user ? `${user.credits} Cr` : isUr ? 'لاگ ان کریں' : 'Sign in'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowGiftDrawer(false)}
                        className="p-1 rounded-full hover:bg-white/10"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {giftCatalog.map((g) => (
                      <button
                        key={g.key}
                        type="button"
                        disabled={giftSendingKey === g.key}
                        onClick={() => handleSendGift(g)}
                        className="flex flex-col items-center gap-0.5 p-2 rounded-xl bg-white/10 hover:bg-amber-500/25 border border-white/10 hover:border-amber-400/70 transition-colors disabled:opacity-50"
                      >
                        <span className="text-2xl leading-none">{g.emoji}</span>
                        <span className="text-[10px] font-semibold truncate max-w-full">
                          {isUr ? g.labelUr : g.label}
                        </span>
                        <span className="text-[10px] font-bold text-amber-400 tabular-nums">
                          {g.credits} Cr
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {(isLive || !startHosting) && (
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col h-[460px]">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-between">
                <span>{isUr ? 'لائیو چیٹ اور گفٹس' : 'Live Chat & Gifts'}</span>
                <div className="flex items-center gap-3 text-slate-500 font-normal tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {viewersCount}
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                    <Coins className="w-3.5 h-3.5" /> {giftsCredits} Cr
                  </span>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {messages.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-8">
                    {isUr
                      ? 'ابھی کوئی پیغام نہیں۔ سلام کہیں یا گفٹ بھیجیں!'
                      : 'No live messages yet. Say hello or send a gift!'}
                  </div>
                ) : (
                  messages.map((m) => {
                    const isGiftMsg = m.body.includes('Sent ') && m.body.includes('Cr)');
                    return (
                      <div
                        key={m.id}
                        className={`text-xs leading-relaxed rounded-lg px-2.5 py-1.5 ${
                          isGiftMsg
                            ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 font-semibold'
                            : ''
                        }`}
                      >
                        <span className="font-bold text-slate-900 dark:text-white me-1.5">{m.userName}</span>
                        <span className="text-slate-700 dark:text-slate-300 break-words">{m.body}</span>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>
              <form
                onSubmit={handleSendChat}
                className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={400}
                  placeholder={
                    user
                      ? isUr
                        ? 'لائیو پیغام لکھیں...'
                        : 'Chat live...'
                      : isUr
                      ? 'چیٹ کے لیے لاگ ان کریں'
                      : 'Sign in to chat'
                  }
                  className="flex-1 min-w-0 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                />
                {!startHosting && (
                  <button
                    type="button"
                    onClick={() => setShowGiftDrawer((p) => !p)}
                    className="p-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white shrink-0"
                    aria-label="Open gifts"
                  >
                    <Gift className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="p-2 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white shrink-0"
                  aria-label="Send live message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {streamEnded && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
          <Radio className="w-10 h-10 text-red-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {isUr ? 'لائیو اسٹریمنگ ختم ہو گئی' : 'Live Stream Ended'}
          </h3>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Heart className="w-4 h-4 text-rose-500" /> {likesCount} {isUr ? 'لائکس' : 'likes'}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
              <Coins className="w-4 h-4" /> {giftsCredits} Cr {isUr ? 'گفٹس' : 'gifts'}
            </span>
          </div>

          {startHosting && replayBlob && !replaySaved && (
            <div className="space-y-3 pt-2">
              <p className="text-xs text-slate-500">
                {isUr
                  ? `آپ کی لائیو ریکارڈنگ تیار ہے (${(replayBlob.size / (1024 * 1024)).toFixed(1)} MB)۔`
                  : `Your replay recording is ready (${(replayBlob.size / (1024 * 1024)).toFixed(1)} MB).`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadReplay}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-4 h-4" />
                  <span>{isUr ? 'ری پلے ڈاؤن لوڈ کریں' : 'Download Replay'}</span>
                </button>
                <button
                  type="button"
                  disabled={savingReplay}
                  onClick={() => void handlePublishReplay()}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {savingReplay
                      ? isUr
                        ? 'اپ لوڈ ہو رہا ہے...'
                        : 'Publishing...'
                      : isUr
                      ? 'چینل پر شائع کریں'
                      : 'Publish Replay'}
                  </span>
                </button>
              </div>
            </div>
          )}
          {replaySaved && (
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {isUr ? 'ری پلے آپ کے چینل پر شائع ہو گیا!' : 'Replay published to your channel!'}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
