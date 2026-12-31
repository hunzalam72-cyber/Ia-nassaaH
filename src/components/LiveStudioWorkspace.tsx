import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  Image as ImageIcon,
  Layers,
  Mic,
  MicOff,
  Monitor,
  Radio,
  ShieldCheck,
  Square,
  Trash2,
  Tv,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { getAuthToken } from '../lib/api';
import type { Language, UserProfile } from '../types/hassan';

interface LiveStudioWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

type SourceMode = 'backdrop' | 'screen' | 'camera' | 'video';
type AspectMode = '16:9' | '9:16';
type PipCorner = 'br' | 'bl' | 'tr' | 'tl';
type ImageMode = 'corner' | 'full';

interface PlatformTarget {
  id: string;
  name: string;
  enabled: boolean;
  rtmpUrl: string;
  streamKey: string;
  showKey: boolean;
  placeholderUrl: string;
  hintEn: string;
  hintUr: string;
}

const INITIAL_PLATFORMS: PlatformTarget[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    enabled: true,
    rtmpUrl: 'rtmp://a.rtmp.youtube.com/live2',
    streamKey: '',
    showKey: false,
    placeholderUrl: 'rtmp://a.rtmp.youtube.com/live2',
    hintEn: 'YouTube Studio → Go Live → Stream Key',
    hintUr: 'یوٹیوب اسٹوڈیو ← گو لائیو ← اسٹریم کی',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    enabled: false,
    rtmpUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    streamKey: '',
    showKey: false,
    placeholderUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    hintEn: 'Facebook Live Producer → Use Stream Key',
    hintUr: 'فیس بک لائیو پروڈیوسر ← اسٹریم کی',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    enabled: false,
    rtmpUrl: '',
    streamKey: '',
    showKey: false,
    placeholderUrl: 'rtmp://push-rtmp-l1-us01.tiktok.com/live/',
    hintEn: 'TikTok LIVE Center / Studio RTMP Server URL',
    hintUr: 'ٹک ٹاک لائیو اسٹوڈیو کا آفیشل RTMP لنک اور کی',
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    enabled: false,
    rtmpUrl: '',
    streamKey: '',
    showKey: false,
    placeholderUrl: 'rtmp://va.pscp.tv:80/x',
    hintEn: 'X Media Studio Producer → Source RTMP (.pscp.tv)',
    hintUr: 'X میڈیا اسٹوڈیو پروڈیوسر کا RTMP لنک (.pscp.tv)',
  },
  {
    id: 'twitch',
    name: 'Twitch',
    enabled: false,
    rtmpUrl: 'rtmp://live.twitch.tv/app',
    streamKey: '',
    showKey: false,
    placeholderUrl: 'rtmp://live.twitch.tv/app',
    hintEn: 'Twitch Creator Dashboard → Stream Key',
    hintUr: 'ٹویچ ڈیش بورڈ ← اسٹریم کی',
  },
  {
    id: 'kick',
    name: 'Kick',
    enabled: false,
    rtmpUrl: '',
    streamKey: '',
    showKey: false,
    placeholderUrl: 'rtmps://fa723fc1b171.global-contribute.live-video.net/app/',
    hintEn: 'Kick Dashboard → Settings → Stream URL & Key',
    hintUr: 'کِک ڈیش بورڈ ← سیٹنگز ← اسٹریم لنک اور کی',
  },
];

