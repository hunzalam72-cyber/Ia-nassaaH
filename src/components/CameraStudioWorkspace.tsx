import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Clock,
  Copy,
  Crosshair,
  Download,
  Eye,
  FlipHorizontal,
  FlipVertical,
  Grid,
  ImagePlus,
  Layers,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Square,
  Sun,
  SwitchCamera,
  Timer,
  Trash2,
  Type,
  Undo2,
  Video,
  Wand2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
  Repeat,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  ALL_CAMERA_LENSES,
  drawCameraLensOverlay,
  type LensCategory,
} from '../lib/cameraLenses';
import {
  CAMERA_STICKERS,
  drawCustomSticker,
  STICKER_CATEGORIES,
  type CameraStickerDef,
  type StickerCategoryId,
} from '../lib/cameraStickers';
import type { Language, UserProfile } from '../types/hassan';

interface CameraStudioWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

interface PlacedSticker {
  uid: string;
  def: CameraStickerDef;
  x: number; // 0..1
  y: number; // 0..1
  scale: number;
  rotation: number;
  flipX: boolean;
}

interface DoodleStroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

interface SnapItem {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  createdAt: number;
  label: string;
  rawUrl?: string;
}

type StudioMode = 'camera' | 'editor';
type EditorTab = 'lenses' | 'adjust' | 'stickers' | 'text' | 'draw';
type AspectRatioId = '4:5' | '9:16' | '1:1' | '16:9';
type CaptionStyleId = 'classic' | 'bold' | 'neon' | 'pill';

const ASPECT_PRESETS: Record<
  AspectRatioId,
  { w: number; h: number; label: string; tagEn: string; tagUr: string }
> = {
  '4:5': { w: 720, h: 900, label: '4:5', tagEn: 'Post', tagUr: 'پوسٹ' },
  '9:16': { w: 720, h: 1280, label: '9:16', tagEn: 'Shorts/Reel', tagUr: 'شارٹس/ریل' },
  '1:1': { w: 800, h: 800, label: '1:1', tagEn: 'DP', tagUr: 'ڈی پی' },
  '16:9': { w: 1280, h: 720, label: '16:9', tagEn: 'YouTube', tagUr: 'یوٹیوب' },
};

const ZOOM_PRESETS = [1, 2, 5, 10, 25, 50, 100];
const DOODLE_COLORS = ['#FFFFFF', '#FF2D55', '#FFCC00', '#34C759', '#007AFF', '#AF52DE', '#000000'];
const TEXT_COLORS = ['#FFFFFF', '#FACC15', '#FB7185', '#38BDF8', '#4ADE80', '#C084FC', '#0F172A'];

const LENS_TABS: Array<{ id: LensCategory; en: string; ur: string; icon: string }> = [
  { id: 'face', en: 'Face', ur: 'فیس لینس', icon: '🐶' },
  { id: 'color', en: 'Filters', ur: 'فلٹرز', icon: '✨' },
  { id: 'frame', en: 'Frames', ur: 'فریمز و وارپ', icon: '🖼️' },
];

const CAPTION_STYLES: Array<{ id: CaptionStyleId; en: string; ur: string }> = [
  { id: 'classic', en: 'Strip', ur: 'پٹی' },
  { id: 'bold', en: 'Outline', ur: 'آؤٹ لائن' },
  { id: 'neon', en: 'Neon', ur: 'نیون' },
  { id: 'pill', en: 'Bubble', ur: 'ببل' },
];

const YOUTUBE_CAPTION_PRESETS: Array<{ en: string; ur: string; style: CaptionStyleId; color: string }> = [
  { en: 'NEW VLOG 🔥', ur: 'نیا وی لاگ 🔥', style: 'pill', color: '#0F172A' },
  { en: 'MUST WATCH!', ur: 'ضرور دیکھیں!', style: 'bold', color: '#FACC15' },
  { en: 'HD STUDIO', ur: 'ماشاءاللہ ✨', style: 'neon', color: '#FFFFFF' },
  { en: 'SUBSCRIBE 🔔', ur: 'سبسکرائب کریں 🔔', style: 'classic', color: '#FACC15' },
];

function playBeep(freq = 1150, duration = 0.08, volume = 0.16) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 0.2), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration + 0.02);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.03);
    window.setTimeout(() => ctx.close().catch(() => {}), 220);
  } catch {
    // Silent fallback
  }
}

function applySharpenConvolution(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number
) {
  if (amount <= 0.1) return;
  // Cap pixel work so mobile phones stay instantaneous
  if (width * height > 1280 * 960) return;
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const src = imgData.data;
    const out = new Uint8ClampedArray(src.length);
    const mix = Math.min(0.7, amount * 0.32);
    const kCenter = 1 + 4 * mix;
    const kSide = -mix;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (y === 0 || x === 0 || y === height - 1 || x === width - 1) {
          out[i] = src[i];
          out[i + 1] = src[i + 1];
          out[i + 2] = src[i + 2];
          out[i + 3] = src[i + 3];
          continue;
        }
        const up = i - width * 4;
        const dn = i + width * 4;
        const lf = i - 4;
        const rt = i + 4;
        for (let c = 0; c < 3; c++) {
          const val =
            src[i + c] * kCenter +
            (src[up + c] + src[dn + c] + src[lf + c] + src[rt + c]) * kSide;
          out[i + c] = val < 0 ? 0 : val > 255 ? 255 : val;
        }
        out[i + 3] = src[i + 3];
      }
    }
    imgData.data.set(out);
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Safe fallback
  }
}

function loadImageAsync(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = dataUrl;
  });
}

const CustomStickerIcon: React.FC<{ value: string }> = ({ value }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    drawCustomSticker(ctx, value, 34);
    ctx.restore();
  }, [value]);
  return <canvas ref={ref} width={44} height={44} className="w-8 h-8 pointer-events-none" />;
};

