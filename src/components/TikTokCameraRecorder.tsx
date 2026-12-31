import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  Image as ImageIcon,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import type { Language } from '../types/hassan';

interface TikTokCameraRecorderProps {
  language: Language;
  format: 'long' | 'short';
  onFormatChange: (format: 'long' | 'short') => void;
  onVideoReady: (blob: Blob, durationSec: number, format: 'long' | 'short') => void;
  onOpenGallery: () => void;
  onSwitchToLive?: (format: 'long' | 'short') => void;
}

type FilterKey = 'normal' | 'glow' | 'warm' | 'cool' | 'vintage' | 'cinema' | 'bw' | 'vivid';

const FILTERS: Array<{ key: FilterKey; label: string; labelUr: string; css: string }> = [
  { key: 'normal', label: 'Normal', labelUr: 'اصل', css: 'none' },
  { key: 'glow', label: 'Glow', labelUr: 'گلو', css: 'brightness(1.12) contrast(1.04) saturate(1.12)' },
  { key: 'warm', label: 'Warm', labelUr: 'گرم', css: 'sepia(0.22) saturate(1.25) brightness(1.05)' },
  { key: 'cool', label: 'Cool', labelUr: 'ٹھنڈا', css: 'hue-rotate(15deg) saturate(1.08) contrast(1.05)' },
  { key: 'vintage', label: 'Vintage', labelUr: 'ونٹیج', css: 'sepia(0.45) contrast(1.12) brightness(0.96)' },
  { key: 'cinema', label: 'Cinema', labelUr: 'سنیما', css: 'contrast(1.22) saturate(0.88) brightness(0.95)' },
  { key: 'bw', label: 'B&W', labelUr: 'بلیک اینڈ وائٹ', css: 'grayscale(1) contrast(1.18)' },
  { key: 'vivid', label: 'Vivid', labelUr: 'شوخ', css: 'saturate(1.48) contrast(1.1)' },
];