function formatElapsed(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function pickSupportedRecorderMime(): string {
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function LiveStudioWorkspace({ language, user, onRequireAuth }: LiveStudioWorkspaceProps) {
  const isUr = language === 'ur';

  const [aspect, setAspect] = useState<AspectMode>('16:9');
  const [sourceMode, setSourceMode] = useState<SourceMode>('backdrop');
  const [pipEnabled, setPipEnabled] = useState(false);
  const [pipCorner, setPipCorner] = useState<PipCorner>('br');
  const [micEnabled, setMicEnabled] = useState(false);
  const [streamTitle, setStreamTitle] = useState(isUr ? 'HASSAN AI لائیو اسٹریم' : 'HASSAN AI Live Broadcast');
  const [tickerText, setTickerText] = useState(
    isUr
      ? 'خوش آمدید! لائیو چیٹ میں اپنا سوال لکھیں — گیم، ویڈیو، کیمرہ اور امیج لائیو اسٹوڈیو'
      : 'Welcome to HASSAN AI Live! Share games, camera, videos & graphics across your platforms.'
  );
  const [showTicker, setShowTicker] = useState(true);
  const [showClock, setShowClock] = useState(true);
  const [imageMode, setImageMode] = useState<ImageMode>('corner');
  const [hasImageOverlay, setHasImageOverlay] = useState(false);
  const [uploadedVideoName, setUploadedVideoName] = useState<string>('');
  const [audioLevel, setAudioLevel] = useState(0);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const [platforms, setPlatforms] = useState<PlatformTarget[]>(INITIAL_PLATFORMS);
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [activePlatforms, setActivePlatforms] = useState<string[]>([]);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileVideoRef = useRef<HTMLVideoElement | null>(null);
  const overlayImgRef = useRef<HTMLImageElement | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const fileVideoUrlRef = useRef<string | null>(null);
  const overlayUrlRef = useRef<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const screenAudioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const fileAudioSourceRef = useRef<MediaElementAudioSourceNode | null>(null);

  const localRecorderRef = useRef<MediaRecorder | null>(null);
  const localChunksRef = useRef<Blob[]>([]);
  const liveRecorderRef = useRef<MediaRecorder | null>(null);
  const liveWsRef = useRef<WebSocket | null>(null);
  const tickerOffsetRef = useRef(0);

  // Refs synced for the requestAnimationFrame loop
  const drawStateRef = useRef({
    sourceMode,
    pipEnabled,
    pipCorner,
    streamTitle,
    tickerText,
    showTicker,
    showClock,
    imageMode,
    isLive: liveStatus === 'live',
    isRecording,
    aspect,
  });

  useEffect(() => {
    drawStateRef.current = {
      sourceMode,
      pipEnabled,
      pipCorner,
      streamTitle,
      tickerText,
      showTicker,
      showClock,
      imageMode,
      isLive: liveStatus === 'live',
      isRecording,
      aspect,
    };
  }, [sourceMode, pipEnabled, pipCorner, streamTitle, tickerText, showTicker, showClock, imageMode, liveStatus, isRecording, aspect]);

  const ensureAudioGraph = () => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const dest = ctx.createMediaStreamDestination();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.connect(dest);
      audioCtxRef.current = ctx;
      audioDestRef.current = dest;
      analyserRef.current = analyser;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return {
      ctx: audioCtxRef.current,
      dest: audioDestRef.current!,
      analyser: analyserRef.current!,
    };
  };

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      stopBroadcast();
      stopLocalRecording();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (fileVideoUrlRef.current) URL.revokeObjectURL(fileVideoUrlRef.current);
      if (overlayUrlRef.current) URL.revokeObjectURL(overlayUrlRef.current);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Timers for recording and live duration
  useEffect(() => {
    if (!isRecording) {
      setRecordSeconds(0);
      return;
    }
    const id = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    if (liveStatus !== 'live') {
      setLiveSeconds(0);
      return;
    }
    const id = window.setInterval(() => setLiveSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [liveStatus]);

  // Live audio level meter loop
  useEffect(() => {
    let raf = 0;
    const data = new Uint8Array(64);
    const tick = () => {
      const analyser = analyserRef.current;
      if (analyser) {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = Math.min(100, Math.round((sum / data.length / 180) * 100));
        setAudioLevel(avg);
      } else {
        setAudioLevel(0);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Canvas Broadcast Composer loop
  useEffect(() => {
    let raf = 0;
    const drawCover = (ctx: CanvasRenderingContext2D, media: HTMLVideoElement | HTMLImageElement, cw: number, ch: number) => {
      const mw = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
      const mh = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
      if (!mw || !mh) return;
      const scale = Math.max(cw / mw, ch / mh);
      const dw = mw * scale;
      const dh = mh * scale;
      ctx.drawImage(media, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    };

    const drawContain = (ctx: CanvasRenderingContext2D, media: HTMLVideoElement | HTMLImageElement, cw: number, ch: number) => {
      const mw = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
      const mh = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
      if (!mw || !mh) return;
      const scale = Math.min(cw / mw, ch / mh);
      const dw = mw * scale;
      const dh = mh * scale;
      ctx.drawImage(media, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    };

    const renderFrame = (ts: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        raf = window.requestAnimationFrame(renderFrame);
        return;
      }
      const st = drawStateRef.current;
      const targetW = st.aspect === '16:9' ? 1280 : 720;
      const targetH = st.aspect === '16:9' ? 720 : 1280;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        raf = window.requestAnimationFrame(renderFrame);
        return;
      }

      // 1. Studio backdrop
      const bg = ctx.createLinearGradient(0, 0, targetW, targetH);
      bg.addColorStop(0, '#070B1E');
      bg.addColorStop(0.5, '#111A3B');
      bg.addColorStop(1, '#091129');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, targetW, targetH);

      // Subtle animated glow rings on studio backdrop
      const pulse = Math.sin(ts / 900) * 18;
      const glow = ctx.createRadialGradient(
        targetW * 0.5,
        targetH * 0.44,
        20,
        targetW * 0.5,
        targetH * 0.44,
        Math.min(targetW, targetH) * 0.42 + pulse
      );
      glow.addColorStop(0, 'rgba(99, 102, 241, 0.25)');
      glow.addColorStop(0.55, 'rgba(14, 165, 233, 0.08)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, targetW, targetH);

      // 2. Primary source
      const screenV = screenVideoRef.current;
      const camV = cameraVideoRef.current;
      const fileV = fileVideoRef.current;
      let drewMedia = false;

      if (st.sourceMode === 'screen' && screenV && screenV.readyState >= 2) {
        ctx.fillStyle = '#050814';
        ctx.fillRect(0, 0, targetW, targetH);
        drawContain(ctx, screenV, targetW, targetH);
        drewMedia = true;
      } else if (st.sourceMode === 'camera' && camV && camV.readyState >= 2) {
        drawCover(ctx, camV, targetW, targetH);
        drewMedia = true;
      } else if (st.sourceMode === 'video' && fileV && fileV.readyState >= 2) {
        ctx.fillStyle = '#050814';
        ctx.fillRect(0, 0, targetW, targetH);
        drawContain(ctx, fileV, targetW, targetH);
        drewMedia = true;
      }

      if (!drewMedia) {
        // Studio title card
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = `700 ${st.aspect === '16:9' ? 46 : 38}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(st.streamTitle || 'HASSAN AI Live Studio', targetW / 2, targetH * 0.44);
        ctx.fillStyle = 'rgba(199, 210, 254, 0.8)';
        ctx.font = `500 ${st.aspect === '16:9' ? 22 : 20}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(
          isUr ? 'اسکرین / گیم، کیمرہ، ویڈیو یا تصویر منتخب کریں' : 'Pick Screen/Game, Camera, Video File, or Image Overlay',
          targetW / 2,
          targetH * 0.51
        );
      }

      // 3. Image / Logo / Poster Overlay
      const ovImg = overlayImgRef.current;
      if (ovImg && ovImg.complete && ovImg.naturalWidth > 0) {
        if (st.imageMode === 'full') {
          drawContain(ctx, ovImg, targetW, targetH);
        } else {
          const maxLogoW = Math.round(targetW * 0.16);
          const maxLogoH = Math.round(targetH * 0.16);
          const ratio = Math.min(maxLogoW / ovImg.naturalWidth, maxLogoH / ovImg.naturalHeight);
          const lw = Math.max(40, ovImg.naturalWidth * ratio);
          const lh = Math.max(40, ovImg.naturalHeight * ratio);
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 12;
          ctx.drawImage(ovImg, targetW - lw - 24, 24, lw, lh);
          ctx.restore();
        }
      }

      // 4. Optional PiP Facecam (when primary isn't already camera)
      if (st.pipEnabled && st.sourceMode !== 'camera' && camV && camV.readyState >= 2) {
        const pipW = Math.round(targetW * (st.aspect === '16:9' ? 0.22 : 0.34));
        const pipH = Math.round((pipW * 9) / 16);
        const pad = 24;
        const bottomSafe = st.showTicker ? 68 : 24;
        const x = st.pipCorner === 'br' || st.pipCorner === 'tr' ? targetW - pipW - pad : pad;
        const y = st.pipCorner === 'br' || st.pipCorner === 'bl' ? targetH - pipH - bottomSafe : 78;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, pipW, pipH, 16);
        ctx.clip();
        const scale = Math.max(pipW / camV.videoWidth, pipH / camV.videoHeight);
        const dw = camV.videoWidth * scale;
        const dh = camV.videoHeight * scale;
        ctx.drawImage(camV, x + (pipW - dw) / 2, y + (pipH - dh) / 2, dw, dh);
        ctx.restore();

        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x, y, pipW, pipH, 16);
        ctx.stroke();
      }

      // 5. Top-left LIVE / STUDIO Badge
      const badgeX = 24;
      const badgeY = 24;
      const isActive = st.isLive || st.isRecording;
      ctx.fillStyle = st.isLive ? '#DC2626' : st.isRecording ? '#EA580C' : 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, isActive ? 112 : 126, 38, 10);
      ctx.fill();
      ctx.fillStyle = isActive ? '#FFFFFF' : '#94A3B8';
      ctx.beginPath();
      ctx.arc(badgeX + 20, badgeY + 19, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.font = '700 15px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.isLive ? 'LIVE' : st.isRecording ? 'REC' : 'PREVIEW', badgeX + 35, badgeY + 24);

      // 6. Optional Clock Pill
      if (st.showClock) {
        const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const clockW = 114;
        const cx = st.imageMode === 'corner' && ovImg?.naturalWidth ? badgeX + (isActive ? 124 : 138) : targetW - clockW - 24;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(cx, badgeY, clockW, 38, 10);
        ctx.fill();
        ctx.fillStyle = '#E2E8F0';
        ctx.textAlign = 'center';
        ctx.font = '600 14px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(nowStr, cx + clockW / 2, badgeY + 24);
      }

      // 7. Scrolling Bottom Ticker
      if (st.showTicker && st.tickerText.trim()) {
        const barH = 48;
        ctx.fillStyle = 'rgba(10, 14, 34, 0.88)';
        ctx.fillRect(0, targetH - barH, targetW, barH);
        ctx.fillStyle = '#4F46E5';
        ctx.fillRect(0, targetH - barH, targetW, 3);

        ctx.save();
        ctx.font = '600 20px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'left';
        const txt = `   ${st.tickerText.trim()}   •   `;
        const tw = Math.max(240, ctx.measureText(txt).width);
        tickerOffsetRef.current = (tickerOffsetRef.current + 1.8) % tw;
        let x = -tickerOffsetRef.current;
        while (x < targetW) {
          ctx.fillText(txt, x, targetH - 17);
          x += tw;
        }
        ctx.restore();
      }

      raf = window.requestAnimationFrame(renderFrame);
    };

    raf = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(raf);
  }, [isUr]);

  // Attach microphone stream
  const toggleMic = async () => {
    setStatusError(null);
    if (micEnabled) {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      micSourceRef.current?.disconnect();
      micSourceRef.current = null;
      setMicEnabled(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const { ctx, analyser } = ensureAudioGraph();
      const src = ctx.createMediaStreamSource(stream);
      src.connect(analyser);
      micSourceRef.current = src;
      setMicEnabled(true);
    } catch {
      setStatusError(
        isUr ? 'مائیکروفون تک رسائی نہیں ملی۔ براہِ کرم براؤزر میں اجازت دیں۔' : 'Microphone access was denied. Please allow mic permission in your browser.'
      );
    }
  };

  // Start Screen / Game Share
  const startScreenShare = async () => {
    setStatusError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: true,
      });
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = stream;
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play().catch(() => {});
      }
      if (stream.getAudioTracks().length > 0) {
        try {
          const { ctx, analyser } = ensureAudioGraph();
          screenAudioSourceRef.current?.disconnect();
          const sSrc = ctx.createMediaStreamSource(stream);
          sSrc.connect(analyser);
          screenAudioSourceRef.current = sSrc;
        } catch {
          // Audio mix optional
        }
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setSourceMode((cur) => (cur === 'screen' ? 'backdrop' : cur));
      });
      setSourceMode('screen');
      setStatusNotice(isUr ? 'اسکرین / گیم شیئر شروع ہو گیا!' : 'Screen / Game share is live on your canvas.');
    } catch {
      setStatusError(isUr ? 'اسکرین شیئر شروع نہیں ہو سکی یا آپ نے منسوخ کر دی۔' : 'Screen share was cancelled or blocked by your browser.');
    }
  };

  // Ensure Camera Stream (used for main camera or PiP facecam)
  const ensureCameraStream = async (): Promise<boolean> => {
    if (cameraStreamRef.current && cameraStreamRef.current.active) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play().catch(() => {});
      }
      return true;
    } catch {
      setStatusError(isUr ? 'کیمرہ تک رسائی نہیں ملی۔ براہِ کرم اجازت دیں۔' : 'Camera access was denied. Please allow camera permission.');
      return false;
    }
  };

  const activateCamera = async () => {
    setStatusError(null);
    const ok = await ensureCameraStream();
    if (ok) {
      setSourceMode('camera');
      setStatusNotice(isUr ? 'کیمرہ آن ہو گیا!' : 'Camera feed is now active.');
    }
  };

  const togglePip = async () => {
    setStatusError(null);
    if (pipEnabled) {
      setPipEnabled(false);
      return;
    }
    const ok = await ensureCameraStream();
    if (ok) setPipEnabled(true);
  };

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError(null);
    if (fileVideoUrlRef.current) URL.revokeObjectURL(fileVideoUrlRef.current);
    const url = URL.createObjectURL(file);
    fileVideoUrlRef.current = url;
    setUploadedVideoName(file.name);
    if (fileVideoRef.current) {
      fileVideoRef.current.src = url;
      fileVideoRef.current.loop = true;
      await fileVideoRef.current.play().catch(() => {});
      if (!fileAudioSourceRef.current) {
        try {
          const { ctx, analyser } = ensureAudioGraph();
          const elSrc = ctx.createMediaElementSource(fileVideoRef.current);
          elSrc.connect(analyser);
          elSrc.connect(ctx.destination);
          fileAudioSourceRef.current = elSrc;
        } catch {
          // Element source already attached or blocked
        }
      }
    }
    setSourceMode('video');
    setStatusNotice(isUr ? 'ویڈیو لوپ پر چل رہی ہے۔' : 'Uploaded video is now looping on the live canvas.');
  };

  const handleOverlayImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (overlayUrlRef.current) URL.revokeObjectURL(overlayUrlRef.current);
    const url = URL.createObjectURL(file);
    overlayUrlRef.current = url;
    const img = new Image();
    img.onload = () => {
      overlayImgRef.current = img;
      setHasImageOverlay(true);
    };
    img.src = url;
  };

  const clearOverlayImage = () => {
    if (overlayUrlRef.current) URL.revokeObjectURL(overlayUrlRef.current);
    overlayUrlRef.current = null;
    overlayImgRef.current = null;
    setHasImageOverlay(false);
  };

  const buildComposedStream = (): MediaStream | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const videoStream = canvas.captureStream(30);
    const combined = new MediaStream(videoStream.getVideoTracks());
    const { dest } = ensureAudioGraph();
    dest.stream.getAudioTracks().forEach((track) => combined.addTrack(track));
    return combined;
  };

  const startLocalRecording = () => {
    setStatusError(null);
    setStatusNotice(null);
    const stream = buildComposedStream();
    if (!stream) return;
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    localChunksRef.current = [];
    const mimeType = pickSupportedRecorderMime();
    const rec = mimeType ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 }) : new MediaRecorder(stream);
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) localChunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(localChunksRef.current, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      setRecordedUrl(url);
      setIsRecording(false);
    };
    localRecorderRef.current = rec;
    rec.start(1000);
    setIsRecording(true);
  };

  const stopLocalRecording = () => {
    if (localRecorderRef.current && localRecorderRef.current.state !== 'inactive') {
      localRecorderRef.current.stop();
    }
    localRecorderRef.current = null;
  };

  const stopBroadcast = () => {
    try {
      if (liveRecorderRef.current && liveRecorderRef.current.state !== 'inactive') {
        liveRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    liveRecorderRef.current = null;
    try {
      if (liveWsRef.current && liveWsRef.current.readyState === WebSocket.OPEN) {
        liveWsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
      liveWsRef.current?.close();
    } catch {
      // ignore
    }
    liveWsRef.current = null;
    setLiveStatus('idle');
    setActivePlatforms([]);
  };

  const startBroadcast = () => {
    setStatusError(null);
    setStatusNotice(null);
    if (!user) {
      onRequireAuth();
      return;
    }
    const token = getAuthToken();
    if (!token) {
      onRequireAuth();
      return;
    }
    const selected = platforms.filter((p) => p.enabled && p.rtmpUrl.trim() && p.streamKey.trim());
    if (selected.length === 0) {
      setStatusError(
        isUr
          ? 'کم از کم ایک پلیٹ فارم منتخب کریں اور اس کا آفیشل RTMP لنک اور اسٹریم کی درج کریں۔ (بغیر کی کے نیچے "لائیو ریکارڈ" استعمال کر سکتے ہیں)'
          : 'Enable at least one platform and enter its official RTMP URL and Stream Key. (Or use Record Live below without a key.)'
      );
      return;
    }
    const stream = buildComposedStream();
    if (!stream) return;

    setLiveStatus('connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-stream?token=${encodeURIComponent(token)}`);
    liveWsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'start',
          targets: selected.map((p) => ({
            name: p.name,
            rtmpUrl: p.rtmpUrl.trim(),
            streamKey: p.streamKey.trim(),
          })),
        })
      );
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          platforms?: string[];
          name?: string;
          message?: string;
          reason?: string;
        };
        if (msg.type === 'live') {
          setLiveStatus('live');
          setActivePlatforms(msg.platforms || selected.map((s) => s.name));
          setStatusNotice(
            isUr
              ? `آپ کی لائیو اسٹریم شروع ہو چکی ہے: ${(msg.platforms || []).join(', ')}`
              : `Live stream relay started for: ${(msg.platforms || []).join(', ')}`
          );
          const mimeType = pickSupportedRecorderMime();
          const rec = mimeType
            ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000, audioBitsPerSecond: 128_000 })
            : new MediaRecorder(stream);
          rec.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
              ev.data.arrayBuffer().then((buf) => {
                if (ws.readyState === WebSocket.OPEN) ws.send(buf);
              });
            }
          };
          liveRecorderRef.current = rec;
          rec.start(500);
        } else if (msg.type === 'platformError') {
          setStatusError(
            isUr
              ? `${msg.name || 'پلیٹ فارم'} کا RTMP کنکشن بند ہو گیا۔ براہِ کرم اسٹریم کی اور RTMP لنک چیک کریں۔`
              : `${msg.name || 'Platform'} closed the RTMP connection. Verify your RTMP URL and Stream Key.`
          );
        } else if (msg.type === 'error') {
          setStatusError(msg.message || (isUr ? 'لائیو شروع نہیں ہو سکا۔' : 'Could not start live stream.'));
          stopBroadcast();
        } else if (msg.type === 'stopped') {
          if (msg.reason) setStatusNotice(msg.reason);
          stopBroadcast();
        }
      } catch {
        // ignore
      }
    };

    ws.onerror = () => {
      setStatusError(isUr ? 'لائیو سرور سے رابطہ منقطع ہو گیا۔' : 'Could not connect to the live relay server.');
      stopBroadcast();
    };

    ws.onclose = () => {
      if (liveRecorderRef.current && liveRecorderRef.current.state !== 'inactive') {
        try {
          liveRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      liveRecorderRef.current = null;
      setLiveStatus('idle');
      setActivePlatforms([]);
    };
  };

  const updatePlatform = (id: string, patch: Partial<PlatformTarget>) => {
    setPlatforms((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  return (
    <div className="space-y-6">
      {/* Hidden media elements feeding the composer canvas */}
      <video ref={screenVideoRef} muted playsInline className="hidden" />
      <video ref={cameraVideoRef} muted playsInline className="hidden" />
      <video ref={fileVideoRef} playsInline loop className="hidden" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-600/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Radio className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {isUr ? 'لائیو براڈکاسٹ اسٹوڈیو' : 'Live Broadcast Studio'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isUr
              ? 'یوٹیوب، فیس بک، ٹک ٹاک، X، ٹویچ اور کِک پر لائیو جائیں — گیم اسکرین شیئر، کیمرہ، ویڈیو، امیج اور لوکل ریکارڈنگ ایک ساتھ۔'
              : 'Go live to YouTube, Facebook, TikTok, X, Twitch & Kick with game/screen share, camera, videos, graphics & local recording.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAspect('16:9')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              aspect === '16:9'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            16:9 {isUr ? 'لینڈاسکیپ' : 'YT / FB'}
          </button>
          <button
            type="button"
            onClick={() => setAspect('9:16')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              aspect === '9:16'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            9:16 {isUr ? 'موبائل' : 'TikTok'}
          </button>
        </div>
      </div>

      {/* Feedback messages */}
      {statusError && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </div>
      )}
      {statusNotice && !statusError && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left: Live Composer Canvas + Primary Controls */}
        <div className="xl:col-span-2 space-y-4">
          <div className="bg-[#050814] border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
            <div className={`w-full flex items-center justify-center bg-[#050814] p-2 ${aspect === '9:16' ? 'min-h-[420px]' : ''}`}>
              <canvas
                ref={canvasRef}
                className={`${aspect === '16:9' ? 'w-full aspect-video' : 'h-[480px] aspect-[9/16]'} rounded-xl bg-[#070B1E] object-contain`}
              />
            </div>

            {/* Bottom transport bar */}
            <div className="px-4 py-3 bg-[#090E23] border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                    micEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span>{micEnabled ? (isUr ? 'مائیک آن' : 'Mic On') : (isUr ? 'مائیک آف' : 'Mic Off')}</span>
                </button>
                <div className="w-24 h-2.5 rounded-full bg-slate-800 overflow-hidden" title="Audio Level">
                  <div
                    className={`h-full transition-all duration-75 ${audioLevel > 75 ? 'bg-rose-500' : audioLevel > 40 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                    style={{ width: `${audioLevel}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startLocalRecording}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{isUr ? 'لائیو ریکارڈ (WebM)' : 'Record Live'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLocalRecording}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{isUr ? 'روکیں' : 'Stop Rec'} · {formatElapsed(recordSeconds)}</span>
                  </button>
                )}

                {liveStatus === 'idle' ? (
                  <button
                    type="button"
                    onClick={startBroadcast}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>{isUr ? 'لائیو جائیں' : 'Go Live'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopBroadcast}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {liveStatus === 'connecting'
                        ? (isUr ? 'کنیکٹ ہو رہا ہے...' : 'Connecting...')
                        : `${isUr ? 'لائیو بند کریں' : 'End Live'} · ${formatElapsed(liveSeconds)}`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {activePlatforms.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-600/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span>
                {isUr
                  ? `فعال لائیو پلیٹ فارمز: ${activePlatforms.join('، ')}`
                  : `Broadcasting live to: ${activePlatforms.join(', ')}`}
              </span>
            </div>
          )}

          {recordedUrl && (
            <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-white">
                {isUr ? 'آپ کی لائیو ریکارڈنگ تیار ہے!' : 'Your recorded broadcast is ready to download!'}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={recordedUrl}
                  download={`hassan-live-${Date.now()}.webm`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isUr ? 'ویڈیو ڈاؤن لوڈ کریں' : 'Download WebM'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(recordedUrl);
                    setRecordedUrl(null);
                  }}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 cursor-pointer"
                  aria-label="Discard recording"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Scene Sources */}
          <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-500" />
              <span>{isUr ? 'لائیو اسکرین کے ذرائع (گیم، کیمرہ، ویڈیو، تصویر)' : 'Live Sources (Game/Screen, Camera, Video & Graphics)'}</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={startScreenShare}
                className={`p-3 rounded-xl border text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer ${
                  sourceMode === 'screen'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Gamepad2 className="w-5 h-5" />
                <span>{isUr ? 'گیم / اسکرین' : 'Game / Screen'}</span>
              </button>
              <button
                type="button"
                onClick={activateCamera}
                className={`p-3 rounded-xl border text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer ${
                  sourceMode === 'camera'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Camera className="w-5 h-5" />
                <span>{isUr ? 'کیمرہ' : 'Camera'}</span>
              </button>
              <label className={`p-3 rounded-xl border text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer ${
                sourceMode === 'video'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}>
                <Tv className="w-5 h-5" />
                <span>{uploadedVideoName ? (isUr ? 'ویڈیو تبدیل' : 'Change Video') : (isUr ? 'ویڈیو چلائیں' : 'Play Video')}</span>
                <input type="file" accept="video/*" onChange={handleVideoFile} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setSourceMode('backdrop')}
                className={`p-3 rounded-xl border text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer ${
                  sourceMode === 'backdrop'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Monitor className="w-5 h-5" />
                <span>{isUr ? 'اسٹوڈیو بیک ڈراپ' : 'Backdrop'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              {/* PiP Facecam */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {isUr ? 'کونے میں فیس کیم (PiP)' : 'Facecam Picture-in-Picture'}
                  </span>
                  <button
                    type="button"
                    onClick={togglePip}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                      pipEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {pipEnabled ? (isUr ? 'آن' : 'On') : (isUr ? 'آف' : 'Off')}
                  </button>
                </div>
                {pipEnabled && (
                  <div className="flex items-center gap-1.5">
                    {(['tl', 'tr', 'bl', 'br'] as PipCorner[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setPipCorner(c)}
                        className={`px-2.5 py-1 rounded-md text-[11px] uppercase border cursor-pointer ${
                          pipCorner === c
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Image / Logo / Poster Overlay */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{isUr ? 'تصویر / لوگو اوورلے' : 'Image / Logo Overlay'}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>{isUr ? 'لگائیں' : 'Upload'}</span>
                      <input type="file" accept="image/*" onChange={handleOverlayImage} className="hidden" />
                    </label>
                    {hasImageOverlay && (
                      <button
                        type="button"
                        onClick={clearOverlayImage}
                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-rose-500 cursor-pointer"
                      >
                        {isUr ? 'ہٹائیں' : 'Clear'}
                      </button>
                    )}
                  </div>
                </div>
                {hasImageOverlay && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setImageMode('corner')}
                      className={`px-2.5 py-1 rounded-md text-[11px] border cursor-pointer ${
                        imageMode === 'corner' ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {isUr ? 'کونے کا لوگو' : 'Corner Logo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageMode('full')}
                      className={`px-2.5 py-1 rounded-md text-[11px] border cursor-pointer ${
                        imageMode === 'full' ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {isUr ? 'فل اسکرین پوسٹر' : 'Full Poster'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Stream Title & Ticker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {isUr ? 'اسٹریم کا عنوان' : 'Stream Title'}
                </label>
                <input
                  type="text"
                  value={streamTitle}
                  onChange={(e) => setStreamTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {isUr ? 'نیچے چلنے والی پٹی (Ticker)' : 'Scrolling Ticker'}
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={showTicker} onChange={(e) => setShowTicker(e.target.checked)} />
                      <span>{isUr ? 'ٹکر' : 'Ticker'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={showClock} onChange={(e) => setShowClock(e.target.checked)} />
                      <span>{isUr ? 'گھڑی' : 'Clock'}</span>
                    </label>
                  </div>
                </div>
                <input
                  type="text"
                  value={tickerText}
                  onChange={(e) => setTickerText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Multi-Platform RTMP Destinations */}
        <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 h-fit">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isUr ? 'لائیو پلیٹ فارم سیٹ اپ (RTMP)' : 'Destinations (Official RTMP)'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {isUr
                ? 'اپنی آفیشل RTMP لنک اور اسٹریم کی درج کریں۔ یہ صرف اسی سیشن میں استعمال ہوتی ہے، محفوظ نہیں کی جاتی۔'
                : 'Paste official RTMP URL & Stream Key from each platform you want to stream to.'}
            </p>
          </div>

          <div className="space-y-3">
            {platforms.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl border p-3 space-y-2 transition-colors ${
                  p.enabled
                    ? 'border-indigo-500/60 bg-indigo-500/5'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#090E23]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={p.enabled}
                      disabled={liveStatus !== 'idle'}
                      onChange={(e) => updatePlatform(p.id, { enabled: e.target.checked })}
                    />
                    <span>{p.name}</span>
                  </label>
                  <span className="text-[10px] text-slate-400 truncate max-w-[160px]">{isUr ? p.hintUr : p.hintEn}</span>
                </div>

                {p.enabled && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={p.rtmpUrl}
                      disabled={liveStatus !== 'idle'}
                      onChange={(e) => updatePlatform(p.id, { rtmpUrl: e.target.value })}
                      placeholder={p.placeholderUrl}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#060918] text-[11px] font-mono"
                    />
                    <div className="relative">
                      <input
                        type={p.showKey ? 'text' : 'password'}
                        value={p.streamKey}
                        disabled={liveStatus !== 'idle'}
                        onChange={(e) => updatePlatform(p.id, { streamKey: e.target.value })}
                        placeholder={isUr ? 'اسٹریم کی (Stream Key)' : 'Stream Key'}
                        className="w-full ps-2.5 pe-8 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#060918] text-[11px] font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => updatePlatform(p.id, { showKey: !p.showKey })}
                        className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        aria-label="Toggle stream key visibility"
                      >
                        {p.showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#090E23] border border-slate-200 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              {isUr
                ? 'حفاظت: اسٹریم کی نہ ڈیٹا بیس میں محفوظ ہوتی ہے نہ لاگ ہوتی ہے۔ صرف آفیشل یوٹیوب، فیس بک، ٹک ٹاک، X، ٹویچ اور کِک سرورز کی اجازت ہے۔'
                : 'Your Stream Keys are never saved or logged. The server relay only accepts official YouTube, Facebook, TikTok, X, Twitch, and Kick RTMP servers.'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