export const CameraStudioWorkspace: React.FC<CameraStudioWorkspaceProps> = ({
  language,
  user,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const extraAudioStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const autoShootTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const videoBlobUrlsRef = useRef<Set<string>>(new Set());
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const autoStartAttemptedRef = useRef(false);
  const lastTapRef = useRef<number>(0);

  const draggingStickerRef = useRef<{ uid: string; offsetX: number; offsetY: number } | null>(null);
  const draggingCaptionRef = useRef(false);
  const activeStrokeRef = useRef<DoodleStroke | null>(null);

  // Studio mode: 'camera' (visible live video + live overlay canvas) | 'editor' (non-destructive pro photo editor)
  const [studioMode, setStudioMode] = useState<StudioMode>('camera');
  const [editorTab, setEditorTab] = useState<EditorTab>('lenses');

  // Hardware live camera state (STRICTLY IN-APP WebRTC)
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [screenFlash, setScreenFlash] = useState(false);
  const [hwZoomRange, setHwZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [videoReady, setVideoReady] = useState(false);

  // Captured image for non-destructive editing
  const [editorSourceImg, setEditorSourceImg] = useState<HTMLImageElement | null>(null);
  const [editorRawDataUrl, setEditorRawDataUrl] = useState<string | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);

  // Lenses & categories
  const [lensTab, setLensTab] = useState<LensCategory>('face');
  const [activeLens, setActiveLens] = useState<string>('normal');

  // Pro camera & editor adjustments
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('4:5');
  const [zoom, setZoom] = useState(1);
  const [showZoomBar, setShowZoomBar] = useState(false);
  const [beautyMode, setBeautyMode] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [warmth, setWarmth] = useState(0);
  const [hueShift, setHueShift] = useState(0);
  const [blurAmt, setBlurAmt] = useState(0);
  const [vignette, setVignette] = useState(0);
  const [sharpenLevel, setSharpenLevel] = useState(0.45);
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [showCrosshair, setShowCrosshair] = useState(false);
  const [showDateStamp, setShowDateStamp] = useState(false);
  const [mirrorPreview, setMirrorPreview] = useState(true);
  const [timerSec, setTimerSec] = useState<0 | 3 | 5 | 10>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashBlink, setFlashBlink] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [bursting, setBursting] = useState(false);
  const [autoShooting, setAutoShooting] = useState(false);
  const [autoShootCount, setAutoShootCount] = useState(0);
  const [focusRing, setFocusRing] = useState<{ x: number; y: number; key: number } | null>(null);

  // Caption bar
  const [captionText, setCaptionText] = useState('');
  const [captionStyle, setCaptionStyle] = useState<CaptionStyleId>('classic');
  const [captionColor, setCaptionColor] = useState('#FFFFFF');
  const [captionY, setCaptionY] = useState(0.78);

  // Doodle draw mode
  const [drawColor, setDrawColor] = useState('#FF2D55');
  const [drawSize, setDrawSize] = useState(7);
  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);

  // Sticker picker
  const [stickerCategory, setStickerCategory] = useState<StickerCategoryId>('all');
  const [stickerSearch, setStickerSearch] = useState('');
  const [stickers, setStickers] = useState<PlacedSticker[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  // Recording & Snaps gallery
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [snaps, setSnaps] = useState<SnapItem[]>([]);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [previewSnap, setPreviewSnap] = useState<SnapItem | null>(null);
  const [savingVault, setSavingVault] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedSticker = stickers.find((s) => s.uid === selectedUid) || null;
  const canvasDims = ASPECT_PRESETS[aspectRatio];
  const isDrawingActive = studioMode === 'editor' && editorTab === 'draw';
  const warpLenses = new Set(['mirror-split', 'quad-cam', 'half-bw', 'wide-face', 'tall-face', 'big-eyes']);
  const isWarpLens = warpLenses.has(activeLens);

  const showToast = useCallback((msg: string, ms = 2400) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, ms);
  }, []);

  const buildCombinedFilter = useCallback(
    (lensId: string, b: number, c: number, s: number, w: number, h: number, bl: number, beauty: boolean) => {
      const lensDef = ALL_CAMERA_LENSES.find((l) => l.id === lensId);
      const parts: string[] = [];
      if (lensDef?.css) parts.push(lensDef.css);
      if (beauty) {
        parts.push('brightness(1.08) contrast(0.97) saturate(1.12)');
      }
      if (b !== 100) parts.push(`brightness(${(b / 100).toFixed(2)})`);
      if (c !== 100) parts.push(`contrast(${(c / 100).toFixed(2)})`);
      if (s !== 100) parts.push(`saturate(${(s / 100).toFixed(2)})`);
      if (w > 0) parts.push(`sepia(${(w / 100).toFixed(2)})`);
      if (h !== 0) parts.push(`hue-rotate(${h}deg)`);
      if (bl > 0) parts.push(`blur(${bl.toFixed(1)}px)`);
      return parts.join(' ');
    },
    []
  );

  const liveCssFilter = useMemo(
    () => buildCombinedFilter(activeLens, brightness, contrast, saturation, warmth, hueShift, blurAmt, beautyMode),
    [activeLens, beautyMode, blurAmt, brightness, buildCombinedFilter, contrast, hueShift, saturation, warmth]
  );

  const stopAutoShoot = useCallback(() => {
    if (autoShootTimerRef.current) {
      window.clearTimeout(autoShootTimerRef.current);
      autoShootTimerRef.current = null;
    }
    setAutoShooting(false);
    setAutoShootCount(0);
  }, []);

  const stopCamera = useCallback(() => {
    stopAutoShoot();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (extraAudioStreamRef.current) {
      extraAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      extraAudioStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setVideoReady(false);
    setTorchOn(false);
    setTorchSupported(false);
    setHwZoomRange(null);
  }, [stopAutoShoot]);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          isUr
            ? 'اس براؤزر ونڈو میں لائیو کیمرہ دستیاب نہیں۔ براہِ کرم ایپ کو کروم یا سفاری میں کھول کر کیمرہ کی اجازت دیں۔'
            : 'In-app camera is unavailable in this window. Please open in Chrome/Safari and allow camera access.'
        );
        setCameraLoading(false);
        return;
      }

      setCameraLoading(true);
      setCameraError(null);
      setError(null);
      stopCamera();

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: mode },
              audio: false,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
        }

        streamRef.current = stream;
        const vid = videoRef.current;
        if (vid) {
          vid.srcObject = stream;
          vid.muted = true;
          vid.defaultMuted = true;
          vid.autoplay = true;
          vid.playsInline = true;
          vid.setAttribute('playsinline', 'true');
          vid.setAttribute('webkit-playsinline', 'true');
          await vid.play().catch(() => {});
          if (vid.videoWidth > 0 && vid.videoHeight > 0) {
            setVideoReady(true);
          }
        }

        setCameraActive(true);
        setCameraError(null);
        setMirrorPreview(mode === 'user');

        const track = stream.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() || {}) as {
          torch?: boolean;
          zoom?: { min?: number; max?: number };
        };
        setTorchSupported(Boolean(caps.torch));
        if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
          setHwZoomRange({ min: caps.zoom.min || 1, max: caps.zoom.max });
        }
      } catch (err) {
        const errName = (err as { name?: string })?.name || '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCameraError(
            isUr
              ? 'کیمرہ کی اجازت بند ہے! براؤزر کی ایڈریس بار میں 🔒 آئیکن پر کلک کر کے Camera کو Allow کریں اور "دوبارہ چلائیں" دبائیں۔'
              : 'Camera permission is blocked. Tap the lock icon in your browser bar, allow Camera, and tap Retry.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError(
            isUr
              ? 'اس ڈیوائس پر کیمرہ نہیں ملا۔ آپ گیلری سے کوئی بھی فوٹو لے کر ایپ میں ایڈٹ کر سکتے ہیں۔'
              : 'No camera device found. Pick a photo from your gallery to edit inside the app.'
          );
        } else {
          setCameraError(
            isUr
              ? 'کیمرہ ابھی شروع نہیں ہو سکا۔ "دوبارہ چلائیں" دبائیں یا ایپ کو الگ براؤزر ٹیب میں کھولیں۔'
              : 'Camera could not start here. Tap Retry or open this app in a full browser tab.'
          );
        }
      } finally {
        setCameraLoading(false);
      }
    },
    [facingMode, isUr, stopCamera]
  );

  // Mount auto-start & unmount cleanup
  useEffect(() => {
    if (!autoStartAttemptedRef.current) {
      autoStartAttemptedRef.current = true;
      void startCamera('user');
    }
    const blobUrls = videoBlobUrlsRef.current;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
      if (autoShootTimerRef.current) window.clearTimeout(autoShootTimerRef.current);
      stopCamera();
      blobUrls.forEach((u) => URL.revokeObjectURL(u));
      blobUrls.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-attach stream if switching back from editor mode
  useEffect(() => {
    if (studioMode === 'camera' && streamRef.current && videoRef.current) {
      const vid = videoRef.current;
      if (vid.srcObject !== streamRef.current) {
        vid.srcObject = streamRef.current;
      }
      vid.play().catch(() => {});
    }
  }, [studioMode]);

  // Hardware lens zoom
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hwZoomRange) return;
    const hwTarget = Math.max(hwZoomRange.min, Math.min(hwZoomRange.max, zoom));
    track
      .applyConstraints({ advanced: [{ zoom: hwTarget } as MediaTrackConstraintSet] })
      .catch(() => {});
  }, [zoom, hwZoomRange]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!recording) {
      setRecSeconds(0);
      return;
    }
    const id = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Snapshot refs for 60fps overlay canvas rendering
  const stateRef = useRef({
    studioMode,
    activeLens,
    zoom,
    beautyMode,
    brightness,
    contrast,
    saturation,
    warmth,
    hueShift,
    blurAmt,
    vignette,
    rotateDeg,
    flipH,
    flipV,
    showGrid,
    showCrosshair,
    showDateStamp,
    mirrorPreview,
    stickers,
    selectedUid,
    editorSourceImg,
    compareOriginal,
    hwZoomRange,
    captionText,
    captionStyle,
    captionColor,
    captionY,
    strokes,
    isWarpLens,
  });
  stateRef.current = {
    studioMode,
    activeLens,
    zoom,
    beautyMode,
    brightness,
    contrast,
    saturation,
    warmth,
    hueShift,
    blurAmt,
    vignette,
    rotateDeg,
    flipH,
    flipV,
    showGrid,
    showCrosshair,
    showDateStamp,
    mirrorPreview,
    stickers,
    selectedUid,
    editorSourceImg,
    compareOriginal,
    hwZoomRange,
    captionText,
    captionStyle,
    captionColor,
    captionY,
    strokes,
    isWarpLens,
  };

  // Draws overlays/decorations (stickers, lenses, captions, doodle, grid) OR full composed photo
  const drawDecorations = useCallback((ctx: CanvasRenderingContext2D, W: number, H: number, forPreview: boolean) => {
    const s = stateRef.current;
    const nowSec = performance.now() / 1000;

    if (!s.compareOriginal) {
      // Vignette overlay
      if (s.vignette > 0) {
        const vg = ctx.createRadialGradient(
          W / 2,
          H / 2,
          Math.min(W, H) * 0.24,
          W / 2,
          H / 2,
          Math.max(W, H) * 0.72
        );
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, `rgba(0,0,0,${((s.vignette / 100) * 0.78).toFixed(2)})`);
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
      }

      // Soft studio beauty skin glow overlay
      if (s.beautyMode) {
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.1, W / 2, H / 2, Math.max(W, H) * 0.65);
        g.addColorStop(0, 'rgba(255, 228, 238, 0.14)');
        g.addColorStop(1, 'rgba(255, 210, 220, 0.03)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }

      // 67+ live Snapchat lenses / frames / AR overlays
      drawCameraLensOverlay(ctx, s.activeLens, W, H, nowSec);
    }

    // Preview-only Grid
    if (forPreview && s.showGrid && s.studioMode === 'camera') {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 3, 0);
      ctx.lineTo(W / 3, H);
      ctx.moveTo((W * 2) / 3, 0);
      ctx.lineTo((W * 2) / 3, H);
      ctx.moveTo(0, H / 3);
      ctx.lineTo(W, H / 3);
      ctx.moveTo(0, (H * 2) / 3);
      ctx.lineTo(W, (H * 2) / 3);
      ctx.stroke();
    }

    // Preview-only Crosshair
    if (forPreview && s.showCrosshair && s.studioMode === 'camera') {
      ctx.strokeStyle = 'rgba(250,204,21,0.78)';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 44, H / 2 - 44, 88, 88);
      ctx.beginPath();
      ctx.moveTo(W / 2 - 14, H / 2);
      ctx.lineTo(W / 2 + 14, H / 2);
      ctx.moveTo(W / 2, H / 2 - 14);
      ctx.lineTo(W / 2, H / 2 + 14);
      ctx.stroke();
    }

    if (s.compareOriginal) return;

    // Doodle strokes
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const stroke of s.strokes) {
      if (stroke.points.length < 2) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * W, stroke.points[0].y * H);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x * W, stroke.points[i].y * H);
      }
      ctx.stroke();
    }

    // Placed stickers
    const basePx = Math.min(W, H) * 0.22;
    for (const st of s.stickers) {
      const px = st.x * W;
      const py = st.y * H;
      const drawSize = basePx * st.scale;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((st.rotation * Math.PI) / 180);
      if (st.flipX) ctx.scale(-1, 1);

      if (st.def.kind === 'custom') {
        drawCustomSticker(ctx, st.def.value, drawSize);
      } else {
        ctx.font = `${Math.round(drawSize)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.def.value, 0, 0);
      }

      if (forPreview && st.uid === s.selectedUid) {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.strokeRect(-drawSize * 0.56, -drawSize * 0.56, drawSize * 1.12, drawSize * 1.12);
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Caption text
    if (s.captionText.trim()) {
      const text = s.captionText.trim();
      const cy = Math.max(40, Math.min(H - 40, s.captionY * H));
      const hasUrdu = /[\u0600-\u06FF]/.test(text);
      ctx.save();
      ctx.direction = hasUrdu ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = hasUrdu
        ? 'bold 28px "Noto Naskh Arabic", "Segoe UI", system-ui, sans-serif'
        : 'bold 28px "Inter", "Segoe UI", system-ui, sans-serif';

      if (s.captionStyle === 'classic') {
        const barH = 54;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.fillRect(0, cy - barH / 2, W, barH);
        ctx.fillStyle = s.captionColor;
        ctx.fillText(text, W / 2, cy);
      } else if (s.captionStyle === 'bold') {
        ctx.font = hasUrdu
          ? '900 40px "Noto Naskh Arabic", "Segoe UI", system-ui, sans-serif'
          : '900 40px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(text, W / 2, cy);
        ctx.fillStyle = s.captionColor;
        ctx.fillText(text, W / 2, cy);
      } else if (s.captionStyle === 'neon') {
        ctx.font = hasUrdu
          ? 'bold 36px "Noto Naskh Arabic", "Segoe UI", system-ui, sans-serif'
          : 'bold 36px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.shadowColor = s.captionColor === '#FFFFFF' ? '#EC4899' : s.captionColor;
        ctx.shadowBlur = 20;
        ctx.fillStyle = s.captionColor === '#0F172A' ? '#FEF08A' : s.captionColor;
        ctx.fillText(text, W / 2, cy);
        ctx.shadowBlur = 0;
      } else {
        const tw = Math.min(W - 44, ctx.measureText(text).width + 48);
        ctx.fillStyle = s.captionColor === '#0F172A' ? '#0F172A' : '#FACC15';
        ctx.beginPath();
        ctx.roundRect(W / 2 - tw / 2, cy - 27, tw, 54, 27);
        ctx.fill();
        ctx.fillStyle = s.captionColor === '#0F172A' ? '#FFFFFF' : '#0F172A';
        ctx.fillText(text, W / 2, cy);
      }
      ctx.direction = 'ltr';
      ctx.restore();
    }

    // Optional Date Stamp
    if (s.showDateStamp) {
      const now = new Date();
      const stamp = `${now.toLocaleDateString('en-GB')} ${now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.roundRect(W - 210, H - 46, 194, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 14px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(stamp, W - 26, H - 31);
      ctx.restore();
    }
  }, []);

  // Draws the source video or editor image onto a target 2D canvas context
  const drawBaseMediaToCtx = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      srcEl: HTMLVideoElement | HTMLImageElement,
      W: number,
      H: number,
      isEditing: boolean,
      ignoreEffects = false
    ) => {
      const s = stateRef.current;
      const sw = srcEl instanceof HTMLImageElement ? srcEl.naturalWidth : srcEl.videoWidth;
      const sh = srcEl instanceof HTMLImageElement ? srcEl.naturalHeight : srcEl.videoHeight;
      if (sw <= 0 || sh <= 0) return false;

      const rotated = isEditing && (s.rotateDeg === 90 || s.rotateDeg === 270);
      const effCanvasAspect = rotated ? H / W : W / H;
      const srcAspect = sw / sh;
      let baseW = sw;
      let baseH = sh;
      if (srcAspect > effCanvasAspect) baseW = sh * effCanvasAspect;
      else baseH = sw / effCanvasAspect;

      const digitalZoom = isEditing
        ? Math.max(1, s.zoom)
        : s.hwZoomRange
          ? Math.max(1, s.zoom / s.hwZoomRange.max)
          : s.zoom;
      const cropW = Math.max(16, baseW / digitalZoom);
      const cropH = Math.max(16, baseH / digitalZoom);
      const sx = (sw - cropW) / 2;
      const sy = (sh - cropH) / 2;

      const combinedFilter = ignoreEffects
        ? ''
        : buildCombinedFilter(
            s.activeLens,
            s.brightness,
            s.contrast,
            s.saturation,
            s.warmth,
            s.hueShift,
            s.blurAmt,
            s.beautyMode
          );

      ctx.save();
      try {
        if (combinedFilter && typeof ctx.filter === 'string') {
          ctx.filter = combinedFilter;
        }
      } catch {
        // ignore unsupported filter
      }

      ctx.translate(W / 2, H / 2);
      if (isEditing) {
        if (s.rotateDeg) ctx.rotate((s.rotateDeg * Math.PI) / 180);
        ctx.scale(s.flipH ? -1 : 1, s.flipV ? -1 : 1);
      } else if (s.mirrorPreview) {
        ctx.scale(-1, 1);
      }

      const drawW = rotated ? H : W;
      const drawH = rotated ? W : H;
      ctx.translate(-drawW / 2, -drawH / 2);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (!ignoreEffects && s.activeLens === 'mirror-split') {
        ctx.drawImage(srcEl, sx, sy, cropW * 0.5, cropH, 0, 0, drawW / 2, drawH);
        ctx.save();
        ctx.translate(drawW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(srcEl, sx, sy, cropW * 0.5, cropH, 0, 0, drawW / 2, drawH);
        ctx.restore();
      } else if (!ignoreEffects && s.activeLens === 'quad-cam') {
        const hw = drawW / 2;
        const hh = drawH / 2;
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, 0, 0, hw, hh);
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, hw, 0, hw, hh);
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, 0, hh, hw, hh);
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, hw, hh, hw, hh);
      } else if (!ignoreEffects && s.activeLens === 'half-bw') {
        ctx.drawImage(srcEl, sx, sy, cropW * 0.5, cropH, 0, 0, drawW / 2, drawH);
        ctx.save();
        try {
          ctx.filter = `${combinedFilter} grayscale(1)`.trim();
        } catch {
          // ignore
        }
        ctx.drawImage(
          srcEl,
          sx + cropW * 0.5,
          sy,
          cropW * 0.5,
          cropH,
          drawW / 2,
          0,
          drawW / 2,
          drawH
        );
        ctx.restore();
      } else if (!ignoreEffects && s.activeLens === 'wide-face') {
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, -drawW * 0.16, 0, drawW * 1.32, drawH);
      } else if (!ignoreEffects && s.activeLens === 'tall-face') {
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, 0, -drawH * 0.16, drawW, drawH * 1.32);
      } else if (!ignoreEffects && s.activeLens === 'big-eyes') {
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, 0, 0, drawW, drawH);
        ctx.save();
        ctx.beginPath();
        ctx.arc(drawW / 2, drawH / 2, Math.min(drawW, drawH) * 0.34, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(
          srcEl,
          sx + cropW * 0.15,
          sy + cropH * 0.15,
          cropW * 0.7,
          cropH * 0.7,
          drawW / 2 - Math.min(drawW, drawH) * 0.36,
          drawH / 2 - Math.min(drawW, drawH) * 0.36,
          Math.min(drawW, drawH) * 0.72,
          Math.min(drawW, drawH) * 0.72
        );
        ctx.restore();
      } else {
        ctx.drawImage(srcEl, sx, sy, cropW, cropH, 0, 0, drawW, drawH);
      }

      ctx.restore();
      try {
        ctx.filter = 'none';
      } catch {
        // ignore
      }
      return true;
    },
    [buildCombinedFilter]
  );

  // Smooth 60fps overlay rendering loop
  useEffect(() => {
    const loop = () => {
      const canvas = overlayCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const s = stateRef.current;
          const W = canvas.width;
          const H = canvas.height;
          ctx.clearRect(0, 0, W, H);

          const isEditing = s.studioMode === 'editor' && Boolean(s.editorSourceImg);
          if (isEditing && s.editorSourceImg) {
            ctx.fillStyle = '#020617';
            ctx.fillRect(0, 0, W, H);
            drawBaseMediaToCtx(ctx, s.editorSourceImg, W, H, true, s.compareOriginal);
          } else if (s.studioMode === 'camera' && s.isWarpLens) {
            // Only draw video onto canvas when warp lens is active; otherwise hardware <video> renders straight through!
            const vid = videoRef.current;
            if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
              drawBaseMediaToCtx(ctx, vid, W, H, false, false);
            }
          }

          drawDecorations(ctx, W, H, true);
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [drawBaseMediaToCtx, drawDecorations]);

  // Wait briefly for a live decoded video frame if stream is still warming up
  const ensureLiveVideoFrame = useCallback(async (): Promise<HTMLVideoElement | null> => {
    const vid = videoRef.current;
    if (!vid) return null;
    if (streamRef.current && vid.srcObject !== streamRef.current) {
      vid.srcObject = streamRef.current;
    }
    if (vid.paused) {
      await vid.play().catch(() => {});
    }
    if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
      return vid;
    }
    // Wait up to 1.6s for the very first real frame
    const ok = await new Promise<boolean>((resolve) => {
      let done = false;
      const check = () => {
        if (done) return;
        if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          done = true;
          resolve(true);
        }
      };
      const timer = window.setInterval(check, 60);
      const timeout = window.setTimeout(() => {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        resolve(vid.videoWidth > 0 && vid.videoHeight > 0);
      }, 1600);
      vid.addEventListener(
        'loadeddata',
        () => {
          window.clearInterval(timer);
          window.clearTimeout(timeout);
          check();
        },
        { once: true }
      );
    });
    return ok ? vid : null;
  }, []);

  // Capture crisp full-resolution composed photo + clean raw frame
  const captureCurrentPhoto = useCallback(
    async (
      openInEditor: boolean
    ): Promise<{ composedUrl: string; rawUrl: string; rawImg?: HTMLImageElement } | null> => {
      const s = stateRef.current;
      const isEditing = s.studioMode === 'editor' && Boolean(s.editorSourceImg);
      let srcEl: HTMLVideoElement | HTMLImageElement | null = null;

      if (isEditing && s.editorSourceImg) {
        srcEl = s.editorSourceImg;
      } else {
        srcEl = await ensureLiveVideoFrame();
      }

      if (!srcEl) {
        return null;
      }

      const W = canvasDims.w;
      const H = canvasDims.h;

      // 1. Clean raw frame (only needed when snapping from live camera)
      let rawUrl = editorRawDataUrl || '';
      if (!isEditing && srcEl instanceof HTMLVideoElement) {
        const rawCanvas = document.createElement('canvas');
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(srcEl.videoWidth, srcEl.videoHeight));
        rawCanvas.width = Math.max(1, Math.round(srcEl.videoWidth * scale));
        rawCanvas.height = Math.max(1, Math.round(srcEl.videoHeight * scale));
        const rctx = rawCanvas.getContext('2d');
        if (rctx) {
          if (s.mirrorPreview) {
            rctx.translate(rawCanvas.width, 0);
            rctx.scale(-1, 1);
          }
          rctx.drawImage(srcEl, 0, 0, rawCanvas.width, rawCanvas.height);
          try {
            rawUrl = rawCanvas.toDataURL('image/jpeg', 0.94);
          } catch {
            try {
              rawUrl = rawCanvas.toDataURL('image/png');
            } catch {
              return null;
            }
          }
        }
      }

      // 2. Full composed photo (video/image + filters + warps + lenses + stickers + caption + drawings)
      const outCanvas = document.createElement('canvas');
      outCanvas.width = W;
      outCanvas.height = H;
      const octx = outCanvas.getContext('2d');
      if (!octx) return null;

      octx.fillStyle = '#020617';
      octx.fillRect(0, 0, W, H);
      drawBaseMediaToCtx(octx, srcEl, W, H, isEditing, false);
      drawDecorations(octx, W, H, false);

      if (sharpenLevel > 0.65 && W * H <= 800 * 1000) {
        applySharpenConvolution(octx, W, H, sharpenLevel * 0.7);
      }

      let composedUrl = '';
      try {
        composedUrl = outCanvas.toDataURL('image/jpeg', 0.92);
      } catch {
        try {
          composedUrl = outCanvas.toDataURL('image/png');
        } catch {
          return null;
        }
      }

      if (!composedUrl || !composedUrl.startsWith('data:image/')) {
        return null;
      }

      if (openInEditor) {
        const decodeSrc = rawUrl || composedUrl;
        try {
          const decodedImg = await loadImageAsync(decodeSrc);
          return { composedUrl, rawUrl: decodeSrc, rawImg: decodedImg };
        } catch {
          return { composedUrl, rawUrl: decodeSrc };
        }
      }

      return { composedUrl, rawUrl: rawUrl || composedUrl };
    },
    [canvasDims.h, canvasDims.w, drawBaseMediaToCtx, drawDecorations, editorRawDataUrl, ensureLiveVideoFrame, sharpenLevel]
  );

  // Main Shutter Action: snaps RIGHT INSIDE THE APP & opens Editor immediately!
  const performInAppSnap = useCallback(async () => {
    if (capturing) return;
    setCapturing(true);
    setError(null);

    try {
      if (screenFlash) {
        setFlashBlink(true);
        await new Promise((r) => window.setTimeout(r, 90));
      }

      playBeep(1180, 0.08, 0.18);
      setFlashBlink(true);
      window.setTimeout(() => setFlashBlink(false), screenFlash ? 240 : 150);

      const res = await captureCurrentPhoto(true);
      if (!res) {
        setError(
          isUr
            ? 'کیمرہ ابھی لائیو فریم نہیں دے رہا۔ اوپر "کیمرہ چلائیں" دبائیں یا اسے الگ براؤزر ٹیب میں کھول کر Allow کریں۔'
            : 'Camera has no live frame yet. Tap Start Camera and allow permission, or open in a full browser tab.'
        );
        return;
      }

      const lensName = ALL_CAMERA_LENSES.find((l) => l.id === activeLens);
      const snapItem: SnapItem = {
        id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'photo',
        url: res.composedUrl,
        rawUrl: res.rawUrl,
        createdAt: Date.now(),
        label: `${isUr ? lensName?.ur || activeLens : lensName?.en || activeLens} • ${aspectRatio}`,
      };
      setSnaps((prev) => [snapItem, ...prev]);

      if (res.rawImg) {
        setEditorSourceImg(res.rawImg);
        setEditorRawDataUrl(res.rawUrl);
        setRotateDeg(0);
        setFlipH(false);
        setFlipV(false);
        setCompareOriginal(false);
        setStudioMode('editor');
        setEditorTab('lenses');
        showToast(isUr ? 'فوٹو کھینچ گئی! اب یہیں ایڈٹ یا ڈاؤن لوڈ کریں۔' : 'Photo captured! Edit & save right here.');
      } else {
        // Always show the captured photo immediately even if secondary raw decode failed
        setPreviewSnap(snapItem);
        showToast(isUr ? 'فوٹو کھینچ گئی!' : 'Photo captured!');
      }
    } finally {
      setCapturing(false);
    }
  }, [activeLens, aspectRatio, captureCurrentPhoto, capturing, isUr, screenFlash, showToast]);

  const handleShutterClick = () => {
    if (countdown !== null || capturing || bursting || autoShooting) return;
    if (!cameraActive && !streamRef.current) {
      void startCamera(facingMode);
      return;
    }
    if (timerSec === 0) {
      void performInAppSnap();
      return;
    }
    let rem = timerSec;
    setCountdown(rem);
    playBeep(820, 0.06, 0.1);
    const id = window.setInterval(() => {
      rem -= 1;
      if (rem <= 0) {
        window.clearInterval(id);
        setCountdown(null);
        void performInAppSnap();
      } else {
        playBeep(820, 0.06, 0.1);
        setCountdown(rem);
      }
    }, 1000);
  };

  // Feature #1: Hands-Free Auto Shoot (takes 5 consecutive photos every 2s with beep countdown!)
  const toggleAutoShoot = () => {
    if (autoShooting) {
      stopAutoShoot();
      return;
    }
    if (!cameraActive && !streamRef.current) {
      void startCamera(facingMode);
      return;
    }
    setAutoShooting(true);
    let count = 0;
    const total = 5;

    const shootCycle = async () => {
      if (count >= total) {
        stopAutoShoot();
        showToast(isUr ? 'آٹو فوٹو مکمل! 5 فوٹوز گیلری میں محفوظ ہیں۔' : 'Auto-Shoot done! 5 photos saved.');
        return;
      }
      count += 1;
      setAutoShootCount(count);
      playBeep(960, 0.07, 0.14);
      setFlashBlink(true);
      window.setTimeout(() => setFlashBlink(false), 140);
      const res = await captureCurrentPhoto(false);
      if (res) {
        const snap: SnapItem = {
          id: `auto-${Date.now()}-${count}`,
          kind: 'photo',
          url: res.composedUrl,
          rawUrl: res.rawUrl,
          createdAt: Date.now(),
          label: `Auto ${count}/${total}`,
        };
        setSnaps((prev) => [snap, ...prev]);
      }
      if (count < total) {
        autoShootTimerRef.current = window.setTimeout(() => {
          void shootCycle();
        }, 1800);
      } else {
        autoShootTimerRef.current = window.setTimeout(() => {
          stopAutoShoot();
          showToast(isUr ? 'آٹو فوٹو مکمل! 5 فوٹوز گیلری میں محفوظ ہیں۔' : 'Auto-Shoot done! 5 photos saved.');
        }, 350);
      }
    };

    void shootCycle();
  };

  const handleBurstSnap = () => {
    if (bursting || countdown !== null || autoShooting || (!cameraActive && !streamRef.current)) return;
    setBursting(true);
    let shots = 0;
    const shootNext = async () => {
      shots += 1;
      playBeep(1240, 0.05, 0.12);
      setFlashBlink(true);
      window.setTimeout(() => setFlashBlink(false), 110);
      const res = await captureCurrentPhoto(false);
      if (res) {
        const snap: SnapItem = {
          id: `burst-${Date.now()}-${shots}`,
          kind: 'photo',
          url: res.composedUrl,
          rawUrl: res.rawUrl,
          createdAt: Date.now(),
          label: `Burst ${shots}/3`,
        };
        setSnaps((prev) => [snap, ...prev]);
      }
      if (shots < 3) {
        burstTimerRef.current = window.setTimeout(() => void shootNext(), 280);
      } else {
        setBursting(false);
        showToast(isUr ? '3 برسٹ فوٹوز گیلری میں محفوظ ہو گئیں!' : '3 Burst snaps saved!');
      }
    };
    void shootNext();
  };

  // Feature #2: One-Tap Auto-Enhance (HD Studio Look)
  const applyAutoEnhance = () => {
    setBrightness(108);
    setContrast(118);
    setSaturation(124);
    setWarmth(8);
    setSharpenLevel(1.0);
    setBeautyMode(true);
    showToast(isUr ? 'آٹو HD بیوٹی لگ گیا!' : 'Auto HD Enhance applied!');
  };

  const toggleRecording = async () => {
    if (recording) {
      try {
        if (mediaRecRef.current && mediaRecRef.current.state === 'recording') {
          try {
            mediaRecRef.current.requestData?.();
          } catch {
            // ignore
          }
          mediaRecRef.current.stop();
        }
      } catch {
        // ignore
      }
      if (extraAudioStreamRef.current) {
        extraAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        extraAudioStreamRef.current = null;
      }
      setRecording(false);
      return;
    }

    const vid = await ensureLiveVideoFrame();
    if (!vid || typeof MediaRecorder === 'undefined') {
      setError(
        isUr
          ? 'ویڈیو ریکارڈنگ کے لیے پہلے لائیو کیمرہ چلائیں (اگر براؤزر اجازت نہ دے تو الگ ٹیب میں کھولیں)۔'
          : 'Start the live camera first to record video (or open in a full browser tab).'
      );
      return;
    }

    try {
      let recordStream: MediaStream | null = null;
      let active = true;
      let recRafId = 0;

      // Primary path: composite live effects/stickers/captions onto canvas stream
      try {
        const recCanvas = document.createElement('canvas');
        recCanvas.width = canvasDims.w;
        recCanvas.height = canvasDims.h;
        const rctx = recCanvas.getContext('2d');
        if (rctx && typeof recCanvas.captureStream === 'function') {
          const drawRecFrame = () => {
            if (!active) return;
            drawBaseMediaToCtx(rctx, vid, recCanvas.width, recCanvas.height, false, false);
            drawDecorations(rctx, recCanvas.width, recCanvas.height, false);
            recRafId = requestAnimationFrame(drawRecFrame);
          };
          drawRecFrame();
          recordStream = recCanvas.captureStream(24);
        }
      } catch {
        recordStream = null;
      }

      // Bulletproof fallback: record direct hardware camera stream (works on Safari/iOS & all WebViews)
      if (!recordStream && streamRef.current) {
        recordStream = new MediaStream(streamRef.current.getVideoTracks());
      }
      if (!recordStream) {
        setError(isUr ? 'ویڈیو اسٹریم دستیاب نہیں۔' : 'Video stream is not available.');
        return;
      }

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          extraAudioStreamRef.current = audioStream;
          const aTrack = audioStream.getAudioTracks()[0];
          if (aTrack) recordStream.addTrack(aTrack);
        } catch {
          // Silent video fallback if microphone denied
        }
      }

      const candidates = [
        'video/mp4',
        'video/webm;codecs=vp8',
        'video/webm;codecs=vp9',
        'video/webm',
      ];
      const mimeType =
        candidates.find((m) => {
          try {
            return MediaRecorder.isTypeSupported?.(m);
          } catch {
            return false;
          }
        }) || '';

      const rec = mimeType
        ? new MediaRecorder(recordStream, { mimeType })
        : new MediaRecorder(recordStream);

      recChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onerror = () => {
        active = false;
        if (recRafId) cancelAnimationFrame(recRafId);
        setRecording(false);
        setError(isUr ? 'ویڈیو ریکارڈنگ کے دوران خرابی آئی۔' : 'Recording error occurred.');
      };
      rec.onstop = () => {
        active = false;
        if (recRafId) cancelAnimationFrame(recRafId);
        if (recChunksRef.current.length === 0) {
          setError(
            isUr
              ? 'ویڈیو خالی بنی — کم از کم 1-2 سیکنڈ ریکارڈ کر کے روکیں۔'
              : 'Video clip was empty — please record for at least 1–2 seconds.'
          );
          return;
        }
        const blobType = mimeType || rec.mimeType || 'video/webm';
        const blob = new Blob(recChunksRef.current, { type: blobType });
        const url = URL.createObjectURL(blob);
        videoBlobUrlsRef.current.add(url);
        const snap: SnapItem = {
          id: `vid-${Date.now()}`,
          kind: 'video',
          url,
          createdAt: Date.now(),
          label: `Video • ${aspectRatio}`,
        };
        setSnaps((prev) => [snap, ...prev]);
        setPreviewSnap(snap);
        showToast(isUr ? 'ویڈیو محفوظ ہو گئی!' : 'Video recorded!');
      };

      mediaRecRef.current = rec;
      rec.start(250);
      setRecording(true);
    } catch {
      setError(
        isUr
          ? 'اس براؤزر میں ویڈیو ریکارڈنگ شروع نہ ہو سکی۔ الگ کروم/سفاری ٹیب میں آزمائیں۔'
          : 'Could not start video recording here. Try opening in Chrome/Safari.'
      );
    }
  };

  // Optional Gallery picker ONLY (never opens external camera app!)
  const handlePickGalleryPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      loadImageAsync(dataUrl)
        .then((img) => {
          setEditorSourceImg(img);
          setEditorRawDataUrl(dataUrl);
          setRotateDeg(0);
          setFlipH(false);
          setFlipV(false);
          setZoom(1);
          setCompareOriginal(false);
          setStudioMode('editor');
          setEditorTab('lenses');
          setError(null);
        })
        .catch(() => setError(isUr ? 'تصویر لوڈ نہ ہو سکی۔' : 'Could not load image.'));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveEditedSnap = async () => {
    const res = await captureCurrentPhoto(false);
    if (!res) {
      setError(isUr ? 'تصویر محفوظ نہ ہو سکی۔' : 'Could not export image.');
      return;
    }
    const lensName = ALL_CAMERA_LENSES.find((l) => l.id === activeLens);
    const snap: SnapItem = {
      id: `edit-${Date.now()}`,
      kind: 'photo',
      url: res.composedUrl,
      rawUrl: editorRawDataUrl || res.rawUrl,
      createdAt: Date.now(),
      label: `${isUr ? 'ایڈٹ شدہ' : 'Edited'} • ${isUr ? lensName?.ur || activeLens : lensName?.en || activeLens}`,
    };
    setSnaps((prev) => [snap, ...prev]);
    setPreviewSnap(snap);
    showToast(isUr ? 'ایڈٹ شدہ فوٹو محفوظ ہو گئی!' : 'Edited photo saved!');
  };

  const handleDownloadCurrent = async () => {
    const res = await captureCurrentPhoto(false);
    if (!res) return;
    const a = document.createElement('a');
    a.href = res.composedUrl;
    a.download = `hassan-snap-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(isUr ? 'فوٹو ڈاؤن لوڈ ہو گئی!' : 'Photo downloaded!');
  };

  const handleBackToLiveCamera = () => {
    setStudioMode('camera');
    setSelectedUid(null);
    setCompareOriginal(false);
    setZoom(1);
    if (!cameraActive) {
      void startCamera(facingMode);
    }
  };

  const handleOpenSnapInEditor = (snap: SnapItem) => {
    if (snap.kind !== 'photo') return;
    const src = snap.rawUrl || snap.url;
    loadImageAsync(src)
      .then((img) => {
        setEditorSourceImg(img);
        setEditorRawDataUrl(src);
        setRotateDeg(0);
        setFlipH(false);
        setFlipV(false);
        setZoom(1);
        setCompareOriginal(false);
        setPreviewSnap(null);
        setGalleryOpen(false);
        setStudioMode('editor');
        setEditorTab('lenses');
      })
      .catch(() => {});
  };

  const handleSaveToVault = async (url: string, label: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setSavingVault(true);
    try {
      await apiRequest('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          toolId: 'vault-image',
          toolName: isUr ? 'سنیپ کیمرہ' : 'Snap Camera',
          title: `Snap (${label})`,
          prompt: captionText || activeLens,
          content: url,
        }),
      });
      showToast(isUr ? 'تصویر آپ کے والٹ میں محفوظ ہو گئی!' : 'Snap saved to your Vault!');
    } catch {
      setError(isUr ? 'محفوظ کرنے میں مسئلہ پیش آیا۔' : 'Could not save snap.');
    } finally {
      setSavingVault(false);
    }
  };

  // Pointer interactions: Draw / Drag Caption / Drag Sticker / Focus Ring / Double-Tap Flip
  const getNorm = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      ny: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Ensure video playback starts/resumes on first gesture in mobile WebViews
    if (studioMode === 'camera' && videoRef.current?.paused && streamRef.current) {
      videoRef.current.play().catch(() => {});
    }

    const { nx, ny } = getNorm(e);

    if (isDrawingActive) {
      const stroke: DoodleStroke = { color: drawColor, width: drawSize, points: [{ x: nx, y: ny }] };
      activeStrokeRef.current = stroke;
      setStrokes((prev) => [...prev, stroke]);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (captionText.trim() && Math.abs(ny - captionY) < 0.065) {
      draggingCaptionRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    for (let i = stickers.length - 1; i >= 0; i--) {
      const st = stickers[i];
      if (Math.hypot(nx - st.x, ny - st.y) <= Math.max(0.08, 0.12 * st.scale)) {
        setSelectedUid(st.uid);
        draggingStickerRef.current = { uid: st.uid, offsetX: nx - st.x, offsetY: ny - st.y };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    setSelectedUid(null);

    if (studioMode === 'camera') {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        const next = facingMode === 'user' ? 'environment' : 'user';
        setFacingMode(next);
        void startCamera(next);
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;
      setFocusRing({ x: nx * 100, y: ny * 100, key: now });
      window.setTimeout(() => {
        setFocusRing((curr) => (curr?.key === now ? null : curr));
      }, 900);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { nx, ny } = getNorm(e);
    if (activeStrokeRef.current) {
      activeStrokeRef.current.points.push({ x: nx, y: ny });
      setStrokes((prev) => [...prev.slice(0, -1), { ...activeStrokeRef.current! }]);
      return;
    }
    if (draggingCaptionRef.current) {
      setCaptionY(Math.max(0.08, Math.min(0.92, ny)));
      return;
    }
    const drag = draggingStickerRef.current;
    if (drag) {
      setStickers((prev) =>
        prev.map((st) =>
          st.uid === drag.uid
            ? {
                ...st,
                x: Math.max(0.04, Math.min(0.96, nx - drag.offsetX)),
                y: Math.max(0.04, Math.min(0.96, ny - drag.offsetY)),
              }
            : st
        )
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activeStrokeRef.current = null;
    draggingCaptionRef.current = false;
    draggingStickerRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const addSticker = (def: CameraStickerDef) => {
    const uid = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let y = 0.5;
    if (def.category === 'hair' || def.value.startsWith('bald-') || def.value === 'head-bandage') {
      y = 0.28;
    } else if (def.category === 'glasses') {
      y = 0.44;
    } else if (def.category === 'beard') {
      y = 0.62;
    }
    setStickers((prev) => [
      ...prev,
      {
        uid,
        def,
        x: 0.5 + (Math.random() - 0.5) * 0.06,
        y,
        scale: def.defaultScale || 1,
        rotation: 0,
        flipX: false,
      },
    ]);
    setSelectedUid(uid);
  };

  const duplicateSelectedSticker = () => {
    if (!selectedSticker) return;
    const uid = `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setStickers((prev) => [
      ...prev,
      {
        ...selectedSticker,
        uid,
        x: Math.min(0.92, selectedSticker.x + 0.06),
        y: Math.min(0.92, selectedSticker.y + 0.06),
      },
    ]);
    setSelectedUid(uid);
  };

  const resetAllAdjustments = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setWarmth(0);
    setHueShift(0);
    setBlurAmt(0);
    setVignette(0);
    setSharpenLevel(0.45);
    setBeautyMode(false);
    setRotateDeg(0);
    setFlipH(false);
    setFlipV(false);
    setZoom(1);
    setActiveLens('normal');
  };

  const handleDeleteSnap = (id: string) => {
    setSnaps((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target && target.kind === 'video') {
        URL.revokeObjectURL(target.url);
        videoBlobUrlsRef.current.delete(target.url);
      }
      return prev.filter((s) => s.id !== id);
    });
    if (previewSnap?.id === id) setPreviewSnap(null);
  };

  const visibleLenses = useMemo(
    () => ALL_CAMERA_LENSES.filter((l) => l.category === lensTab),
    [lensTab]
  );

  const filteredStickers = useMemo(() => {
    const q = stickerSearch.trim().toLowerCase();
    return CAMERA_STICKERS.filter((s) => {
      if (stickerCategory !== 'all' && s.category !== stickerCategory) return false;
      if (!q) return true;
      return s.label.toLowerCase().includes(q) || s.labelUr.toLowerCase().includes(q);
    });
  }, [stickerCategory, stickerSearch]);

  const latestSnap = snaps[0] || null;

  // CSS transform applied directly onto the visible hardware <video> for crisp zero-lag zoom/mirror!
  const videoTransform = useMemo(() => {
    const digitalZoom = hwZoomRange ? Math.max(1, zoom / hwZoomRange.max) : zoom;
    const sx = mirrorPreview ? -digitalZoom : digitalZoom;
    return `scale(${sx}, ${digitalZoom})`;
  }, [hwZoomRange, mirrorPreview, zoom]);

  return (
    <div className="h-full overflow-y-auto bg-black text-white">
      {/* Gallery photo picker ONLY — never triggers external native mobile camera */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handlePickGalleryPhoto}
        className="hidden"
      />

      <div className="max-w-3xl mx-auto p-2 sm:p-3 flex flex-col gap-2.5 min-h-full">
        {/* TOP HEADER BAR */}
        <div className="flex items-center justify-between gap-2 px-1">
          {studioMode === 'editor' ? (
            <button
              type="button"
              onClick={handleBackToLiveCamera}
              className="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isUr ? 'واپس کیمرہ' : 'Back'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-yellow-400 text-slate-950 text-xs font-extrabold tracking-tight">
                {isUr ? 'سنیپ کیمرہ لائیو' : 'SNAP CAMERA'}
              </span>
              {videoReady && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE
                </span>
              )}
            </div>
          )}

          {studioMode === 'editor' ? (
            <div className="flex items-center gap-1.5">
              {/* Feature #2: Hold to compare Original vs Edited */}
              <button
                type="button"
                onPointerDown={() => setCompareOriginal(true)}
                onPointerUp={() => setCompareOriginal(false)}
                onPointerLeave={() => setCompareOriginal(false)}
                onPointerCancel={() => setCompareOriginal(false)}
                className="px-2.5 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer select-none"
                title={isUr ? 'اصل تصویر دیکھنے کے لیے دبائے رکھیں' : 'Hold to compare original'}
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isUr ? 'اصل' : 'Before'}</span>
              </button>
              <button
                type="button"
                onClick={applyAutoEnhance}
                className="px-2.5 py-1.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                title={isUr ? 'ایک کلک HD بیوٹی' : 'Auto HD Enhance'}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isUr ? 'HD آٹو' : 'Auto HD'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEditedSnap()}
                className="px-3 py-1.5 rounded-full bg-yellow-400 hover:bg-yellow-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isUr ? 'سیو' : 'Save'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadCurrent()}
                className="px-3 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              {/* Feature #3: One-tap YouTube / Shorts / Post / DP framing */}
              <div className="hidden sm:flex items-center gap-1 bg-slate-900 rounded-full p-0.5 border border-slate-800">
                {(['4:5', '9:16', '16:9', '1:1'] as AspectRatioId[]).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setAspectRatio(ar)}
                    className={`px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                      aspectRatio === ar ? 'bg-yellow-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {isUr ? ASPECT_PRESETS[ar].tagUr : ASPECT_PRESETS[ar].tagEn}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                disabled={cameraLoading}
                className="px-2.5 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-yellow-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                {cameraLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{isUr ? 'ریفریش' : 'Retry'}</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{isUr ? 'گیلری' : 'Gallery'}</span>
              </button>
            </div>
          )}
        </div>

        {(error || notice) && (
          <div
            className={`px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 ${
              error
                ? 'bg-rose-500/15 border border-rose-500/40 text-rose-200'
                : 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-200'
            }`}
          >
            <span>{error || notice}</span>
            {error && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  void startCamera(facingMode);
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0 cursor-pointer"
              >
                {isUr ? 'دوبارہ' : 'Retry'}
              </button>
            )}
          </div>
        )}

        {/* MAIN VIEWFINDER — HARDWARE <video> VISIBLE AT 60FPS + TRANSPARENT DECORATION <canvas> */}
        <div
          style={{ aspectRatio: `${canvasDims.w} / ${canvasDims.h}` }}
          className="relative rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl mx-auto w-full max-w-[540px] max-h-[65vh]"
        >
          {/* Real visible live <video> element so mobile Chrome/Safari/WebView NEVER stall video frames */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedData={() => setVideoReady(true)}
            onPlaying={() => setVideoReady(true)}
            style={{
              filter: liveCssFilter || undefined,
              transform: videoTransform,
            }}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
              studioMode === 'camera' && cameraActive && !isWarpLens ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          />

          {/* Overlay Canvas: draws live lenses, stickers, captions, drawings (and full image in editor/warp modes) */}
          <canvas
            ref={overlayCanvasRef}
            width={canvasDims.w}
            height={canvasDims.h}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`absolute inset-0 z-10 w-full h-full object-contain touch-none select-none ${
              isDrawingActive ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
            }`}
          />

          {/* Permission / Loading State Overlay (in-app ONLY) */}
          {studioMode === 'camera' && !cameraActive && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-slate-900/95 via-slate-950/95 to-black/95 gap-3">
              <div className="w-16 h-16 rounded-full bg-yellow-400/15 border-2 border-yellow-400 flex items-center justify-center">
                {cameraLoading ? (
                  <Loader2 className="w-8 h-8 text-yellow-400 animate-spin" />
                ) : (
                  <Camera className="w-8 h-8 text-yellow-400" />
                )}
              </div>
              <h3 className="text-lg font-extrabold text-white">
                {cameraLoading
                  ? isUr
                    ? 'کیمرہ کھل رہا ہے...'
                    : 'Opening Camera...'
                  : isUr
                    ? 'ان-ایپ لائیو کیمرہ'
                    : 'In-App Live Camera'}
              </h3>
              <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                {cameraError ||
                  (isUr
                    ? '"کیمرہ چلائیں" دبا کر Allow کریں — اسی جگہ صاف فوٹو اور ویڈیو بنے گی۔'
                    : 'Tap Start Camera and select Allow to shoot photos & videos right here.')}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={cameraLoading}
                  onClick={() => void startCamera(facingMode)}
                  className="px-5 py-2.5 rounded-full bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-extrabold text-sm shadow-lg inline-flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{isUr ? 'کیمرہ چلائیں' : 'Start Camera'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>{isUr ? 'فوٹو ایڈٹ کریں' : 'Open Photo'}</span>
                </button>
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-full bg-sky-600/90 hover:bg-sky-500 text-white font-semibold text-[11px] inline-flex items-center gap-1.5"
                >
                  <span>{isUr ? 'الگ براؤزر میں کھولیں ↗' : 'Open in Full Tab ↗'}</span>
                </a>
              </div>
            </div>
          )}

          {/* Animated yellow tap-to-focus square */}
          {focusRing && studioMode === 'camera' && (
            <div
              key={focusRing.key}
              style={{ left: `${focusRing.x}%`, top: `${focusRing.y}%` }}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2 w-16 h-16 border-2 border-yellow-400 rounded-lg pointer-events-none animate-ping opacity-80"
            />
          )}

          {/* White Flash Shutter */}
          {flashBlink && <div className="absolute inset-0 z-30 bg-white pointer-events-none" />}

          {/* Countdown overlay */}
          {countdown !== null && (
            <div className="absolute inset-0 z-30 bg-black/45 flex items-center justify-center pointer-events-none">
              <span className="text-8xl font-black text-yellow-300 drop-shadow-2xl">
                {countdown}
              </span>
            </div>
          )}

          {/* Live Status Pills */}
          {recording && (
            <div className="absolute top-3 left-3 z-20 px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg">
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
              <span>REC {recSeconds}s</span>
            </div>
          )}
          {autoShooting && (
            <div className="absolute top-3 left-3 z-20 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-extrabold shadow-lg inline-flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5 animate-spin" />
              <span>{isUr ? `آٹو شوٹ ${autoShootCount}/5` : `AUTO ${autoShootCount}/5`}</span>
            </div>
          )}
          {bursting && (
            <div className="absolute top-3 left-3 z-20 px-3 py-1 rounded-full bg-yellow-400 text-slate-950 text-xs font-extrabold shadow-lg">
              {isUr ? 'برسٹ 3x...' : 'BURST 3x...'}
            </div>
          )}
          {studioMode === 'editor' && (
            <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur border border-white/15 text-yellow-300 text-[11px] font-bold">
              {compareOriginal
                ? isUr
                  ? 'اصل فوٹو (Original)'
                  : 'ORIGINAL'
                : isUr
                  ? 'ایڈیٹ شدہ (Edited)'
                  : 'EDITOR'}
            </div>
          )}
          {studioMode === 'camera' && zoom > 1.05 && (
            <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/65 text-yellow-300 text-xs font-mono font-bold">
              {zoom.toFixed(zoom < 10 ? 1 : 0)}x
            </div>
          )}

          {/* LIVE CAMERA RIGHT-SIDE ACTION RAIL */}
          {studioMode === 'camera' && (
            <div className="absolute top-3 right-2.5 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'user' ? 'environment' : 'user';
                  setFacingMode(next);
                  void startCamera(next);
                }}
                className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur text-white flex items-center justify-center cursor-pointer"
                title={isUr ? 'فرنٹ / بیک بدلیں' : 'Flip Camera'}
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setBeautyMode((v) => !v)}
                className={`w-9 h-9 rounded-full backdrop-blur flex items-center justify-center cursor-pointer ${
                  beautyMode ? 'bg-pink-500 text-white' : 'bg-black/55 text-white'
                }`}
                title={isUr ? 'بیوٹی گلو' : 'Beauty Glow'}
              >
                <Wand2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (torchSupported) void toggleTorch();
                  else setScreenFlash((v) => !v);
                }}
                className={`w-9 h-9 rounded-full backdrop-blur flex items-center justify-center cursor-pointer ${
                  torchOn || screenFlash ? 'bg-yellow-400 text-slate-950' : 'bg-black/55 text-white'
                }`}
                title={isUr ? 'فلیش' : 'Flash'}
              >
                <Zap className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 5 : t === 5 ? 10 : 0))}
                className={`w-9 h-9 rounded-full backdrop-blur flex flex-col items-center justify-center text-[9px] font-bold cursor-pointer ${
                  timerSec > 0 ? 'bg-sky-500 text-white' : 'bg-black/55 text-white'
                }`}
                title={isUr ? 'ٹائمر' : 'Timer'}
              >
                <Timer className="w-3.5 h-3.5" />
                {timerSec > 0 && <span className="leading-none">{timerSec}s</span>}
              </button>
              <button
                type="button"
                onClick={() => setShowZoomBar((v) => !v)}
                className={`w-9 h-9 rounded-full backdrop-blur flex items-center justify-center cursor-pointer ${
                  showZoomBar || zoom > 1.05 ? 'bg-yellow-400 text-slate-950' : 'bg-black/55 text-white'
                }`}
                title="Zoom"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`w-9 h-9 rounded-full backdrop-blur flex items-center justify-center cursor-pointer ${
                  showGrid ? 'bg-indigo-500 text-white' : 'bg-black/55 text-white'
                }`}
                title="Grid"
              >
                <Grid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowCrosshair((v) => !v)}
                className={`w-9 h-9 rounded-full backdrop-blur flex items-center justify-center cursor-pointer ${
                  showCrosshair ? 'bg-amber-500 text-slate-950' : 'bg-black/55 text-white'
                }`}
                title="Focus"
              >
                <Crosshair className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowDateStamp((v) => !v)}
                className={`w-9 h-9 rounded-full backdrop-blur flex items-center justify-center cursor-pointer ${
                  showDateStamp ? 'bg-yellow-400 text-slate-950' : 'bg-black/55 text-white'
                }`}
                title="Date Stamp"
              >
                <Clock className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* LIVE ZOOM SLIDER */}
          {studioMode === 'camera' && showZoomBar && (
            <div className="absolute inset-x-4 bottom-24 z-30 bg-black/75 backdrop-blur rounded-2xl px-3 py-2 flex flex-col gap-1.5 border border-white/15">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-yellow-300 w-11">
                  {zoom.toFixed(zoom < 10 ? 1 : 0)}x
                </span>
                <input
                  type="range"
                  min={1}
                  max={100}
                  step={0.5}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-yellow-400"
                />
              </div>
              <div className="flex items-center justify-between gap-1 overflow-x-auto">
                {ZOOM_PRESETS.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoom(z)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                      Math.abs(zoom - z) < 0.5
                        ? 'bg-yellow-400 text-slate-950'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {z}x
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* LIVE CAMERA BOTTOM SHUTTER DOCK (z-30 guaranteed clickable!) */}
          {studioMode === 'camera' && (
            <div className="absolute inset-x-0 bottom-3 z-30 flex items-center justify-center gap-3.5 px-3">
              {/* Gallery Thumbnail */}
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="w-11 h-11 rounded-xl bg-black/65 hover:bg-black/85 backdrop-blur border-2 border-white/40 overflow-hidden flex items-center justify-center cursor-pointer"
                title={isUr ? 'میری فوٹوز' : 'My Snaps'}
              >
                {latestSnap && latestSnap.kind === 'photo' ? (
                  <img src={latestSnap.url} alt="Latest snap" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-xs font-bold text-white">{snaps.length || '🖼️'}</span>
                )}
              </button>

              {/* Feature #1: Auto-Shoot 5x Hands-Free */}
              <button
                type="button"
                onClick={toggleAutoShoot}
                className={`w-10 h-10 rounded-full backdrop-blur border flex flex-col items-center justify-center text-[8px] font-extrabold cursor-pointer ${
                  autoShooting
                    ? 'bg-emerald-500 border-white text-slate-950 animate-pulse'
                    : 'bg-black/65 hover:bg-black/85 border-white/25 text-emerald-300'
                }`}
                title={isUr ? 'آٹو فوٹو (5 تصویریں خودکار)' : 'Auto-Shoot 5 Photos'}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span className="leading-none">AUTO</span>
              </button>

              {/* BIG WHITE SNAPCHAT SHUTTER */}
              <button
                type="button"
                disabled={capturing}
                onClick={handleShutterClick}
                className="w-20 h-20 rounded-full border-[5px] border-white bg-white/15 hover:bg-white/30 active:scale-95 transition flex items-center justify-center shadow-2xl cursor-pointer disabled:opacity-60"
                title={isUr ? 'فوٹو کھینچیں' : 'Snap Photo'}
              >
                <div className="w-14 h-14 rounded-full bg-white flex items-center justify-center">
                  {capturing ? (
                    <Loader2 className="w-6 h-6 text-slate-900 animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6 text-slate-900" />
                  )}
                </div>
              </button>

              {/* Video Record */}
              <button
                type="button"
                onClick={() => void toggleRecording()}
                className={`w-10 h-10 rounded-full backdrop-blur border flex items-center justify-center cursor-pointer ${
                  recording
                    ? 'bg-rose-600 border-white text-white animate-pulse'
                    : 'bg-black/65 hover:bg-black/85 border-white/25 text-rose-400'
                }`}
                title={isUr ? 'ویڈیو ریکارڈ کریں' : 'Record Video'}
              >
                {recording ? <Square className="w-4 h-4 fill-white" /> : <Video className="w-4 h-4" />}
              </button>

              {/* Burst x3 */}
              <button
                type="button"
                disabled={bursting || autoShooting}
                onClick={handleBurstSnap}
                className="w-11 h-11 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur border border-white/25 text-yellow-300 flex flex-col items-center justify-center text-[9px] font-extrabold cursor-pointer disabled:opacity-40"
                title={isUr ? 'برسٹ 3 فوٹوز' : 'Burst 3 Photos'}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="leading-none">3x</span>
              </button>
            </div>
          )}
        </div>

        {/* MOBILE FRAME PRESETS STRIP (YouTube / Shorts / Post / DP) */}
        {studioMode === 'camera' && (
          <div className="flex sm:hidden items-center justify-center gap-1.5 max-w-[540px] mx-auto">
            {(['4:5', '9:16', '16:9', '1:1'] as AspectRatioId[]).map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => setAspectRatio(ar)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                  aspectRatio === ar ? 'bg-yellow-400 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {isUr ? ASPECT_PRESETS[ar].tagUr : ASPECT_PRESETS[ar].tagEn}
              </button>
            ))}
          </div>
        )}

        {/* SELECTED STICKER QUICK BAR */}
        {selectedSticker && (
          <div className="rounded-2xl bg-slate-900 border border-yellow-400/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 max-w-[540px] w-full mx-auto">
            <span className="text-xs font-bold text-yellow-300 truncate max-w-[130px]">
              {isUr ? selectedSticker.def.labelUr : selectedSticker.def.label}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setStickers((prev) =>
                    prev.map((s) =>
                      s.uid === selectedUid ? { ...s, scale: Math.max(0.3, s.scale - 0.15) } : s
                    )
                  )
                }
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0.3}
                max={3.5}
                step={0.05}
                value={selectedSticker.scale}
                onChange={(e) =>
                  setStickers((prev) =>
                    prev.map((s) =>
                      s.uid === selectedUid ? { ...s, scale: Number(e.target.value) } : s
                    )
                  )
                }
                className="w-16 accent-yellow-400"
              />
              <button
                type="button"
                onClick={() =>
                  setStickers((prev) =>
                    prev.map((s) =>
                      s.uid === selectedUid ? { ...s, scale: Math.min(3.5, s.scale + 0.15) } : s
                    )
                  )
                }
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setStickers((prev) =>
                    prev.map((s) =>
                      s.uid === selectedUid ? { ...s, rotation: s.rotation - 15 } : s
                    )
                  )
                }
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setStickers((prev) =>
                    prev.map((s) =>
                      s.uid === selectedUid ? { ...s, rotation: s.rotation + 15 } : s
                    )
                  )
                }
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setStickers((prev) =>
                    prev.map((s) => (s.uid === selectedUid ? { ...s, flipX: !s.flipX } : s))
                  )
                }
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={duplicateSelectedSticker}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setStickers((prev) => prev.filter((s) => s.uid !== selectedUid));
                  setSelectedUid(null);
                }}
                className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* LIVE CAMERA LENS CAROUSEL */}
        {studioMode === 'camera' && (
          <div className="max-w-[540px] w-full mx-auto space-y-2 pb-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                {LENS_TABS.map((tab) => {
                  const count = ALL_CAMERA_LENSES.filter((l) => l.category === tab.id).length;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLensTab(tab.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                        lensTab === tab.id
                          ? 'bg-yellow-400 text-slate-950'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span>{tab.icon}</span>
                      <span>{isUr ? tab.ur : tab.en}</span>
                      <span className="opacity-70">({count})</span>
                    </button>
                  );
                })}
              </div>
              {activeLens !== 'normal' && (
                <button
                  type="button"
                  onClick={() => setActiveLens('normal')}
                  className="text-[11px] text-rose-400 font-semibold cursor-pointer"
                >
                  {isUr ? 'ہٹائیں' : 'Clear'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 overflow-x-auto pb-1 px-1">
              {visibleLenses.map((lens) => {
                const selected = activeLens === lens.id;
                return (
                  <button
                    key={lens.id}
                    type="button"
                    onClick={() => setActiveLens(lens.id)}
                    className="shrink-0 flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <div
                      className={`w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr ${lens.ring} ${
                        selected ? 'ring-3 ring-yellow-300 scale-105' : 'opacity-85 hover:opacity-100'
                      } transition`}
                    >
                      <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-2xl">
                        {lens.icon}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold whitespace-nowrap ${
                        selected ? 'text-yellow-300' : 'text-slate-300'
                      }`}
                    >
                      {isUr ? lens.ur : lens.en}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* BUILT-IN PRO PHOTO EDITOR DOCK */}
        {studioMode === 'editor' && (
          <div className="max-w-[540px] w-full mx-auto rounded-3xl bg-slate-900/95 border border-slate-800 p-3 space-y-3 pb-4">
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: 'lenses', icon: Sparkles, en: 'Filters', ur: 'فلٹرز' },
                  { id: 'adjust', icon: SlidersHorizontal, en: 'Edit', ur: 'ایڈجسٹ' },
                  { id: 'stickers', icon: Smile, en: 'Stickers', ur: 'سٹیکرز' },
                  { id: 'text', icon: Type, en: 'Text', ur: 'ٹیکسٹ' },
                  { id: 'draw', icon: Pencil, en: 'Draw', ur: 'ڈرا' },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = editorTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEditorTab(t.id)}
                    className={`py-2 rounded-2xl flex flex-col items-center gap-0.5 text-[10px] font-bold cursor-pointer transition ${
                      active
                        ? 'bg-yellow-400 text-slate-950'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{isUr ? t.ur : t.en}</span>
                  </button>
                );
              })}
            </div>

            {editorTab === 'lenses' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {LENS_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setLensTab(tab.id)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                          lensTab === tab.id ? 'bg-white text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {tab.icon} {isUr ? tab.ur : tab.en}
                      </button>
                    ))}
                  </div>
                  {activeLens !== 'normal' && (
                    <button
                      type="button"
                      onClick={() => setActiveLens('normal')}
                      className="text-[11px] text-rose-400 font-semibold cursor-pointer"
                    >
                      {isUr ? 'ہٹائیں' : 'Clear'}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {visibleLenses.map((lens) => {
                    const selected = activeLens === lens.id;
                    return (
                      <button
                        key={lens.id}
                        type="button"
                        onClick={() => setActiveLens(lens.id)}
                        className="shrink-0 flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <div
                          className={`w-13 h-13 rounded-full p-0.5 bg-gradient-to-tr ${lens.ring} ${
                            selected ? 'ring-3 ring-yellow-300 scale-105' : 'opacity-85'
                          }`}
                        >
                          <div className="w-12 h-12 rounded-full bg-slate-900 flex items-center justify-center text-xl">
                            {lens.icon}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-semibold whitespace-nowrap ${
                            selected ? 'text-yellow-300' : 'text-slate-300'
                          }`}
                        >
                          {isUr ? lens.ur : lens.en}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {editorTab === 'adjust' && (
              <div className="space-y-2.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {(['4:5', '9:16', '16:9', '1:1'] as AspectRatioId[]).map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setAspectRatio(ar)}
                        className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                          aspectRatio === ar ? 'bg-sky-500 text-white' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {isUr ? ASPECT_PRESETS[ar].tagUr : ASPECT_PRESETS[ar].tagEn}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setBeautyMode((v) => !v)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        beautyMode ? 'bg-pink-500 text-white' : 'bg-slate-800 text-white'
                      }`}
                      title={isUr ? 'بیوٹی گلو' : 'Beauty Glow'}
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateDeg((d) => ((d + 90) % 360) as 0 | 90 | 180 | 270)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipH((v) => !v)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        flipH ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-white'
                      }`}
                    >
                      <FlipHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipV((v) => !v)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        flipV ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-white'
                      }`}
                    >
                      <FlipVertical className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDateStamp((v) => !v)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        showDateStamp ? 'bg-yellow-400 text-slate-950' : 'bg-slate-800 text-white'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                  <label className="flex items-center gap-2">
                    <Sun className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                    <span className="w-16 text-slate-300">{isUr ? 'روشنی' : 'Bright'}</span>
                    <input type="range" min={50} max={170} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="flex-1 accent-yellow-400" />
                    <span className="w-8 text-right text-slate-400">{brightness}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-20 text-slate-300">{isUr ? 'کنٹراسٹ' : 'Contrast'}</span>
                    <input type="range" min={50} max={180} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="flex-1 accent-sky-400" />
                    <span className="w-8 text-right text-slate-400">{contrast}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-20 text-slate-300">{isUr ? 'رنگ' : 'Saturate'}</span>
                    <input type="range" min={0} max={220} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="flex-1 accent-pink-400" />
                    <span className="w-8 text-right text-slate-400">{saturation}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-20 text-slate-300">{isUr ? 'گرمائش' : 'Warmth'}</span>
                    <input type="range" min={0} max={100} value={warmth} onChange={(e) => setWarmth(Number(e.target.value))} className="flex-1 accent-amber-400" />
                    <span className="w-8 text-right text-slate-400">{warmth}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-20 text-slate-300">{isUr ? 'ہیو' : 'Hue'}</span>
                    <input type="range" min={-180} max={180} value={hueShift} onChange={(e) => setHueShift(Number(e.target.value))} className="flex-1 accent-purple-400" />
                    <span className="w-8 text-right text-slate-400">{hueShift}°</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-20 text-slate-300">{isUr ? 'بلر' : 'Blur'}</span>
                    <input type="range" min={0} max={12} step={0.5} value={blurAmt} onChange={(e) => setBlurAmt(Number(e.target.value))} className="flex-1 accent-cyan-400" />
                    <span className="w-8 text-right text-slate-400">{blurAmt}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-20 text-slate-300">{isUr ? 'وینیٹ' : 'Vignette'}</span>
                    <input type="range" min={0} max={100} value={vignette} onChange={(e) => setVignette(Number(e.target.value))} className="flex-1 accent-indigo-400" />
                    <span className="w-8 text-right text-slate-400">{vignette}</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-20 text-slate-300">{isUr ? 'HD شارپن' : 'Sharpen'}</span>
                    <input type="range" min={0} max={2} step={0.1} value={sharpenLevel} onChange={(e) => setSharpenLevel(Number(e.target.value))} className="flex-1 accent-emerald-400" />
                    <span className="w-8 text-right text-slate-400">{sharpenLevel.toFixed(1)}</span>
                  </label>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={applyAutoEnhance}
                    className="px-3 py-1 rounded-lg bg-purple-600 text-white font-bold cursor-pointer"
                  >
                    {isUr ? 'آٹو HD بیوٹی' : 'Auto HD'}
                  </button>
                  <button
                    type="button"
                    onClick={resetAllAdjustments}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                  >
                    {isUr ? 'سب ری سیٹ' : 'Reset'}
                  </button>
                </div>
              </div>
            )}

            {editorTab === 'stickers' && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={stickerSearch}
                  onChange={(e) => setStickerSearch(e.target.value)}
                  placeholder={isUr ? 'سٹیکر تلاش کریں (گنجا، داڑھی، پٹی، تاج...)' : 'Search 220+ stickers...'}
                  className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-white outline-none focus:border-yellow-400"
                />
                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {STICKER_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setStickerCategory(cat.id)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer ${
                        stickerCategory === cat.id ? 'bg-yellow-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {isUr ? cat.ur : cat.en}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-7 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {filteredStickers.map((def) => (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => addSticker(def)}
                      className="flex flex-col items-center justify-center p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 cursor-pointer"
                    >
                      {def.kind === 'custom' ? (
                        <CustomStickerIcon value={def.value} />
                      ) : (
                        <span className="text-xl leading-none">{def.value}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {editorTab === 'text' && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={captionText}
                    onChange={(e) => setCaptionText(e.target.value)}
                    placeholder={isUr ? 'تصویر پر کچھ لکھیں...' : 'Type text on your photo...'}
                    className="flex-1 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-yellow-400"
                  />
                  {captionText && (
                    <button
                      type="button"
                      onClick={() => setCaptionText('')}
                      className="p-2 rounded-xl bg-slate-800 text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {YOUTUBE_CAPTION_PRESETS.map((p) => (
                    <button
                      key={p.en}
                      type="button"
                      onClick={() => {
                        setCaptionText(isUr ? p.ur : p.en);
                        setCaptionStyle(p.style);
                        setCaptionColor(p.color);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-yellow-300 cursor-pointer"
                    >
                      {isUr ? p.ur : p.en}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {CAPTION_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setCaptionStyle(st.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                          captionStyle === st.id ? 'bg-yellow-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {isUr ? st.ur : st.en}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {TEXT_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setCaptionColor(col)}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          captionColor === col ? 'border-yellow-400 scale-110' : 'border-white/40'
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {editorTab === 'draw' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {DOODLE_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setDrawColor(col)}
                        className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                          drawColor === col ? 'border-yellow-300 scale-110' : 'border-white/40'
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={strokes.length === 0}
                      onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>{isUr ? 'واپس' : 'Undo'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={strokes.length === 0}
                      onClick={() => setStrokes([])}
                      className="px-2.5 py-1 rounded-lg bg-rose-600/80 text-white text-xs disabled:opacity-40 cursor-pointer"
                    >
                      {isUr ? 'صاف' : 'Clear'}
                    </button>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-[11px]">
                  <span className="text-slate-300">{isUr ? 'برش سائز' : 'Brush'}</span>
                  <input
                    type="range"
                    min={2}
                    max={26}
                    value={drawSize}
                    onChange={(e) => setDrawSize(Number(e.target.value))}
                    className="flex-1 accent-yellow-400"
                  />
                  <span className="w-7 text-right text-slate-400">{drawSize}</span>
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {/* IN-APP GALLERY SHEET */}
      {galleryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setGalleryOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-3xl max-h-[80vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <span className="font-bold text-sm">
                {isUr ? `میری سنیپس (${snaps.length})` : `My Snaps (${snaps.length})`}
              </span>
              <div className="flex items-center gap-2">
                {snaps.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      snaps.forEach((s) => {
                        if (s.kind === 'video') URL.revokeObjectURL(s.url);
                      });
                      videoBlobUrlsRef.current.clear();
                      setSnaps([]);
                    }}
                    className="text-xs text-rose-400 cursor-pointer"
                  >
                    {isUr ? 'سب صاف' : 'Clear'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGalleryOpen(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            {snaps.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                {isUr ? 'ابھی تک کوئی فوٹو یا ویڈیو نہیں کھینچی گئی۔' : 'No snaps captured yet.'}
              </div>
            ) : (
              <div className="p-3 grid grid-cols-3 gap-2 overflow-y-auto">
                {snaps.map((snap) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => {
                      setGalleryOpen(false);
                      setPreviewSnap(snap);
                    }}
                    className="relative aspect-[4/5] rounded-xl overflow-hidden border border-slate-700 hover:border-yellow-400 bg-slate-950 cursor-pointer"
                  >
                    {snap.kind === 'photo' ? (
                      <img src={snap.url} alt={snap.label} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-rose-950/50 text-rose-300">
                        <Video className="w-6 h-6" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FULLSCREEN SNAP PREVIEW MODAL */}
      {previewSnap && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur flex flex-col items-center justify-center p-4"
          onClick={() => setPreviewSnap(null)}
        >
          <div
            className="w-full max-w-lg flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-xs text-slate-300">
              <span className="font-bold">{previewSnap.label}</span>
              <button
                type="button"
                onClick={() => setPreviewSnap(null)}
                className="p-1.5 rounded-full bg-slate-800 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewSnap.kind === 'photo' ? (
              <img
                src={previewSnap.url}
                alt={previewSnap.label}
                className="w-full max-h-[68vh] object-contain rounded-2xl border border-slate-700 shadow-2xl"
              />
            ) : (
              <video
                src={previewSnap.url}
                controls
                autoPlay
                className="w-full max-h-[68vh] rounded-2xl border border-slate-700 shadow-2xl"
              />
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <a
                href={previewSnap.url}
                download={`hassan-snap-${Date.now()}.${previewSnap.kind === 'photo' ? 'jpg' : 'webm'}`}
                className="px-4 py-2 rounded-full bg-yellow-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{isUr ? 'ڈاؤن لوڈ' : 'Download'}</span>
              </a>
              {previewSnap.kind === 'photo' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenSnapInEditor(previewSnap)}
                    className="px-4 py-2 rounded-full bg-sky-600 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{isUr ? 'ایڈٹ کریں' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingVault}
                    onClick={() => void handleSaveToVault(previewSnap.url, previewSnap.label)}
                    className="px-4 py-2 rounded-full bg-emerald-600 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {savingVault ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{isUr ? 'والٹ' : 'Vault'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => handleDeleteSnap(previewSnap.id)}
                className="px-3 py-2 rounded-full bg-rose-600/80 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isUr ? 'حذف' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