const DURATION_OPTIONS = [15, 30, 60, 180] as const;

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const TikTokCameraRecorder: React.FC<TikTokCameraRecorderProps> = ({
  language,
  format,
  onFormatChange,
  onVideoReady,
  onOpenGallery,
  onSwitchToLive,
}) => {
  const isUr = language === 'ur';

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [selectedFilter, setSelectedFilter] = useState<FilterKey>('normal');
  const [showFilters, setShowFilters] = useState(false);
  const [maxDuration, setMaxDuration] = useState<number>(60);
  const [timerSetting, setTimerSetting] = useState<0 | 3 | 10>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [soundName, setSoundName] = useState('');
  const [cameraError, setCameraError] = useState('');

  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [finalDurationSec, setFinalDurationSec] = useState(0);

  const sourceVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rawStreamRef = useRef<MediaStream | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicUrlRef = useRef<string>('');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  // Refs synced for canvas render loop
  const filterRef = useRef<FilterKey>('normal');
  const facingRef = useRef<'user' | 'environment'>('user');
  const formatRef = useRef<'long' | 'short'>(format);
  filterRef.current = selectedFilter;
  facingRef.current = facingMode;
  formatRef.current = format;

  const stopDrawLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopTimers = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
  }, []);

  const cleanupMedia = useCallback(() => {
    stopDrawLoop();
    stopTimers();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (musicAudioRef.current) {
      try {
        musicAudioRef.current.pause();
      } catch {
        // ignore
      }
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (rawStreamRef.current) {
      rawStreamRef.current.getTracks().forEach((t) => t.stop());
      rawStreamRef.current = null;
    }
    if (sourceVideoRef.current) {
      sourceVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setRecordingState('idle');
    setFlashOn(false);
  }, [stopDrawLoop, stopTimers]);

  useEffect(() => {
    return () => {
      cleanupMedia();
      if (musicUrlRef.current) URL.revokeObjectURL(musicUrlRef.current);
    };
  }, [cleanupMedia]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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
          const filterObj = FILTERS.find((f) => f.key === filterRef.current);
          ctx.filter = filterObj ? filterObj.css : 'none';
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

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingRef.current) => {
      setCameraError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          isUr
            ? 'آپ کا براؤزر ان ایپ کیمرہ سپورٹ نہیں کرتا۔ HTTPS یا تازہ Chrome/Safari استعمال کریں۔'
            : 'Camera access is not supported in this browser. Use HTTPS or a modern browser.'
        );
        return;
      }
      const attempts: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: mode } }, audio: true },
        { video: true, audio: true },
        { video: { facingMode: { ideal: mode } }, audio: false },
        { video: true, audio: false },
      ];
      let stream: MediaStream | null = null;
      let lastErr: unknown = null;
      for (const constraints of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
          const name = (err as { name?: string })?.name || '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') break;
        }
      }
      if (!stream) {
        const name = (lastErr as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            isUr
              ? 'کیمرہ کی اجازت بند ہے۔ براؤزر ایڈریس بار سے Camera اور Mic کو Allow کریں اور دوبارہ کوشش کریں۔'
              : 'Camera permission was blocked. Allow Camera & Mic in browser settings, then tap Open Camera.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(isUr ? 'اس ڈیوائس پر کوئی کیمرہ نہیں ملا۔' : 'No camera device was found.');
        } else {
          setCameraError(
            isUr
              ? 'کیمرہ اوپن نہیں ہو سکا۔ دوبارہ کوشش کریں۔'
              : 'Could not open camera. Please try again.'
          );
        }
        return;
      }

      if (rawStreamRef.current) {
        rawStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !micMuted;
      });
      rawStreamRef.current = stream;
      setFacingMode(mode);
      setCameraActive(true);
      setFlashOn(false);
      window.requestAnimationFrame(() => {
        const vid = sourceVideoRef.current;
        if (vid) {
          vid.srcObject = stream;
          void vid.play().catch(() => {});
        }
        startCanvasLoop();
      });
    },
    [isUr, micMuted, startCanvasLoop]
  );

  // Auto-open in-app camera on mount (StrictMode safe!)
  useEffect(() => {
    void startCamera('user');
    return () => {
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ensure visible <video> always receives the live MediaStream right after mounting
  useEffect(() => {
    if (cameraActive && rawStreamRef.current && sourceVideoRef.current) {
      if (sourceVideoRef.current.srcObject !== rawStreamRef.current) {
        sourceVideoRef.current.srcObject = rawStreamRef.current;
      }
      void sourceVideoRef.current.play().catch(() => {});
      startCanvasLoop();
    }
  }, [cameraActive, startCanvasLoop]);

  // Sync mic mute toggle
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
        // fallback to bright screen ring glow visually
      }
    }
  };

  const handlePickSound = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (musicUrlRef.current) URL.revokeObjectURL(musicUrlRef.current);
    const url = URL.createObjectURL(file);
    musicUrlRef.current = url;
    setSoundName(file.name.replace(/\.[^/.]+$/, '').slice(0, 26));
    if (musicAudioRef.current) {
      musicAudioRef.current.src = url;
      musicAudioRef.current.load();
    }
    e.target.value = '';
  };

  const clearSound = () => {
    if (musicUrlRef.current) {
      URL.revokeObjectURL(musicUrlRef.current);
      musicUrlRef.current = '';
    }
    setSoundName('');
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current.removeAttribute('src');
    }
  };

  const stopRecording = useCallback(() => {
    stopTimers();
    if (musicAudioRef.current) {
      try {
        musicAudioRef.current.pause();
      } catch {
        // ignore
      }
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setRecordingState('idle');
  }, [stopTimers]);

  const beginActualRecording = useCallback(() => {
    const canvas = canvasRef.current;
    const rawStream = rawStreamRef.current;
    if (!canvas || !rawStream || typeof MediaRecorder === 'undefined') {
      setCameraError(
        isUr ? 'آپ کا براؤزر ویڈیو ریکارڈنگ سپورٹ نہیں کرتا۔' : 'Video recording is not supported in this browser.'
      );
      return;
    }

    const canvasStream = canvas.captureStream(30);
    const mixedStream = new MediaStream();
    canvasStream.getVideoTracks().forEach((t) => mixedStream.addTrack(t));

    // Mix microphone + optional selected music track via Web Audio API
    try {
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioContextCtor();
      audioCtxRef.current = ctx;
      const dest = ctx.createMediaStreamDestination();

      if (rawStream.getAudioTracks().length > 0) {
        const micSrc = ctx.createMediaStreamSource(rawStream);
        micSrc.connect(dest);
      }

      if (musicAudioRef.current && musicUrlRef.current) {
        try {
          musicAudioRef.current.currentTime = 0;
          const musicSrc = ctx.createMediaElementSource(musicAudioRef.current);
          const musicGain = ctx.createGain();
          musicGain.gain.value = 0.65;
          musicSrc.connect(musicGain);
          musicGain.connect(dest);
          musicGain.connect(ctx.destination);
          void musicAudioRef.current.play().catch(() => {});
        } catch {
          // ignore if element already routed
        }
      }

      dest.stream.getAudioTracks().forEach((t) => mixedStream.addTrack(t));
    } catch {
      rawStream.getAudioTracks().forEach((t) => mixedStream.addTrack(t));
    }

    const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : '';

    const recorder = preferredMime
      ? new MediaRecorder(mixedStream, { mimeType: preferredMime, videoBitsPerSecond: 2_200_000 })
      : new MediaRecorder(mixedStream);

    chunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      if (chunksRef.current.length > 0) {
        const mime = recorder.mimeType || preferredMime || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        setRecordedBlob(blob);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(URL.createObjectURL(blob));
        setElapsedMs((curr) => {
          const secs = Math.max(1, Math.round(curr / 1000));
          setFinalDurationSec(secs);
          return curr;
        });
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };

    recorderRef.current = recorder;
    recorder.start(400);
    setElapsedMs(0);
    setRecordingState('recording');
    lastTickRef.current = Date.now();

    if (timerIntervalRef.current !== null) window.clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTickRef.current;
      lastTickRef.current = now;
      setElapsedMs((prev) => {
        const next = prev + delta;
        if (next >= maxDuration * 1000) {
          stopRecording();
          return maxDuration * 1000;
        }
        return next;
      });
    }, 100);
  }, [isUr, maxDuration, previewUrl, stopRecording]);

  const handleShutterClick = () => {
    if (countdown !== null) {
      stopTimers();
      return;
    }
    if (recordingState === 'idle') {
      if (timerSetting > 0) {
        let left = timerSetting;
        setCountdown(left);
        countdownTimerRef.current = window.setInterval(() => {
          left -= 1;
          if (left <= 0) {
            if (countdownTimerRef.current !== null) {
              window.clearInterval(countdownTimerRef.current);
              countdownTimerRef.current = null;
            }
            setCountdown(null);
            beginActualRecording();
          } else {
            setCountdown(left);
          }
        }, 1000);
      } else {
        beginActualRecording();
      }
    } else if (recordingState === 'recording') {
      if (recorderRef.current?.state === 'recording') {
        recorderRef.current.pause();
      }
      if (musicAudioRef.current) musicAudioRef.current.pause();
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      setRecordingState('paused');
    } else if (recordingState === 'paused') {
      if (recorderRef.current?.state === 'paused') {
        recorderRef.current.resume();
      }
      if (musicAudioRef.current && musicUrlRef.current) {
        void musicAudioRef.current.play().catch(() => {});
      }
      lastTickRef.current = Date.now();
      timerIntervalRef.current = window.setInterval(() => {
        const now = Date.now();
        const delta = now - lastTickRef.current;
        lastTickRef.current = now;
        setElapsedMs((prev) => {
          const next = prev + delta;
          if (next >= maxDuration * 1000) {
            stopRecording();
            return maxDuration * 1000;
          }
          return next;
        });
      }, 100);
      setRecordingState('recording');
    }
  };

  const handleRetake = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setRecordedBlob(null);
    setElapsedMs(0);
    setFinalDurationSec(0);
    setRecordingState('idle');
    if (!cameraActive) {
      void startCamera(facingMode);
    }
  };

  const handleDownloadClip = () => {
    if (!recordedBlob || !previewUrl) return;
    const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `hassan-ai-${format}-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleUseVideo = () => {
    if (!recordedBlob) return;
    cleanupMedia();
    onVideoReady(recordedBlob, finalDurationSec || Math.max(1, Math.round(elapsedMs / 1000)), format);
  };

  const progressPct = Math.min(100, (elapsedMs / Math.max(1, maxDuration * 1000)) * 100);

  return (
    <div className="space-y-3">
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        onChange={handlePickSound}
        className="hidden"
      />
      <audio ref={musicAudioRef} loop className="hidden" />
      <canvas ref={canvasRef} className="hidden" />

      {cameraError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {cameraError}
        </div>
      )}

      {/* POST-RECORD REVIEW SCREEN */}
      {previewUrl && recordedBlob ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-black overflow-hidden">
          <div className={`relative mx-auto bg-black ${format === 'short' ? 'max-w-[340px] aspect-[9/16]' : 'aspect-video'}`}>
            <video src={previewUrl} controls autoPlay loop playsInline className="w-full h-full object-contain" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-950 text-white">
            <span className="text-xs font-semibold text-emerald-400 tabular-nums">
              {formatClock(finalDurationSec)} · {(recordedBlob.size / (1024 * 1024)).toFixed(1)} MB
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadClip}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isUr ? 'ڈاؤن لوڈ' : 'Download'}</span>
              </button>
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isUr ? 'دوبارہ بنائیں' : 'Retake'}</span>
              </button>
              <button
                type="button"
                onClick={handleUseVideo}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isUr ? 'یہ ویڈیو استعمال کریں' : 'Use Video'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : !cameraActive ? (
        /* CAMERA LAUNCHER CARD */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-red-600/20 border border-red-500/40 flex items-center justify-center mx-auto">
            <Camera className="w-8 h-8 text-red-500" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold">
              {isUr ? 'ٹک ٹاک اسٹائل کیمرہ اسٹوڈیو' : 'TikTok-Style Camera Studio'}
            </h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {isUr
                ? 'فلٹرز، ٹائمر، میوزک، فلیش، 15s/30s/60s/3m اور پاؤز/ریزیوم کے ساتھ ویڈیو ریکارڈ کریں۔'
                : 'Record with live filters, countdown timer, music mix, flash, pause/resume, and 15s/30s/60s/3m limits.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void startCamera(facingMode)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              <Camera className="w-4 h-4" />
              <span>{isUr ? 'کیمرہ کھولیں' : 'Open Camera'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenGallery}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{isUr ? 'گیلری سے لیں' : 'From Gallery'}</span>
            </button>
            {onSwitchToLive && (
              <button
                type="button"
                onClick={() => onSwitchToLive(format)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-red-500/60 text-red-400 hover:bg-red-950/40 text-sm font-semibold"
              >
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>{isUr ? 'لائیو آئیں' : 'Go LIVE'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* ACTIVE TIKTOK-STYLE CAMERA VIEWPORT */
        <div
          className={`relative mx-auto rounded-2xl overflow-hidden bg-black select-none ${
            format === 'short' ? 'max-w-[360px] aspect-[9/16]' : 'w-full aspect-video max-h-[540px]'
          } ${flashOn && facingMode === 'user' ? 'ring-[10px] ring-white/90' : 'border border-slate-800'}`}
        >
          <video
            ref={sourceVideoRef}
            muted
            autoPlay
            playsInline
            className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            style={{ filter: FILTERS.find((f) => f.key === selectedFilter)?.css || 'none' }}
          />

          {/* Top Progress Bar */}
          <div className="absolute top-0 inset-x-0 h-1.5 bg-black/40">
            <div
              className="h-full bg-gradient-to-r from-rose-500 via-red-500 to-amber-400 transition-[width] duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Top Controls: Close + Add Sound + Timer Clock */}
          <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => cleanupMedia()}
              className="p-2 rounded-full bg-black/55 text-white hover:bg-black/75"
              aria-label="Close camera"
            >
              <X className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => (soundName ? clearSound() : audioInputRef.current?.click())}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white text-[11px] font-semibold max-w-[180px]"
            >
              <Music className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {soundName ? `${soundName} ×` : isUr ? 'میوزک شامل کریں' : 'Add Sound'}
              </span>
            </button>

            <span className="px-2.5 py-1 rounded-full bg-black/55 text-white text-[11px] font-mono font-bold tabular-nums">
              {formatClock(elapsedMs / 1000)}
            </span>
          </div>

          {/* Right Vertical TikTok Tool Rail */}
          <div className="absolute end-2.5 top-16 flex flex-col items-center gap-3 text-white text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => void startCamera(facingMode === 'user' ? 'environment' : 'user')}
              className="flex flex-col items-center gap-0.5"
            >
              <span className="p-2.5 rounded-full bg-black/55 hover:bg-black/80">
                <RefreshCw className="w-4 h-4" />
              </span>
              <span>{isUr ? 'بدلیں' : 'Flip'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTimerSetting((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))}
              className="flex flex-col items-center gap-0.5"
            >
              <span
                className={`p-2.5 rounded-full ${
                  timerSetting > 0 ? 'bg-red-600' : 'bg-black/55 hover:bg-black/80'
                }`}
              >
                <Timer className="w-4 h-4" />
              </span>
              <span>{timerSetting > 0 ? `${timerSetting}s` : isUr ? 'ٹائمر' : 'Timer'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowFilters((p) => !p)}
              className="flex flex-col items-center gap-0.5"
            >
              <span
                className={`p-2.5 rounded-full ${
                  showFilters || selectedFilter !== 'normal'
                    ? 'bg-amber-500 text-slate-950'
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
                className={`p-2.5 rounded-full ${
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
                className={`p-2.5 rounded-full ${
                  micMuted ? 'bg-rose-600' : 'bg-black/55 hover:bg-black/80'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </span>
              <span>{micMuted ? (isUr ? 'میوٹ' : 'Muted') : isUr ? 'مائیک' : 'Mic'}</span>
            </button>
          </div>

          {/* Big Countdown Overlay */}
          {countdown !== null && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none">
              <span className="text-7xl font-black text-white drop-shadow-2xl animate-pulse">
                {countdown}
              </span>
            </div>
          )}

          {/* Bottom Controls */}
          <div className="absolute bottom-0 inset-x-0 pb-3 pt-6 px-3 bg-gradient-to-t from-black/90 via-black/45 to-transparent space-y-2.5">
            {/* Filter Picker Strip */}
            {showFilters && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSelectedFilter(f.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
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

            {/* Format + Duration Selector (idle only) */}
            {recordingState === 'idle' && (
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-white">
                {DURATION_OPTIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMaxDuration(d)}
                    className={`px-2.5 py-0.5 rounded-full ${
                      maxDuration === d ? 'bg-white text-slate-950' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {d === 180 ? '3m' : `${d}s`}
                  </button>
                ))}
                <span className="text-white/40">|</span>
                <button
                  type="button"
                  onClick={() => onFormatChange(format === 'short' ? 'long' : 'short')}
                  className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25"
                >
                  {format === 'short' ? '9:16' : '16:9'}
                </button>
              </div>
            )}

            {/* Shutter Row */}
            <div className="flex items-center justify-around gap-3">
              {/* Left: Gallery shortcut (idle) or Stop/Finish (recording/paused) */}
              {recordingState === 'idle' ? (
                <button
                  type="button"
                  onClick={() => {
                    cleanupMedia();
                    onOpenGallery();
                  }}
                  className="flex flex-col items-center gap-1 text-white text-[10px] font-semibold"
                >
                  <span className="w-10 h-10 rounded-xl bg-white/20 border border-white/40 flex items-center justify-center hover:bg-white/30">
                    <ImageIcon className="w-5 h-5" />
                  </span>
                  <span>{isUr ? 'گیلری' : 'Gallery'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="w-11 h-11 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg"
                  aria-label="Finish recording"
                >
                  <Check className="w-5 h-5" />
                </button>
              )}

              {/* Center: Iconic TikTok Record / Pause Button */}
              <button
                type="button"
                onClick={handleShutterClick}
                className="relative w-18 h-18 rounded-full border-4 border-white/90 flex items-center justify-center bg-black/25 active:scale-95 transition-transform"
                style={{ width: 68, height: 68 }}
                aria-label={recordingState === 'recording' ? 'Pause recording' : 'Start recording'}
              >
                {recordingState === 'recording' ? (
                  <span className="w-7 h-7 rounded-md bg-red-600 flex items-center justify-center">
                    <Pause className="w-4 h-4 text-white fill-white" />
                  </span>
                ) : recordingState === 'paused' ? (
                  <span className="w-12 h-12 rounded-full bg-red-600 flex items-center justify-center">
                    <Play className="w-5 h-5 text-white fill-white ms-0.5" />
                  </span>
                ) : (
                  <span className="w-12 h-12 rounded-full bg-red-600" />
                )}
              </button>

              {/* Right: Stop button (active) or current filter name */}
              {recordingState !== 'idle' ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="w-11 h-11 rounded-full bg-black/65 border border-white/40 text-white flex items-center justify-center"
                  aria-label="Stop"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <div className="w-10 text-center text-[10px] text-white/60 font-semibold">
                  {FILTERS.find((f) => f.key === selectedFilter)?.[isUr ? 'labelUr' : 'label']}
                </div>
              )}
            </div>

            {/* TikTok-style Bottom Mode Switcher: SHORT | VIDEO | LIVE */}
            {recordingState === 'idle' && (
              <div className="flex items-center justify-center gap-6 text-xs font-bold text-white/75 pt-1">
                <button
                  type="button"
                  onClick={() => onFormatChange('short')}
                  className={
                    format === 'short'
                      ? 'text-white border-b-2 border-white pb-0.5'
                      : 'hover:text-white'
                  }
                >
                  {isUr ? 'شارٹ' : 'SHORT'}
                </button>
                <button
                  type="button"
                  onClick={() => onFormatChange('long')}
                  className={
                    format === 'long'
                      ? 'text-white border-b-2 border-white pb-0.5'
                      : 'hover:text-white'
                  }
                >
                  {isUr ? 'ویڈیو' : 'VIDEO'}
                </button>
                {onSwitchToLive && (
                  <button
                    type="button"
                    onClick={() => {
                      cleanupMedia();
                      onSwitchToLive(format);
                    }}
                    className="inline-flex items-center gap-1 text-red-400 hover:text-red-300"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    <span>{isUr ? 'لائیو' : 'LIVE'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
