import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Film,
  FolderPlus,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  Volume2,
} from 'lucide-react';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { apiRequest } from '../lib/api';
import { drawTalkingAvatar, type AvatarMode } from '../lib/talkingAvatarRenderer';
import type { SavedVideoProject } from '../lib/videoProjectsStore';
import type { Language, UserProfile } from '../types/hassan';

export interface EditorScene {
  id: string;
  title: string;
  caption: string;
  durationSec: number;
  mediaType: 'theme' | 'image' | 'video';
  mediaUrl?: string;
  visualStyle?: 'human-realistic' | 'cartoon' | 'anime';
  theme: 'indigo' | 'emerald' | 'amber' | 'crimson' | 'obsidian';
  motion: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'kinetic-action' | 'none';
  transition: 'crossfade' | 'cut';
  brightness: number;
  contrast: number;
  saturation: number;
  voiceoverUrl?: string;
  subtitleBeats?: Array<{
    text: string;
    startSec: number;
    endSec: number;
    imageUrl?: string;
    cameraMotion?: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'kinetic-action';
    actionDescription?: string;
    speakerName?: string;
    speakerRole?: string;
    speakerVoice?: string;
  }>;
  characterName?: string;
  actorRole?: string;
}

interface VideoEditorStudioProps {
  language: Language;
  videoLanguage?: Language;
  user: UserProfile | null;
  projectTitle?: string;
  initialScenes?: EditorScene[];
  initialMasterVoiceoverUrl?: string | null;
  initialVoice?: string;
  initialAspectRatio?: '16:9' | '9:16' | '1:1';
  availableProjects?: SavedVideoProject[];
  autoRenderToken?: number;
  onScenesUpdated?: (scenes: EditorScene[]) => void;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
}

const THEME_PALETTES: Record<EditorScene['theme'], [string, string, string]> = {
  indigo: ['#080B1D', '#1E1B4B', '#4338CA'],
  emerald: ['#041A15', '#064E3B', '#059669'],
  amber: ['#1C1004', '#78350F', '#D97706'],
  crimson: ['#1F0712', '#881337', '#E11D48'],
  obsidian: ['#09090B', '#18181B', '#3F3F46'],
};

const VOICE_OPTIONS = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;

function getDims(ratio: '16:9' | '9:16' | '1:1'): { w: number; h: number } {
  if (ratio === '9:16') return { w: 720, h: 1280 };
  if (ratio === '1:1') return { w: 720, h: 720 };
  return { w: 1280, h: 720 };
}

function formatMMSS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function mapActionCueToMotion(cue: string | undefined, fallback: EditorScene['motion']): EditorScene['motion'] {
  const c = (cue || '').toLowerCase();
  if (c.includes('pan-left')) return 'pan-left';
  if (c.includes('pan-right')) return 'pan-right';
  if (c.includes('zoom-out')) return 'zoom-out';
  if (c.includes('kinetic')) return 'kinetic-action';
  if (c.includes('zoom-in') || c.includes('push')) return 'zoom-in';
  return fallback;
}

interface DecodedStereoPcm {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  durationSec: number;
}

function parseWavDataUrlToStereo(dataUrl: string, targetSampleRate: number): DecodedStereoPcm | null {
  if (!dataUrl || !dataUrl.startsWith('data:audio/')) return null;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const b64 = dataUrl.slice(commaIdx + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.length < 44) return null;

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (riff !== 'RIFF' || wave !== 'WAVE') return null;

    let offset = 12;
    let audioFormat = 1;
    let numChannels = 1;
    let srcSampleRate = 24000;
    let bitsPerSample = 16;
    let dataStart = -1;
    let dataSize = 0;

    while (offset + 8 <= bytes.length) {
      const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
      const sz = view.getUint32(offset + 4, true);
      const bodyStart = offset + 8;
      if (id === 'fmt ' && sz >= 16 && bodyStart + 16 <= bytes.length) {
        audioFormat = view.getUint16(bodyStart, true);
        numChannels = Math.max(1, view.getUint16(bodyStart + 2, true));
        srcSampleRate = Math.max(8000, view.getUint32(bodyStart + 4, true));
        bitsPerSample = view.getUint16(bodyStart + 14, true);
      } else if (id === 'data') {
        dataStart = bodyStart;
        dataSize = Math.min(sz, bytes.length - bodyStart);
        break;
      }
      offset = bodyStart + sz + (sz % 2);
    }

    if (dataStart < 0 || dataSize <= 0) return null;
    if (audioFormat !== 1 && audioFormat !== 3) return null;

    const bytesPerSample = Math.max(1, bitsPerSample >> 3);
    const frameStride = bytesPerSample * numChannels;
    const srcFrames = Math.floor(dataSize / frameStride);
    if (srcFrames <= 0) return null;

    const srcLeft = new Float32Array(srcFrames);
    const srcRight = new Float32Array(srcFrames);
    let peak = 0;

    for (let i = 0; i < srcFrames; i++) {
      const base = dataStart + i * frameStride;
      let l = 0;
      let r = 0;
      if (audioFormat === 3 && bitsPerSample === 32) {
        l = view.getFloat32(base, true);
        r = numChannels > 1 ? view.getFloat32(base + 4, true) : l;
      } else if (bitsPerSample === 16) {
        l = view.getInt16(base, true) / 32768;
        r = numChannels > 1 ? view.getInt16(base + 2, true) / 32768 : l;
      } else if (bitsPerSample === 8) {
        l = (bytes[base] - 128) / 128;
        r = numChannels > 1 ? (bytes[base + 1] - 128) / 128 : l;
      } else {
        return null;
      }
      srcLeft[i] = l;
      srcRight[i] = r;
      const absL = Math.abs(l);
      const absR = Math.abs(r);
      if (absL > peak) peak = absL;
      if (absR > peak) peak = absR;
    }

    // Gentle loudness lift if narration is quiet so video audio sounds clear and balanced
    const boost = peak > 0.01 && peak < 0.72 ? Math.min(2.4, 0.85 / peak) : 1;
    if (boost > 1.05) {
      for (let i = 0; i < srcFrames; i++) {
        srcLeft[i] = Math.max(-0.98, Math.min(0.98, srcLeft[i] * boost));
        srcRight[i] = Math.max(-0.98, Math.min(0.98, srcRight[i] * boost));
      }
    }

    if (srcSampleRate === targetSampleRate) {
      return {
        left: srcLeft,
        right: srcRight,
        sampleRate: targetSampleRate,
        durationSec: srcFrames / targetSampleRate,
      };
    }

    const ratio = srcSampleRate / targetSampleRate;
    const outFrames = Math.max(1, Math.round(srcFrames / ratio));
    const outLeft = new Float32Array(outFrames);
    const outRight = new Float32Array(outFrames);
    for (let i = 0; i < outFrames; i++) {
      const srcPos = i * ratio;
      const idx = Math.floor(srcPos);
      const frac = srcPos - idx;
      const nextIdx = Math.min(srcFrames - 1, idx + 1);
      outLeft[i] = srcLeft[idx] + (srcLeft[nextIdx] - srcLeft[idx]) * frac;
      outRight[i] = srcRight[idx] + (srcRight[nextIdx] - srcRight[idx]) * frac;
    }

    return {
      left: outLeft,
      right: outRight,
      sampleRate: targetSampleRate,
      durationSec: outFrames / targetSampleRate,
    };
  } catch {
    return null;
  }
}

async function decodeAnyAudioToStereo(
  url: string,
  targetSampleRate: number,
  fallbackCtx?: BaseAudioContext | null
): Promise<DecodedStereoPcm | null> {
  if (url.startsWith('data:audio/')) {
    const fast = parseWavDataUrlToStereo(url, targetSampleRate);
    if (fast) return fast;
  }
  try {
    let rawBuf: ArrayBuffer;
    if (url.startsWith('data:')) {
      const comma = url.indexOf(',');
      const b64 = comma >= 0 ? url.slice(comma + 1) : '';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      rawBuf = bytes.buffer.slice(0);
    } else {
      const resp = await fetch(url);
      rawBuf = await resp.arrayBuffer();
    }
    const ctx = fallbackCtx || new OfflineAudioContext(2, targetSampleRate, targetSampleRate);
    const decoded = await ctx.decodeAudioData(rawBuf);
    const leftSrc = decoded.getChannelData(0);
    const rightSrc = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : leftSrc;
    if (decoded.sampleRate === targetSampleRate) {
      return {
        left: new Float32Array(leftSrc),
        right: new Float32Array(rightSrc),
        sampleRate: targetSampleRate,
        durationSec: decoded.duration,
      };
    }
    const ratio = decoded.sampleRate / targetSampleRate;
    const outFrames = Math.max(1, Math.round(leftSrc.length / ratio));
    const outLeft = new Float32Array(outFrames);
    const outRight = new Float32Array(outFrames);
    for (let i = 0; i < outFrames; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const nextIdx = Math.min(leftSrc.length - 1, idx + 1);
      outLeft[i] = leftSrc[idx] + (leftSrc[nextIdx] - leftSrc[idx]) * frac;
      outRight[i] = rightSrc[idx] + (rightSrc[nextIdx] - rightSrc[idx]) * frac;
    }
    return {
      left: outLeft,
      right: outRight,
      sampleRate: targetSampleRate,
      durationSec: outFrames / targetSampleRate,
    };
  } catch {
    return null;
  }
}

function makeDefaultScenes(isUr: boolean): EditorScene[] {
  return [
    {
      id: 'scene-1',
      title: isUr ? 'سین 1 · تعارف' : 'Scene 1 · Opening Hook',
      caption: isUr
        ? 'HASSAN AI ویڈیو اسٹوڈیو میں خوش آمدید — ریل انسانی اور 3D کارٹون ویڈیوز بنائیں۔'
        : 'Welcome to HASSAN AI Flow Studio — create photorealistic human and 3D cartoon videos.',
      durationSec: 6,
      mediaType: 'theme',
      theme: 'indigo',
      motion: 'zoom-in',
      transition: 'crossfade',
      brightness: 100,
      contrast: 105,
      saturation: 110,
    },
    {
      id: 'scene-2',
      title: isUr ? 'سین 2 · مرکزی منظر' : 'Scene 2 · Core Story',
      caption: isUr
        ? 'اوپر نیا پرامپٹ لکھیں یا بائیں جانب AI سے کسی بھی سین کا منظر اور تصویر بدلیں۔'
        : 'Write a story prompt to auto-generate real human or 3D cartoon scenes with voiceover.',
      durationSec: 6,
      mediaType: 'theme',
      theme: 'emerald',
      motion: 'pan-left',
      transition: 'crossfade',
      brightness: 100,
      contrast: 105,
      saturation: 110,
    },
    {
      id: 'scene-3',
      title: isUr ? 'سین 3 · اختتامیہ' : 'Scene 3 · Closing Scene',
      caption: isUr
        ? 'مکمل MP4 ویڈیو آواز اور صاف مناظر کے ساتھ ڈاؤن لوڈ کریں۔'
        : 'Export your finished MP4 video with crisp cinema motion and AI voiceover.',
      durationSec: 6,
      mediaType: 'theme',
      theme: 'amber',
      motion: 'zoom-out',
      transition: 'crossfade',
      brightness: 100,
      contrast: 105,
      saturation: 110,
    },
  ];
}

export const VideoEditorStudio: React.FC<VideoEditorStudioProps> = ({
  language,
  videoLanguage,
  user,
  projectTitle,
  initialScenes,
  initialMasterVoiceoverUrl,
  initialVoice,
  initialAspectRatio,
  availableProjects = [],
  autoRenderToken,
  onScenesUpdated,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';
  const activeVideoLanguage: Language = videoLanguage || language;

  const [scenes, setScenes] = useState<EditorScene[]>(() =>
    initialScenes && initialScenes.length > 0 ? initialScenes : makeDefaultScenes(isUr)
  );
  const [selectedSceneId, setSelectedSceneId] = useState<string>(() => scenes[0]?.id || 'scene-1');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>(initialAspectRatio || '16:9');
  const [voice, setVoice] = useState<string>(initialVoice || 'Kore');
  const [mediaLoadTick, setMediaLoadTick] = useState(0);
  const [masterVoiceoverUrl, setMasterVoiceoverUrl] = useState<string | null>(initialMasterVoiceoverUrl || null);
  const [bgMusicUrl, setBgMusicUrl] = useState<string | null>(null);
  const [voiceVolume, setVoiceVolume] = useState(1);
  const [musicVolume, setMusicVolume] = useState(0.22);
  const [captionPos, setCaptionPos] = useState<'bottom' | 'center' | 'top'>('bottom');
  const [captionSize, setCaptionSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [avatarMode, setAvatarMode] = useState<AvatarMode>(() => {
    const firstStyle = initialScenes?.[0]?.visualStyle;
    return firstStyle === 'cartoon' || firstStyle === 'anime' ? 'stage' : 'off';
  });

  // Left-panel tabs: AI Scene Change vs Manual Controls
  const [inspectorTab, setInspectorTab] = useState<'ai-edit' | 'manual' | 'audio'>('ai-edit');
  const [sceneChangePrompt, setSceneChangePrompt] = useState('');
  const [aiEditingScene, setAiEditingScene] = useState(false);

  // Playback & Export state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgressSec, setExportProgressSec] = useState(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [exportedExt, setExportedExt] = useState<'mp4' | 'webm'>('mp4');
  const [exportedHasAudio, setExportedHasAudio] = useState<boolean>(true);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [playerView, setPlayerView] = useState<'canvas' | 'mp4'>('canvas');
  const [voiceLoadingId, setVoiceLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const rasterCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const captionCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const previewRafRef = useRef<number | null>(null);
  const previewCtxRef = useRef<AudioContext | null>(null);
  const previewBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const previewActiveSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const voiceEnvelopeRef = useRef<{ fps: number; levels: Float32Array } | null>(null);
  const exportedBlobRef = useRef<Blob | null>(null);
  const lastAudioSceneRef = useRef<string | null>(null);
  const exportAbortRef = useRef<{ stopEarly: () => void; cancel: () => void } | null>(null);
  const lastAutoTokenRef = useRef<number | undefined>(undefined);

  // Sync incoming storyboard when loaded from Video Studio tab or Projects list
  useEffect(() => {
    if (initialScenes && initialScenes.length > 0) {
      setScenes(initialScenes);
      setSelectedSceneId(initialScenes[0].id);
      setCurrentTimeSec(0);
      setIsPlaying(false);
      setExportedVideoUrl(null);
      setPlayerView('canvas');
      const incomingStyle = initialScenes[0]?.visualStyle;
      setAvatarMode(incomingStyle === 'cartoon' || incomingStyle === 'anime' ? 'stage' : 'off');
    }
  }, [initialScenes]);

  useEffect(() => {
    if (initialMasterVoiceoverUrl !== undefined) {
      setMasterVoiceoverUrl(initialMasterVoiceoverUrl);
    }
  }, [initialMasterVoiceoverUrl]);

  useEffect(() => {
    if (initialVoice) setVoice(initialVoice);
  }, [initialVoice]);

  useEffect(() => {
    if (initialAspectRatio) setAspectRatio(initialAspectRatio);
  }, [initialAspectRatio]);

  const timeline = useMemo(() => {
    let cursor = 0;
    return scenes.map((scene) => {
      const startSec = cursor;
      const dur = Math.max(2, Number(scene.durationSec) || 5);
      cursor += dur;
      return { scene, startSec, endSec: cursor, durationSec: dur };
    });
  }, [scenes]);

  const totalDurationSec = timeline.length > 0 ? timeline[timeline.length - 1].endSec : 0;
  const selectedSceneIndex = Math.max(0, scenes.findIndex((s) => s.id === selectedSceneId));
  const selectedScene = scenes[selectedSceneIndex] || scenes[0];

  // Which scene corresponds to the playhead right now
  const activePlaySceneId = useMemo(() => {
    const clamped = Math.min(Math.max(0, currentTimeSec), Math.max(0.01, totalDurationSec - 0.001));
    const found = timeline.find((item) => clamped >= item.startSec && clamped < item.endSec);
    return found?.scene.id || scenes[0]?.id;
  }, [currentTimeSec, timeline, totalDurationSec, scenes]);

  // Precompute lightweight 20Hz loudness envelope from master WAV so speaking bars react to the REAL voice
  useEffect(() => {
    const url = masterVoiceoverUrl;
    if (!url || !url.startsWith('data:audio/wav')) {
      voiceEnvelopeRef.current = null;
      return;
    }
    try {
      const parsed = parseWavDataUrlToStereo(url, 8000);
      if (!parsed || parsed.left.length < 400) {
        voiceEnvelopeRef.current = null;
        return;
      }
      const fps = 20;
      const win = Math.max(1, Math.floor(parsed.sampleRate / fps));
      const frames = Math.ceil(parsed.left.length / win);
      const levels = new Float32Array(frames);
      let maxRms = 0.01;
      for (let f = 0; f < frames; f++) {
        const start = f * win;
        const end = Math.min(parsed.left.length, start + win);
        let sum = 0;
        for (let i = start; i < end; i++) {
          const s = parsed.left[i];
          sum += s * s;
        }
        const rms = Math.sqrt(sum / Math.max(1, end - start));
        levels[f] = rms;
        if (rms > maxRms) maxRms = rms;
      }
      for (let f = 0; f < frames; f++) {
        levels[f] = Math.min(1, levels[f] / (maxRms * 0.72));
      }
      voiceEnvelopeRef.current = { fps, levels };
    } catch {
      voiceEnvelopeRef.current = null;
    }
  }, [masterVoiceoverUrl]);

  // Preload media elements, pre-rasterize SVGs for fast WebCodecs encoding, and extract speech lip-sync envelopes
  useEffect(() => {
    const cacheRaster = (url: string, img: HTMLImageElement) => {
      try {
        if (!img.naturalWidth || !img.naturalHeight) return;
        const off = document.createElement('canvas');
        off.width = Math.min(1280, Math.max(720, img.naturalWidth));
        off.height = Math.round((off.width * img.naturalHeight) / img.naturalWidth);
        const octx = off.getContext('2d');
        if (octx) {
          octx.drawImage(img, 0, 0, off.width, off.height);
          rasterCacheRef.current.set(url, off);
        }
      } catch {
        // Ignore offscreen cache error
      }
    };

    const queueImage = (url: string | undefined) => {
      if (!url || imageCacheRef.current.has(url)) return;
      const img = new Image();
      if (!url.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        cacheRaster(url, img);
        setMediaLoadTick((v) => v + 1);
      };
      img.src = url;
      imageCacheRef.current.set(url, img);
    };

    scenes.forEach((scene) => {
      if (scene.mediaType === 'image' && scene.mediaUrl) {
        queueImage(scene.mediaUrl);
      }
      if (Array.isArray(scene.subtitleBeats)) {
        scene.subtitleBeats.forEach((beat) => queueImage(beat.imageUrl));
      }
      if (scene.mediaType === 'video' && scene.mediaUrl && !videoCacheRef.current.has(scene.mediaUrl)) {
        const vid = document.createElement('video');
        vid.src = scene.mediaUrl;
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.onloadeddata = () => setMediaLoadTick((v) => v + 1);
        videoCacheRef.current.set(scene.mediaUrl, vid);
      }
    });
  }, [scenes]);

  const drawFrameAt = (timeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas || timeline.length === 0) return;
    const { w, h } = getDims(aspectRatio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const clamped = Math.min(Math.max(0, timeSec), Math.max(0.01, totalDurationSec - 0.001));
    const entryIndex = Math.max(
      0,
      timeline.findIndex((item) => clamped >= item.startSec && clamped < item.endSec)
    );
    const entry = timeline[entryIndex] || timeline[timeline.length - 1];
    const { scene, startSec, durationSec } = entry;
    const localTime = clamped - startSec;
    const progress = Math.min(1, Math.max(0, localTime / durationSec));

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    const isDefaultGrade = scene.brightness === 100 && scene.contrast === 105 && scene.saturation === 110;
    const isMildGrade = scene.brightness === 102 && scene.contrast === 106 && scene.saturation === 112;
    if (!isDefaultGrade && !isMildGrade) {
      ctx.filter = `brightness(${scene.brightness}%) contrast(${scene.contrast}%) saturate(${scene.saturation}%)`;
    }

    // Resolve active narration subtitle beat BEFORE drawing visuals so every beat switches to its own matching character shot!
    const beatsArr = Array.isArray(scene.subtitleBeats) ? scene.subtitleBeats : [];
    let activeCaption = scene.caption;
    let activeBeatIdx = -1;
    let beatLocalTime = localTime;
    let beatDuration = Math.max(1, durationSec);
    if (beatsArr.length > 0) {
      const foundIdx = beatsArr.findIndex((b) => localTime >= b.startSec && localTime <= b.endSec);
      if (foundIdx >= 0) {
        activeBeatIdx = foundIdx;
      } else if (localTime > beatsArr[beatsArr.length - 1].endSec) {
        activeBeatIdx = beatsArr.length - 1;
      } else {
        activeBeatIdx = 0;
      }
      const curBeat = beatsArr[activeBeatIdx];
      activeCaption = curBeat.text;
      beatLocalTime = Math.max(0, localTime - curBeat.startSec);
      beatDuration = Math.max(1, curBeat.endSec - curBeat.startSec);
    }

    const activeBeat = activeBeatIdx >= 0 ? beatsArr[activeBeatIdx] : undefined;
    const prevBeat = activeBeatIdx > 0 ? beatsArr[activeBeatIdx - 1] : undefined;
    const activeVisualUrl = activeBeat?.imageUrl || scene.mediaUrl;
    const prevVisualUrl = prevBeat?.imageUrl || scene.mediaUrl;

    const getSourceForUrl = (url?: string): { src: CanvasImageSource; srcW: number; srcH: number } | null => {
      if (!url) return null;
      const raster = rasterCacheRef.current.get(url);
      if (raster && raster.width > 0 && raster.height > 0) {
        return { src: raster, srcW: raster.width, srcH: raster.height };
      }
      const img = imageCacheRef.current.get(url);
      if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        return { src: img, srcW: img.naturalWidth, srcH: img.naturalHeight };
      }
      return null;
    };

    const envGlobal = voiceEnvelopeRef.current;
    const envGlobalIdx = envGlobal
      ? Math.min(envGlobal.levels.length - 1, Math.max(0, Math.floor(clamped * envGlobal.fps)))
      : -1;
    const liveSpeakAmp =
      isPlaying || isExporting
        ? envGlobal && envGlobalIdx >= 0
          ? envGlobal.levels[envGlobalIdx]
          : 0.35 + 0.35 * Math.abs(Math.sin(clamped * 6.5))
        : 0;

    const drawCinematicShot = (
      source: { src: CanvasImageSource; srcW: number; srcH: number },
      motionMode: EditorScene['motion'],
      shotTime: number,
      shotDur: number,
      alpha: number
    ) => {
      const { src, srcW, srcH } = source;
      const shotProg = Math.min(1, Math.max(0, shotTime / Math.max(1, shotDur)));
      const baseScale = Math.max(w / srcW, h / srcH);
      // Living breathing + REAL voice-loudness pulse so the character visibly leans & speaks with every syllable
      const speakBreath =
        0.008 * Math.sin(clamped * 3.8) +
        0.004 * Math.sin(clamped * 8.1) +
        liveSpeakAmp * 0.024;
      const speakLiftY = -liveSpeakAmp * h * 0.0065;
      let zoom = 1.04 + speakBreath;
      let panX = 0;
      let panY = speakLiftY;
      if (shotDur >= 20) {
        const cycleSec = 10;
        const phase = (shotTime % cycleSec) / cycleSec;
        const cycleIdx = Math.floor(shotTime / cycleSec) % 4;
        const smooth = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
        if (cycleIdx === 0) {
          zoom = 1.04 + 0.1 * smooth + speakBreath;
          panX = Math.sin(phase * Math.PI) * w * 0.028;
          panY = -smooth * h * 0.014 + speakLiftY;
        } else if (cycleIdx === 1) {
          zoom = 1.12 + speakBreath;
          panX = (0.5 - phase) * w * 0.07;
          panY = Math.sin(phase * Math.PI * 2) * h * 0.012 + speakLiftY;
        } else if (cycleIdx === 2) {
          zoom = 1.13 - 0.08 * smooth + speakBreath;
          panX = Math.cos(phase * Math.PI) * w * 0.022;
          panY = smooth * h * 0.012 + speakLiftY;
        } else {
          zoom = 1.1 + speakBreath;
          panX = (phase - 0.5) * w * 0.07;
          panY = -Math.sin(phase * Math.PI) * h * 0.014 + speakLiftY;
        }
      } else if (motionMode === 'zoom-in') {
        zoom = 1.02 + 0.14 * shotProg + speakBreath;
        panY = -shotProg * h * 0.015 + speakLiftY;
      } else if (motionMode === 'zoom-out') {
        zoom = 1.16 - 0.13 * shotProg + speakBreath;
      } else if (motionMode === 'pan-left') {
        zoom = 1.13 + speakBreath;
        panX = (0.5 - shotProg) * w * 0.085;
      } else if (motionMode === 'pan-right') {
        zoom = 1.13 + speakBreath;
        panX = (shotProg - 0.5) * w * 0.085;
      } else if (motionMode === 'kinetic-action') {
        zoom = 1.08 + 0.07 * Math.sin(shotProg * Math.PI) + speakBreath;
        panX = Math.sin(shotProg * Math.PI * 2) * w * 0.03;
        panY = Math.cos(shotProg * Math.PI * 2) * h * 0.018 + speakLiftY;
      }
      const speakTilt = liveSpeakAmp > 0.1 ? Math.sin(clamped * 3.1) * 0.008 * liveSpeakAmp : 0;
      const drawW = srcW * baseScale * zoom;
      const drawH = srcH * baseScale * zoom;
      // Bias vertical framing upward so human/cartoon heads, eyes & caps stay prominently framed
      const cropOffsetY = drawH > h ? (h - drawH) * 0.22 : (h - drawH) / 2;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (Math.abs(speakTilt) > 0.0002) {
        ctx.translate(w / 2, h / 2);
        ctx.rotate(speakTilt);
        ctx.translate(-w / 2, -h / 2);
      }
      ctx.drawImage(src, (w - drawW) / 2 + panX, cropOffsetY + panY, drawW, drawH);
      if (liveSpeakAmp > 0.14) {
        // Subtle warm voice-synced spotlight glow framing the speaking character
        const glow = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.12, w * 0.5, h * 0.42, w * 0.62);
        glow.addColorStop(0, `rgba(255, 240, 200, ${(liveSpeakAmp * 0.09).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    };

    if (scene.mediaType === 'image' && (activeVisualUrl || scene.mediaUrl)) {
      const curSrc = getSourceForUrl(activeVisualUrl) || getSourceForUrl(scene.mediaUrl);
      const prevSrc =
        prevBeat && prevVisualUrl && prevVisualUrl !== activeVisualUrl ? getSourceForUrl(prevVisualUrl) : null;
      const crossfadeDur = 0.65;
      const inTransition = Boolean(prevSrc && activeBeatIdx > 0 && beatLocalTime < crossfadeDur);

      if (curSrc) {
        if (inTransition && prevSrc) {
          const blend = Math.min(1, Math.max(0, beatLocalTime / crossfadeDur));
          const easeOut = 1 - Math.pow(1 - blend, 3);
          const slideDir = activeBeatIdx % 2 === 0 ? 1 : -1;
          ctx.save();
          ctx.translate(-slideDir * w * 0.06 * easeOut, 0);
          drawCinematicShot(prevSrc, prevBeat?.cameraMotion || scene.motion, beatDuration, beatDuration, 1 - blend * 0.4);
          ctx.restore();
          ctx.save();
          ctx.translate(slideDir * w * 0.07 * (1 - easeOut), 0);
          drawCinematicShot(curSrc, activeBeat?.cameraMotion || scene.motion, beatLocalTime, beatDuration, blend);
          ctx.restore();
          if (beatLocalTime < 0.2) {
            const flashAlpha = (1 - beatLocalTime / 0.2) * 0.16;
            ctx.save();
            ctx.fillStyle = `rgba(255, 248, 225, ${flashAlpha.toFixed(3)})`;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
          }
        } else {
          drawCinematicShot(curSrc, activeBeat?.cameraMotion || scene.motion, beatLocalTime, beatDuration, 1);
        }
      } else {
        ctx.fillStyle = '#0B1026';
        ctx.fillRect(0, 0, w, h);
      }
    } else if (scene.mediaType === 'video' && scene.mediaUrl) {
      const vid = videoCacheRef.current.get(scene.mediaUrl);
      if (vid && vid.readyState >= 2) {
        const targetVidTime = vid.duration ? localTime % vid.duration : 0;
        if (Math.abs(vid.currentTime - targetVidTime) > 0.35) {
          vid.currentTime = targetVidTime;
        }
        const scale = Math.max(w / (vid.videoWidth || w), h / (vid.videoHeight || h));
        const drawW = (vid.videoWidth || w) * scale;
        const drawH = (vid.videoHeight || h) * scale;
        ctx.drawImage(vid, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#0B1026';
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      const palette = THEME_PALETTES[scene.theme] || THEME_PALETTES.indigo;
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, palette[0]);
      grad.addColorStop(0.55, palette[1]);
      grad.addColorStop(1, palette[2]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const orbX = w * (0.3 + 0.4 * Math.sin(clamped * 0.45));
      const orbY = h * (0.35 + 0.25 * Math.cos(clamped * 0.35));
      const radial = ctx.createRadialGradient(orbX, orbY, 20, orbX, orbY, Math.max(w, h) * 0.55);
      radial.addColorStop(0, 'rgba(255,255,255,0.16)');
      radial.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    // Subtle Flow cinema optical rim glow (clean framing around real photography & 3D renders)
    if (scene.motion !== 'none') {
      ctx.save();
      const lightX = w * (0.5 + 0.35 * Math.sin(clamped * 0.32));
      const lightY = h * 0.22;
      const lensGlow = ctx.createRadialGradient(lightX, lightY, 10, lightX, lightY, Math.max(w, h) * 0.65);
      lensGlow.addColorStop(0, 'rgba(255, 245, 225, 0.08)');
      lensGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = lensGlow;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (scene.transition === 'crossfade' && localTime < 0.45 && entryIndex > 0) {
      const fadeAlpha = 1 - localTime / 0.45;
      ctx.fillStyle = `rgba(6, 9, 24, ${fadeAlpha * 0.55})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle drifting cinema atmosphere particles + speed-lines during kinetic-action beats
    if (scene.motion !== 'none') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 244, 214, 0.22)';
      for (let p = 0; p < 12; p++) {
        const px = ((p * 173 + clamped * (14 + (p % 5) * 4)) % (w + 40)) - 20;
        const py = ((p * 97 + Math.sin(clamped * 0.8 + p) * 28 + h) % (h * 0.78));
        const r = 1.2 + (p % 3) * 0.9;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if ((activeBeat?.cameraMotion || scene.motion) === 'kinetic-action' && (isPlaying || isExporting)) {
        ctx.strokeStyle = 'rgba(255, 250, 230, 0.12)';
        ctx.lineWidth = 2;
        for (let l = 0; l < 10; l++) {
          const ang = (l / 10) * Math.PI * 2 + clamped * 0.9;
          const r1 = Math.min(w, h) * (0.34 + ((l * 13 + clamped * 3) % 10) * 0.015);
          const r2 = Math.max(w, h) * 0.62;
          ctx.beginPath();
          ctx.moveTo(w / 2 + Math.cos(ang) * r1, h / 2 + Math.sin(ang) * r1);
          ctx.lineTo(w / 2 + Math.cos(ang) * r2, h / 2 + Math.sin(ang) * r2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Articulated real-time voice-lip-synced Talking Character (baked right into exported MP4!)
    if (avatarMode !== 'off') {
      drawTalkingAvatar({
        ctx,
        canvasW: w,
        canvasH: h,
        timeSec: clamped,
        speakAmp: liveSpeakAmp,
        actorRole: scene.actorRole,
        visualStyle: scene.visualStyle,
        actionDescription: activeBeat?.actionDescription,
        mode: avatarMode,
        isUrduChar: /[\u0600-\u06FF]/.test(scene.characterName || scene.caption || ''),
        captionPos,
      });
    }

    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, h - 4, w, 4);
    ctx.fillStyle = '#10B981';
    ctx.fillRect(0, h - 4, Math.round(w * (clamped / Math.max(1, totalDurationSec))), 4);

    // Cached caption + scrim overlay layer makes 1–10 minute MP4 rendering dramatically faster
    const charLabel = (activeBeat?.speakerName || scene.characterName || '').trim();
    const captionKey = `${w}x${h}|${captionPos}|${captionSize}|${scene.id}|${activeBeatIdx}|${charLabel}|${scene.title}|${activeCaption}`;
    let overlayCanvas = captionCacheRef.current.get(captionKey);
    if (!overlayCanvas) {
      overlayCanvas = document.createElement('canvas');
      overlayCanvas.width = w;
      overlayCanvas.height = h;
      const octx = overlayCanvas.getContext('2d');
      if (octx) {
        const scrimGrad =
          captionPos === 'top'
            ? octx.createLinearGradient(0, 0, 0, h * 0.48)
            : captionPos === 'center'
              ? octx.createLinearGradient(0, h * 0.25, 0, h * 0.75)
              : octx.createLinearGradient(0, h * 0.48, 0, h);

        if (captionPos === 'top') {
          scrimGrad.addColorStop(0, 'rgba(0,0,0,0.78)');
          scrimGrad.addColorStop(1, 'rgba(0,0,0,0)');
        } else if (captionPos === 'center') {
          scrimGrad.addColorStop(0, 'rgba(0,0,0,0.2)');
          scrimGrad.addColorStop(0.5, 'rgba(0,0,0,0.68)');
          scrimGrad.addColorStop(1, 'rgba(0,0,0,0.2)');
        } else {
          scrimGrad.addColorStop(0, 'rgba(0,0,0,0)');
          scrimGrad.addColorStop(1, 'rgba(0,0,0,0.84)');
        }
        octx.fillStyle = scrimGrad;
        octx.fillRect(0, 0, w, h);

        const basePx = captionSize === 'sm' ? 28 : captionSize === 'lg' ? 44 : 35;
        const scaleFactor = w < 800 ? 0.76 : 1;
        const fontPx = Math.round(basePx * scaleFactor);
        const titlePx = Math.round(fontPx * 0.68);
        const isUrduText = /[\u0600-\u06FF]/.test(scene.title + ' ' + activeCaption);

        octx.save();
        octx.textAlign = 'center';
        octx.direction = isUrduText ? 'rtl' : 'ltr';
        octx.shadowColor = 'rgba(0,0,0,0.72)';
        octx.shadowBlur = 10;

        const captionFont = `700 ${fontPx}px ${isUrduText ? "'Noto Nastaliq Urdu', sans-serif" : "'DM Sans', sans-serif"}`;
        octx.font = captionFont;
        const lines = wrapCanvasText(octx, activeCaption, w - 120);

        const lineHeight = Math.round(fontPx * (isUrduText ? 1.65 : 1.32));
        const blockHeight = lines.length * lineHeight;
        let startY = h - 76 - blockHeight;
        if (captionPos === 'top') startY = 82;
        if (captionPos === 'center') startY = (h - blockHeight) / 2 + fontPx * 0.5;

        if (charLabel) {
          octx.font = `600 ${titlePx}px ${isUrduText ? "'Noto Nastaliq Urdu', sans-serif" : "'Plus Jakarta Sans', sans-serif"}`;
          octx.fillStyle = '#A7F3D0';
          octx.fillText(charLabel, w / 2, startY - Math.round(titlePx * 1.15), w - 100);
        } else if (scene.title.trim()) {
          octx.font = `600 ${titlePx}px ${isUrduText ? "'Noto Nastaliq Urdu', sans-serif" : "'Plus Jakarta Sans', sans-serif"}`;
          octx.fillStyle = '#A7F3D0';
          octx.fillText(scene.title.trim(), w / 2, startY - Math.round(titlePx * 1.15), w - 100);
        }

        octx.font = captionFont;
        octx.fillStyle = '#FFFFFF';
        lines.forEach((line, idx) => {
          octx.fillText(line, w / 2, startY + idx * lineHeight, w - 100);
        });
        octx.restore();

        // Subtle cinema character name badge so the exact named character is clearly identified
        if (charLabel) {
          const isUrduChar = /[\u0600-\u06FF]/.test(charLabel);
          const badgeFontPx = Math.round((w < 800 ? 18 : 22));
          octx.save();
          octx.direction = isUrduChar ? 'rtl' : 'ltr';
          octx.font = `700 ${badgeFontPx}px ${isUrduChar ? "'Noto Nastaliq Urdu', sans-serif" : "'Plus Jakarta Sans', sans-serif"}`;
          const textW = Math.min(w * 0.55, octx.measureText(charLabel).width);
          const padX = Math.round(badgeFontPx * 0.9);
          const badgeH = Math.round(badgeFontPx * (isUrduChar ? 2.1 : 1.75));
          const badgeW = textW + padX * 2;
          const margin = 28;
          const bx = isUrduChar ? w - badgeW - margin : margin;
          const by = captionPos === 'top' ? h - badgeH - margin - 12 : margin;

          octx.fillStyle = 'rgba(6, 9, 24, 0.72)';
          octx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
          octx.lineWidth = 1.5;
          octx.beginPath();
          octx.roundRect(bx, by, badgeW, badgeH, 10);
          octx.fill();
          octx.stroke();

          octx.fillStyle = '#ECFDF5';
          octx.textAlign = 'center';
          octx.textBaseline = 'middle';
          octx.fillText(charLabel, bx + badgeW / 2, by + badgeH / 2 + (isUrduChar ? 2 : 0), badgeW - padX);
          octx.restore();
        }
      }
      if (captionCacheRef.current.size > 48) {
        captionCacheRef.current.clear();
      }
      captionCacheRef.current.set(captionKey, overlayCanvas);
    }
    ctx.drawImage(overlayCanvas, 0, 0);

    // Live animated speaking equalizer bars driven by REAL decoded voiceover amplitude
    if (charLabel && (isPlaying || isExporting)) {
      const isUrduChar = /[\u0600-\u06FF]/.test(charLabel);
      const badgeFontPx = Math.round(w < 800 ? 18 : 22);
      const badgeH = Math.round(badgeFontPx * (isUrduChar ? 2.1 : 1.75));
      const margin = 28;
      const by = captionPos === 'top' ? h - badgeH - margin - 12 : margin;
      const wx = isUrduChar ? margin + 10 : w - margin - 34;
      const env = voiceEnvelopeRef.current;
      const envIdx = env ? Math.min(env.levels.length - 1, Math.max(0, Math.floor(clamped * env.fps))) : -1;
      const liveVoiceAmp = env && envIdx >= 0 ? env.levels[envIdx] : 0.45 + 0.4 * Math.abs(Math.sin(clamped * 6.5));
      ctx.save();
      ctx.fillStyle = liveVoiceAmp > 0.14 ? '#34D399' : 'rgba(148, 163, 184, 0.5)';
      for (let b = 0; b < 3; b++) {
        const wave = 0.45 + 0.55 * Math.abs(Math.sin(clamped * (8.5 + b * 2.2) + b * 1.3));
        const amp = Math.max(0.12, liveVoiceAmp * wave);
        const bh = Math.max(4, Math.round(badgeH * 0.52 * amp));
        ctx.beginPath();
        ctx.roundRect(wx + b * 7, by + badgeH / 2 - bh / 2, 4, bh, 2);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    if (!isPlaying && !isExporting && playerView === 'canvas') {
      drawFrameAt(currentTimeSec);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenes, aspectRatio, captionPos, captionSize, avatarMode, currentTimeSec, isPlaying, isExporting, mediaLoadTick, playerView]);

  const ensurePreviewAudioCtx = (): AudioContext | null => {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!previewCtxRef.current || previewCtxRef.current.state === 'closed') {
      previewCtxRef.current = new AudioCtx();
    }
    if (previewCtxRef.current.state === 'suspended') {
      previewCtxRef.current.resume().catch(() => {});
    }
    return previewCtxRef.current;
  };

  const getDecodedPreviewBuffer = async (ctx: AudioContext, url: string): Promise<AudioBuffer | null> => {
    const cached = previewBufferCacheRef.current.get(url);
    if (cached) return cached;
    const stereo = await decodeAnyAudioToStereo(url, ctx.sampleRate, ctx);
    if (!stereo) return null;
    const ab = ctx.createBuffer(2, stereo.left.length, ctx.sampleRate);
    ab.getChannelData(0).set(stereo.left);
    ab.getChannelData(1).set(stereo.right);
    previewBufferCacheRef.current.set(url, ab);
    return ab;
  };

  const stopPreviewAudio = () => {
    previewActiveSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    });
    previewActiveSourcesRef.current = [];
    lastAudioSceneRef.current = null;
  };

  // Interactive Live Preview playback loop using one unlocked AudioContext
  useEffect(() => {
    if (!isPlaying || isExporting) {
      if (previewRafRef.current) cancelAnimationFrame(previewRafRef.current);
      if (!isPlaying) stopPreviewAudio();
      return;
    }

    const startWall = performance.now() - currentTimeSec * 1000;
    const ctx = ensurePreviewAudioCtx();
    const hasPerSceneAudio = scenes.some((s) => Boolean(s.voiceoverUrl));
    let cancelled = false;

    if (ctx) {
      const baseNow = ctx.currentTime + 0.04;
      if (bgMusicUrl) {
        void getDecodedPreviewBuffer(ctx, bgMusicUrl).then((buf) => {
          if (cancelled || !buf || !previewCtxRef.current) return;
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          const g = ctx.createGain();
          g.gain.value = musicVolume;
          src.connect(g).connect(ctx.destination);
          src.start(baseNow);
          previewActiveSourcesRef.current.push(src);
        });
      }

      if (hasPerSceneAudio) {
        for (const item of timeline) {
          if (!item.scene.voiceoverUrl || item.endSec <= currentTimeSec) continue;
          const url = item.scene.voiceoverUrl;
          void getDecodedPreviewBuffer(ctx, url).then((buf) => {
            if (cancelled || !buf || !previewCtxRef.current) return;
            const elapsed = (performance.now() - startWall) / 1000;
            const relStart = item.startSec - elapsed;
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const g = ctx.createGain();
            g.gain.value = voiceVolume;
            src.connect(g).connect(ctx.destination);
            if (relStart >= 0) {
              src.start(ctx.currentTime + relStart);
            } else {
              const offset = -relStart;
              if (offset < buf.duration - 0.05) {
                src.start(ctx.currentTime, offset);
              } else {
                return;
              }
            }
            previewActiveSourcesRef.current.push(src);
          });
        }
      } else if (masterVoiceoverUrl) {
        void getDecodedPreviewBuffer(ctx, masterVoiceoverUrl).then((buf) => {
          if (cancelled || !buf || !previewCtxRef.current) return;
          const elapsed = Math.max(0, (performance.now() - startWall) / 1000);
          if (elapsed >= buf.duration - 0.05) return;
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const g = ctx.createGain();
          g.gain.value = voiceVolume;
          src.connect(g).connect(ctx.destination);
          src.start(ctx.currentTime + 0.02, elapsed);
          previewActiveSourcesRef.current.push(src);
        });
      }
    }

    const tick = (now: number) => {
      const t = (now - startWall) / 1000;
      if (t >= totalDurationSec) {
        setCurrentTimeSec(0);
        setIsPlaying(false);
        stopPreviewAudio();
        return;
      }
      setCurrentTimeSec(t);
      drawFrameAt(t);
      previewRafRef.current = requestAnimationFrame(tick);
    };

    previewRafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (previewRafRef.current) cancelAnimationFrame(previewRafRef.current);
      stopPreviewAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, isExporting]);

  const applyTotalDurationPreset = (targetTotalSec: number) => {
    if (scenes.length === 0) return;
    const perScene = Math.max(3, Math.round(targetTotalSec / scenes.length));
    const next = scenes.map((s, idx) =>
      idx === scenes.length - 1
        ? { ...s, durationSec: Math.max(3, targetTotalSec - perScene * (scenes.length - 1)) }
        : { ...s, durationSec: perScene }
    );
    setScenes(next);
    onScenesUpdated?.(next);
    setExportedVideoUrl(null);
    setCurrentTimeSec(0);
  };

  const updateScene = (id: string, patch: Partial<EditorScene>) => {
    setScenes((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, ...patch } : s));
      onScenesUpdated?.(next);
      return next;
    });
    setExportedVideoUrl(null);
  };

  const moveScene = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= scenes.length) return;
    setScenes((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      onScenesUpdated?.(copy);
      return copy;
    });
    setExportedVideoUrl(null);
  };

  const addNewScene = () => {
    const num = scenes.length + 1;
    const newId = `scene-${Date.now()}`;
    const next: EditorScene[] = [
      ...scenes,
      {
        id: newId,
        title: isUr ? `سین ${num}` : `Scene ${num}`,
        caption: isUr ? 'یہاں نئے سین کی تحریر یا وائس اوور لکھیں...' : 'Enter scene caption or narration text...',
        durationSec: 6,
        mediaType: 'theme',
        theme: (['indigo', 'emerald', 'amber', 'crimson', 'obsidian'] as const)[num % 5],
        motion: 'zoom-in',
        transition: 'crossfade',
        brightness: 100,
        contrast: 105,
        saturation: 110,
      },
    ];
    setScenes(next);
    onScenesUpdated?.(next);
    setSelectedSceneId(newId);
    setExportedVideoUrl(null);
  };

  const handleCombineProjectScenes = (proj: SavedVideoProject) => {
    if (!proj.scenes || proj.scenes.length === 0) return;
    const stamp = Date.now();
    const appended: EditorScene[] = proj.scenes.map((sc, idx) => ({
      ...sc,
      id: `merged-${stamp}-${idx}-${sc.id.slice(-6)}`,
      title: isUr ? `سین ${scenes.length + idx + 1}` : `Scene ${scenes.length + idx + 1}`,
      voiceoverUrl: sc.voiceoverUrl,
    }));
    const next = [...scenes, ...appended];
    setScenes(next);
    onScenesUpdated?.(next);
    setExportedVideoUrl(null);
    setSaveNote(
      isUr
        ? `${appended.length} سینز "${proj.title}" سے جوڑ دیے گئے ہیں! اب ایک ساتھ MP4 بنائیں۔`
        : `Combined ${appended.length} scenes from "${proj.title}" into this video!`
    );
    window.setTimeout(() => setSaveNote(null), 4000);
  };

  const handleSaveToGallery = async () => {
    const blob = exportedBlobRef.current;
    if (!blob) return;
    const filename = `hassan-ai-video-${Date.now()}.${exportedExt}`;
    const file = new File([blob], filename, { type: blob.type || (exportedExt === 'mp4' ? 'video/mp4' : 'video/webm') });
    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };

    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
      try {
        await nav.share({
          files: [file],
          title: projectTitle || 'HASSAN AI Video',
        });
        setSaveNote(isUr ? 'ویڈیو گیلری / شیئر مینو میں بھیج دی گئی!' : 'Video sent to your gallery / share sheet!');
        window.setTimeout(() => setSaveNote(null), 3500);
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }

    if (exportedVideoUrl) {
      const a = document.createElement('a');
      a.href = exportedVideoUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setSaveNote(
        isUr
          ? 'ویڈیو ڈاؤن لوڈ ہو گئی ہے (اپنے فون کی Downloads / Gallery میں دیکھیں)۔'
          : 'Video downloaded (check your Downloads / Gallery app).'
      );
      window.setTimeout(() => setSaveNote(null), 4000);
    }
  };

  const handleSceneMediaUpload = (sceneId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/');
    updateScene(sceneId, {
      mediaType: isVideo ? 'video' : 'image',
      mediaUrl: url,
    });
  };

  const handleGenerateSceneVoice = async (scene: EditorScene) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!scene.caption.trim()) return;
    setError(null);
    setVoiceLoadingId(scene.id);
    try {
      const res = await apiRequest<{ audioDataUrl: string; creditsRemaining: number }>('/api/ai/video/voice', {
        method: 'POST',
        body: JSON.stringify({
          text: scene.caption,
          voice,
          language: activeVideoLanguage,
        }),
      });
      updateScene(scene.id, { voiceoverUrl: res.audioDataUrl });
      onCreditsUpdated(res.creditsRemaining);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate scene voice.');
    } finally {
      setVoiceLoadingId(null);
    }
  };

  const handleApplyAiSceneChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!selectedScene || !sceneChangePrompt.trim() || aiEditingScene) return;

    setAiEditingScene(true);
    setError(null);
    try {
      const res = await apiRequest<{
        updatedTitle: string;
        updatedCaption: string;
        actionCue: string;
        visualStyle?: 'human-realistic' | 'cartoon' | 'anime';
        artworkDataUrl: string | null;
        voiceoverUrl: string | null;
        creditsRemaining: number;
      }>('/api/ai/video/edit-scene', {
        method: 'POST',
        body: JSON.stringify({
          sceneTitle: selectedScene.title,
          caption: selectedScene.caption,
          visualDescription: selectedScene.caption,
          changeInstruction: sceneChangePrompt.trim(),
          aspectRatio,
          language: activeVideoLanguage,
          voice,
          visualStyle: selectedScene.visualStyle || 'human-realistic',
        }),
      });

      onCreditsUpdated(res.creditsRemaining);
      updateScene(selectedScene.id, {
        title: res.updatedTitle || selectedScene.title,
        caption: res.updatedCaption || selectedScene.caption,
        motion: mapActionCueToMotion(res.actionCue, selectedScene.motion),
        visualStyle: res.visualStyle || selectedScene.visualStyle,
        mediaType: res.artworkDataUrl ? 'image' : selectedScene.mediaType,
        mediaUrl: res.artworkDataUrl || selectedScene.mediaUrl,
        voiceoverUrl: res.voiceoverUrl || selectedScene.voiceoverUrl,
      });
      setSceneChangePrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply AI scene change.');
    } finally {
      setAiEditingScene(false);
    }
  };

  const handleExportVideo = async () => {
    if (!canvasRef.current || timeline.length === 0 || isExporting) return;
    setIsPlaying(false);
    setPlayerView('canvas');
    stopPreviewAudio();
    setError(null);
    setSaveNote(null);
    setExportedVideoUrl(null);
    exportedBlobRef.current = null;
    setIsExporting(true);
    setExportProgressSec(0);

    const canvas = canvasRef.current;
    const { w, h } = getDims(aspectRatio);
    canvas.width = w;
    canvas.height = h;

    await Promise.all(
      scenes.map(async (s) => {
        if (s.mediaType === 'image' && s.mediaUrl) {
          const img = imageCacheRef.current.get(s.mediaUrl);
          if (img && !img.complete) {
            await new Promise<void>((res) => {
              img.addEventListener('load', () => res(), { once: true });
              img.addEventListener('error', () => res(), { once: true });
            });
          }
          if (img && typeof img.decode === 'function') {
            await img.decode().catch(() => {});
          }
        }
      })
    );

    const hasPerSceneVoice = scenes.some((s) => Boolean(s.voiceoverUrl));
    const hasAudioTracks = hasPerSceneVoice || Boolean(masterVoiceoverUrl) || Boolean(bgMusicUrl);
    const hasUploadedVideoClips = scenes.some((s) => s.mediaType === 'video' && Boolean(s.mediaUrl));

    const canTryFastWebCodecs =
      !hasUploadedVideoClips && typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

    if (canTryFastWebCodecs) {
      try {
        const targetFps = totalDurationSec <= 75 ? 20 : totalDurationSec <= 180 ? 15 : totalDurationSec <= 360 ? 12 : 10;
        const codecCandidates: Array<{ webCodec: string; muxerCodec: 'avc' | 'vp9' }> = [
          { webCodec: 'avc1.4d002a', muxerCodec: 'avc' },
          { webCodec: 'avc1.420028', muxerCodec: 'avc' },
          { webCodec: 'avc1.42001f', muxerCodec: 'avc' },
          { webCodec: 'vp09.00.10.08', muxerCodec: 'vp9' },
        ];
        let selectedVideo: { webCodec: string; muxerCodec: 'avc' | 'vp9' } | null = null;
        for (const c of codecCandidates) {
          const sup = await VideoEncoder.isConfigSupported({
            codec: c.webCodec,
            width: w,
            height: h,
            bitrate: 2_600_000,
            framerate: targetFps,
          }).catch(() => ({ supported: false }));
          if (sup.supported) {
            selectedVideo = c;
            break;
          }
        }

        let audioCfg: { webCodec: string; muxerCodec: 'aac' | 'opus'; sampleRate: number } | null = null;
        let audioSupported = !hasAudioTracks;
        if (hasAudioTracks && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
          const audioCandidates: Array<{ webCodec: string; muxerCodec: 'aac' | 'opus'; sampleRate: number }> = [
            { webCodec: 'mp4a.40.2', muxerCodec: 'aac', sampleRate: 48000 },
            { webCodec: 'mp4a.40.2', muxerCodec: 'aac', sampleRate: 44100 },
            { webCodec: 'opus', muxerCodec: 'opus', sampleRate: 48000 },
          ];
          for (const a of audioCandidates) {
            const aSup = await AudioEncoder.isConfigSupported({
              codec: a.webCodec,
              numberOfChannels: 2,
              sampleRate: a.sampleRate,
              bitrate: 128_000,
            }).catch(() => ({ supported: false }));
            if (aSup.supported) {
              audioCfg = a;
              audioSupported = true;
              break;
            }
          }
        }

        if (selectedVideo && audioSupported) {
          const sampleRate = audioCfg?.sampleRate || 48000;
          const abortState = { stopEarly: false, cancelled: false };
          exportAbortRef.current = {
            stopEarly: () => {
              abortState.stopEarly = true;
            },
            cancel: () => {
              abortState.cancelled = true;
            },
          };

          const target = new ArrayBufferTarget();
          const muxer = new Muxer({
            target,
            video: {
              codec: selectedVideo.muxerCodec,
              width: w,
              height: h,
              frameRate: targetFps,
            },
            audio: audioCfg
              ? {
                  codec: audioCfg.muxerCodec,
                  numberOfChannels: 2,
                  sampleRate,
                }
              : undefined,
            fastStart: 'in-memory',
          });

          let encoderError: Error | null = null;
          let audioChunkCount = 0;

          const videoEncoder = new VideoEncoder({
            output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
            error: (e) => {
              encoderError = e instanceof Error ? e : new Error(String(e));
            },
          });

          videoEncoder.configure({
            codec: selectedVideo.webCodec,
            width: w,
            height: h,
            bitrate: 2_600_000,
            framerate: targetFps,
          });

          if (audioCfg) {
            const totalSamples = Math.max(sampleRate, Math.ceil(totalDurationSec * sampleRate));
            const leftMix = new Float32Array(totalSamples);
            const rightMix = new Float32Array(totalSamples);

            const mixClipAt = (clip: DecodedStereoPcm, startSec: number, gain: number, loop = false) => {
              const startSample = Math.max(0, Math.round(startSec * sampleRate));
              if (startSample >= totalSamples || clip.left.length === 0) return;
              if (loop) {
                for (let i = startSample; i < totalSamples; i++) {
                  const sIdx = (i - startSample) % clip.left.length;
                  leftMix[i] += clip.left[sIdx] * gain;
                  rightMix[i] += clip.right[sIdx] * gain;
                }
              } else {
                const maxLen = Math.min(clip.left.length, totalSamples - startSample);
                for (let i = 0; i < maxLen; i++) {
                  leftMix[startSample + i] += clip.left[i] * gain;
                  rightMix[startSample + i] += clip.right[i] * gain;
                }
              }
            };

            let decodedClipCount = 0;
            if (hasPerSceneVoice) {
              for (const item of timeline) {
                if (item.scene.voiceoverUrl) {
                  const stereo = await decodeAnyAudioToStereo(item.scene.voiceoverUrl, sampleRate);
                  if (stereo) {
                    mixClipAt(stereo, item.startSec, voiceVolume, false);
                    decodedClipCount += 1;
                  }
                }
              }
            }
            if (decodedClipCount === 0 && masterVoiceoverUrl) {
              const stereo = await decodeAnyAudioToStereo(masterVoiceoverUrl, sampleRate);
              if (stereo) {
                mixClipAt(stereo, 0, voiceVolume, false);
                decodedClipCount += 1;
              }
            }

            if (bgMusicUrl) {
              const bgStereo = await decodeAnyAudioToStereo(bgMusicUrl, sampleRate);
              if (bgStereo) {
                mixClipAt(bgStereo, 0, musicVolume, true);
                decodedClipCount += 1;
              }
            }

            // Soft limiter so combined voice + music never clips
            for (let i = 0; i < totalSamples; i++) {
              if (leftMix[i] > 0.98) leftMix[i] = 0.98;
              else if (leftMix[i] < -0.98) leftMix[i] = -0.98;
              if (rightMix[i] > 0.98) rightMix[i] = 0.98;
              else if (rightMix[i] < -0.98) rightMix[i] = -0.98;
            }

            const audioEncoder = new AudioEncoder({
              output: (chunk, meta) => {
                audioChunkCount += 1;
                muxer.addAudioChunk(chunk, meta);
              },
              error: (e) => {
                encoderError = e instanceof Error ? e : new Error(String(e));
              },
            });
            audioEncoder.configure({
              codec: audioCfg.webCodec,
              numberOfChannels: 2,
              sampleRate,
              bitrate: 128_000,
            });

            // Standard AAC frame size is 1024; Opus is 960
            const blockSize = audioCfg.muxerCodec === 'opus' ? 960 : 1024;
            for (let offset = 0; offset < totalSamples; offset += blockSize) {
              if (abortState.cancelled || encoderError) break;
              const avail = Math.min(blockSize, totalSamples - offset);
              const planar = new Float32Array(blockSize * 2);
              planar.set(leftMix.subarray(offset, offset + avail), 0);
              planar.set(rightMix.subarray(offset, offset + avail), blockSize);
              const audioData = new AudioData({
                format: 'f32-planar',
                sampleRate,
                numberOfFrames: blockSize,
                numberOfChannels: 2,
                timestamp: Math.round((offset / sampleRate) * 1_000_000),
                data: planar,
              });
              audioEncoder.encode(audioData);
              audioData.close();
              if (audioEncoder.encodeQueueSize > 32) {
                await new Promise((r) => setTimeout(r, 1));
              }
            }
            await audioEncoder.flush();
            audioEncoder.close();
            if (hasAudioTracks && decodedClipCount > 0 && audioChunkCount === 0) {
              throw new Error('Audio encoder produced zero chunks.');
            }
          }

          const totalFrames = Math.max(1, Math.ceil(totalDurationSec * targetFps));
          const keyInterval = Math.max(1, targetFps * 2);
          const frameDurationUs = Math.round(1_000_000 / targetFps);

          for (let f = 0; f < totalFrames; f++) {
            if (abortState.cancelled || abortState.stopEarly || encoderError) break;
            const timeSec = Math.min(totalDurationSec - 0.001, f / targetFps);
            drawFrameAt(timeSec);

            const frame = new VideoFrame(canvas, {
              timestamp: Math.round((f / targetFps) * 1_000_000),
              duration: frameDurationUs,
            });
            videoEncoder.encode(frame, { keyFrame: f % keyInterval === 0 });
            frame.close();

            while (videoEncoder.encodeQueueSize > 10 && !abortState.cancelled) {
              await new Promise((r) => setTimeout(r, 2));
            }
            if (f % 8 === 0 || f === totalFrames - 1) {
              setExportProgressSec(timeSec);
              await new Promise((r) => setTimeout(r, 0));
            }
          }

          if (!abortState.cancelled && !encoderError) {
            await videoEncoder.flush();
            videoEncoder.close();
            muxer.finalize();
            const mp4Blob = new Blob([target.buffer], { type: 'video/mp4' });
            exportedBlobRef.current = mp4Blob;
            const objUrl = URL.createObjectURL(mp4Blob);
            setExportedExt('mp4');
            setExportedHasAudio(!audioCfg || audioChunkCount > 0);
            setExportedVideoUrl(objUrl);
            setPlayerView('mp4');
            setExportProgressSec(totalDurationSec);
          } else {
            try {
              videoEncoder.close();
            } catch {
              // ignore
            }
            if (encoderError) throw encoderError;
          }

          setIsExporting(false);
          exportAbortRef.current = null;
          return;
        }
      } catch {
        // Fall through to MediaRecorder fallback
      }
    }

    // Fallback MediaRecorder using pure-JS WAV decoder + live AudioContext destination
    const stream = canvas.captureStream(24);
    const audioCtx = new AudioContext();
    await audioCtx.resume().catch(() => {});
    const dest = audioCtx.createMediaStreamDestination();
    const sources: AudioBufferSourceNode[] = [];
    let cancelled = false;
    let scheduledAudioCount = 0;

    const decodeToAudioBuffer = async (url: string): Promise<AudioBuffer | null> => {
      const stereo = await decodeAnyAudioToStereo(url, audioCtx.sampleRate, audioCtx);
      if (!stereo) return null;
      const ab = audioCtx.createBuffer(2, stereo.left.length, audioCtx.sampleRate);
      ab.getChannelData(0).set(stereo.left);
      ab.getChannelData(1).set(stereo.right);
      return ab;
    };

    try {
      const baseStart = audioCtx.currentTime + 0.08;

      if (hasPerSceneVoice) {
        for (const item of timeline) {
          if (item.scene.voiceoverUrl) {
            const audioBuf = await decodeToAudioBuffer(item.scene.voiceoverUrl);
            if (audioBuf) {
              const src = audioCtx.createBufferSource();
              src.buffer = audioBuf;
              const g = audioCtx.createGain();
              g.gain.value = voiceVolume;
              src.connect(g).connect(dest);
              src.start(baseStart + item.startSec);
              sources.push(src);
              scheduledAudioCount += 1;
            }
          }
        }
      }
      if (scheduledAudioCount === 0 && masterVoiceoverUrl) {
        const audioBuf = await decodeToAudioBuffer(masterVoiceoverUrl);
        if (audioBuf) {
          const src = audioCtx.createBufferSource();
          src.buffer = audioBuf;
          const g = audioCtx.createGain();
          g.gain.value = voiceVolume;
          src.connect(g).connect(dest);
          src.start(baseStart);
          sources.push(src);
          scheduledAudioCount += 1;
        }
      }

      if (bgMusicUrl) {
        const bgBuf = await decodeToAudioBuffer(bgMusicUrl);
        if (bgBuf) {
          const bgSrc = audioCtx.createBufferSource();
          bgSrc.buffer = bgBuf;
          bgSrc.loop = true;
          const g = audioCtx.createGain();
          g.gain.value = musicVolume;
          bgSrc.connect(g).connect(dest);
          bgSrc.start(baseStart);
          sources.push(bgSrc);
          scheduledAudioCount += 1;
        }
      }

      const combinedStream = new MediaStream([...stream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
      const preferredTypes = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || 'video/webm';
      const isMp4 = mimeType.includes('mp4');
      setExportedExt(isMp4 ? 'mp4' : 'webm');

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 2_600_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const finishPromise = new Promise<void>((resolve) => {
        recorder.onstop = () => {
          sources.forEach((s) => {
            try {
              s.stop();
            } catch {
              // ignore
            }
          });
          audioCtx.close().catch(() => {});
          if (!cancelled && chunks.length > 0) {
            const blob = new Blob(chunks, { type: mimeType });
            exportedBlobRef.current = blob;
            setExportedHasAudio(!hasAudioTracks || scheduledAudioCount > 0);
            setExportedVideoUrl(URL.createObjectURL(blob));
            setPlayerView('mp4');
          }
          setIsExporting(false);
          exportAbortRef.current = null;
          resolve();
        };
      });

      recorder.start(500);
      const startPerf = performance.now();

      const stopRecording = (abortDiscard: boolean) => {
        cancelled = abortDiscard;
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };
      exportAbortRef.current = {
        stopEarly: () => stopRecording(false),
        cancel: () => stopRecording(true),
      };

      const renderLoop = () => {
        if (recorder.state === 'inactive') return;
        const elapsedSec = (performance.now() - startPerf) / 1000;
        if (elapsedSec >= totalDurationSec) {
          drawFrameAt(totalDurationSec - 0.01);
          setExportProgressSec(totalDurationSec);
          stopRecording(false);
          return;
        }
        drawFrameAt(elapsedSec);
        setExportProgressSec(elapsedSec);
        requestAnimationFrame(renderLoop);
      };
      requestAnimationFrame(renderLoop);
      await finishPromise;
    } catch (err) {
      audioCtx.close().catch(() => {});
      setIsExporting(false);
      setError(err instanceof Error ? err.message : 'Video export failed in this browser.');
    }
  };

  // Trigger automatic MP4 rendering when an AI-generated project finishes loading
  useEffect(() => {
    if (!autoRenderToken || autoRenderToken === lastAutoTokenRef.current) return;
    lastAutoTokenRef.current = autoRenderToken;
    const timer = window.setTimeout(() => {
      void handleExportVideo();
    }, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRenderToken]);

  const quickEditChips = isUr
    ? [
        'اصلی انسانوں والا منظر لگائیں',
        '3D Pixar کارٹون انداز میں بدلیں',
        'سنہری غروبِ آفتاب کی روشنی',
        'خوبصورت گاؤں یا پارک کا منظر',
      ]
    : ['Real human closeup', '3D Pixar cartoon style', 'Golden sunset lighting', 'Outdoor nature scene'];

  return (
    <div className="space-y-5">
      {/* Google Flow Inspired 2-Column Cinema Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Flow Scene Director Panel */}
        <div className="xl:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#090D1F] p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                {isUr ? `Flow ڈائریکٹر · سین ${selectedSceneIndex + 1}` : `Flow Director · Scene ${selectedSceneIndex + 1}`}
              </div>
              <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                {projectTitle || selectedScene?.title}
              </h3>
            </div>
            <span className="text-xs font-mono tabular-nums px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 shrink-0">
              {formatMMSS(totalDurationSec)}
            </span>
          </div>

          {/* Left-panel tab selector */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0D132D]">
            <button
              type="button"
              onClick={() => setInspectorTab('ai-edit')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                inspectorTab === 'ai-edit'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isUr ? 'AI سے تبدیلی' : 'AI Edit'}
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('manual')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                inspectorTab === 'manual'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isUr ? 'تصویر و ٹیکسٹ' : 'Media & Text'}
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('audio')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                inspectorTab === 'audio'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isUr ? 'آواز و لمبائی' : 'Audio & Time'}
            </button>
          </div>

          {/* AI Change Prompt for Selected Scene ("Describe the change for scene N...") */}
          {inspectorTab === 'ai-edit' && selectedScene && (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 space-y-2">
                {selectedScene.mediaType === 'image' && selectedScene.mediaUrl ? (
                  <img
                    src={selectedScene.mediaUrl}
                    alt={selectedScene.title}
                    className="w-full aspect-video object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-full aspect-video rounded-lg bg-gradient-to-br from-indigo-900 to-slate-900 flex items-center justify-center text-xs text-slate-300">
                    {selectedScene.title}
                  </div>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {selectedScene.caption}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {quickEditChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSceneChangePrompt((prev) => (prev ? `${prev}, ${chip}` : chip))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] hover:border-emerald-500 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <form onSubmit={handleApplyAiSceneChange} className="space-y-2.5">
                <textarea
                  rows={3}
                  value={sceneChangePrompt}
                  onChange={(e) => setSceneChangePrompt(e.target.value)}
                  placeholder={
                    isUr
                      ? `سین ${selectedSceneIndex + 1} میں تبدیلی لکھیں (مثلاً: بیک گراؤنڈ میں رات کا منظر لگائیں)...`
                      : `Describe the change for scene ${selectedSceneIndex + 1}...`
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isUr ? '1 کریڈٹ فی سین تبدیلی' : '1 credit per AI scene update'}
                  </span>
                  <button
                    type="submit"
                    disabled={aiEditingScene || !sceneChangePrompt.trim()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {aiEditingScene ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>{isUr ? 'تبدیل کریں' : 'Apply Edit'}</span>
                  </button>
                </div>
              </form>

              {/* Refresh in-video scene voiceover without standalone audio player */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={voiceLoadingId === selectedScene.id || !selectedScene.caption.trim()}
                  onClick={() => handleGenerateSceneVoice(selectedScene)}
                  className="px-3 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {voiceLoadingId === selectedScene.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {selectedScene.voiceoverUrl
                      ? isUr
                        ? 'ویڈیو میں اس سین کی آواز اپڈیٹ کریں (1c)'
                        : 'Update Scene Voice in Video (1c)'
                      : isUr
                        ? 'ویڈیو میں اس سین کی آواز شامل کریں (1c)'
                        : 'Add Scene Voice to Video (1c)'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Manual Photo / Caption / Motion Editor */}
          {inspectorTab === 'manual' && selectedScene && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0D132D] border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{isUr ? 'اپنی تصویر / کلپ لگائیں' : 'Upload Photo / Clip'}</span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => handleSceneMediaUpload(selectedScene.id, e)}
                    className="hidden"
                  />
                </label>
                {selectedScene.mediaUrl && (
                  <button
                    type="button"
                    onClick={() => updateScene(selectedScene.id, { mediaType: 'theme', mediaUrl: undefined })}
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    {isUr ? 'ہٹائیں' : 'Clear Media'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'سین کا عنوان' : 'Title'}</label>
                  <input
                    type="text"
                    value={selectedScene.title}
                    onChange={(e) => updateScene(selectedScene.id, { title: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'دورانیہ (سیکنڈ)' : 'Seconds'}</label>
                  <input
                    type="number"
                    min={2}
                    max={600}
                    value={selectedScene.durationSec}
                    onChange={(e) =>
                      updateScene(selectedScene.id, {
                        durationSec: Math.max(2, Math.min(600, Number(e.target.value) || 5)),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2.5 py-1.5 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'تحریر / وائس اوور' : 'Caption / Script'}</label>
                <textarea
                  rows={3}
                  value={selectedScene.caption}
                  onChange={(e) => updateScene(selectedScene.id, { caption: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'حرکت' : 'Motion'}</label>
                  <select
                    value={selectedScene.motion}
                    onChange={(e) => updateScene(selectedScene.id, { motion: e.target.value as EditorScene['motion'] })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                  >
                    <option value="zoom-in">Zoom In</option>
                    <option value="zoom-out">Zoom Out</option>
                    <option value="pan-left">Pan Left</option>
                    <option value="pan-right">Pan Right</option>
                    <option value="kinetic-action">Kinetic Action</option>
                    <option value="none">Static</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'بیک گراؤنڈ رنگ' : 'Theme'}</label>
                  <select
                    value={selectedScene.theme}
                    onChange={(e) =>
                      updateScene(selectedScene.id, {
                        theme: e.target.value as EditorScene['theme'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                  >
                    <option value="indigo">Indigo</option>
                    <option value="emerald">Emerald</option>
                    <option value="amber">Sunset Gold</option>
                    <option value="crimson">Crimson</option>
                    <option value="obsidian">Obsidian</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'ویژول انداز' : 'Visual Style'}</label>
                <select
                  value={selectedScene.visualStyle || 'human-realistic'}
                  onChange={(e) =>
                    updateScene(selectedScene.id, {
                      visualStyle: e.target.value as 'human-realistic' | 'cartoon' | 'anime',
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                >
                  <option value="human-realistic">{isUr ? 'ریل انسان (Photorealistic Human)' : 'Real Human Photography'}</option>
                  <option value="cartoon">{isUr ? 'ریل 3D کارٹون (Pixar 3D Cartoon)' : '3D Pixar Cartoon'}</option>
                  <option value="anime">{isUr ? 'اینیمی فلم (Anime Cinema)' : 'Anime Cinema'}</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveScene(selectedSceneIndex, -1)}
                    disabled={selectedSceneIndex === 0 || isExporting}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move Up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveScene(selectedSceneIndex, 1)}
                    disabled={selectedSceneIndex === scenes.length - 1 || isExporting}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    title="Move Down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {scenes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const filtered = scenes.filter((x) => x.id !== selectedScene.id);
                        setScenes(filtered);
                        onScenesUpdated?.(filtered);
                        setSelectedSceneId(filtered[0]?.id || '');
                        setExportedVideoUrl(null);
                      }}
                      disabled={isExporting}
                      className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 cursor-pointer"
                      title="Delete Scene"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={addNewScene}
                  disabled={isExporting}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isUr ? 'نیا سین' : 'Add Scene'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Global Video Length, Format & Audio Mix */}
          {inspectorTab === 'audio' && (
            <div className="space-y-3">
              <div>
                <div className="text-[11px] text-slate-500 mb-1.5">{isUr ? 'کل ویڈیو دورانیہ' : 'Total Video Duration'}</div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '1 Min', sec: 60 },
                    { label: '2 Min', sec: 120 },
                    { label: '3 Min', sec: 180 },
                    { label: '5 Min', sec: 300 },
                    { label: '10 Min', sec: 600 },
                  ].map((preset) => (
                    <button
                      key={preset.sec}
                      type="button"
                      disabled={isExporting}
                      onClick={() => applyTotalDurationPreset(preset.sec)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-medium tabular-nums cursor-pointer ${
                        Math.abs(totalDurationSec - preset.sec) <= 2
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'اسکرین سائز' : 'Aspect Ratio'}</label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => {
                      setAspectRatio(e.target.value as '16:9' | '9:16' | '1:1');
                      setExportedVideoUrl(null);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                  >
                    <option value="16:9">16:9 YouTube</option>
                    <option value="9:16">9:16 Reels/TikTok</option>
                    <option value="1:1">1:1 Square</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'AI آواز' : 'AI Voice'}</label>
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'کیپشن جگہ' : 'Caption Pos'}</label>
                  <select
                    value={captionPos}
                    onChange={(e) => setCaptionPos(e.target.value as 'bottom' | 'center' | 'top')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                  >
                    <option value="bottom">{isUr ? 'نیچے' : 'Bottom'}</option>
                    <option value="center">{isUr ? 'درمیان' : 'Center'}</option>
                    <option value="top">{isUr ? 'اوپر' : 'Top'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{isUr ? 'کیپشن سائز' : 'Caption Size'}</label>
                  <select
                    value={captionSize}
                    onChange={(e) => setCaptionSize(e.target.value as 'sm' | 'md' | 'lg')}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                  >
                    <option value="sm">{isUr ? 'چھوٹا' : 'Small'}</option>
                    <option value="md">{isUr ? 'درمیانہ' : 'Medium'}</option>
                    <option value="lg">{isUr ? 'بڑا' : 'Large'}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                    <Music className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{bgMusicUrl ? (isUr ? 'میوزک بدلیں' : 'Change BG Music') : isUr ? 'بیک گراؤنڈ میوزک' : 'Add BG Music'}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setBgMusicUrl(URL.createObjectURL(f));
                          setExportedVideoUrl(null);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {bgMusicUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setBgMusicUrl(null);
                        setExportedVideoUrl(null);
                      }}
                      className="text-xs text-rose-500 hover:underline cursor-pointer"
                    >
                      {isUr ? 'ہٹائیں' : 'Remove'}
                    </button>
                  )}
                </div>

                <label className="block text-[11px] space-y-1">
                  <span className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isUr ? 'وائس اوور والیوم' : 'Voiceover Volume'}</span>
                    <span className="font-mono tabular-nums">{Math.round(voiceVolume * 100)}%</span>
                  </span>
                  <input type="range" min={0} max={1} step={0.05} value={voiceVolume} onChange={(e) => setVoiceVolume(Number(e.target.value))} className="w-full" />
                </label>

                <label className="block text-[11px] space-y-1">
                  <span className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isUr ? 'میوزک والیوم' : 'Music Volume'}</span>
                    <span className="font-mono tabular-nums">{Math.round(musicVolume * 100)}%</span>
                  </span>
                  <input type="range" min={0} max={1} step={0.05} value={musicVolume} onChange={(e) => setMusicVolume(Number(e.target.value))} className="w-full" />
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs">
              {error}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Flow Cinema Player + Direct Download + Scenes Filmstrip Grid */}
        <div className="xl:col-span-8 space-y-5">
          {/* Top Flow Cinema Player */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#090D1F] p-4 sm:p-5 space-y-3.5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Film className="w-4 h-4 text-emerald-500" />
                <span className="font-semibold text-slate-900 dark:text-white">
                  {playerView === 'mp4' && exportedVideoUrl
                    ? isUr
                      ? 'تیار شدہ Flow MP4 ویڈیو (حقیقی تصاویر + آواز)'
                      : 'Rendered Flow MP4 Video (Ready to Download)'
                    : isUr
                      ? 'Flow لائیو سنیما پری ویو'
                      : 'Flow Live Cinema Preview'}
                </span>
                {selectedScene?.visualStyle && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    {selectedScene.visualStyle === 'cartoon'
                      ? isUr
                        ? '3D کارٹون'
                        : '3D Cartoon'
                      : selectedScene.visualStyle === 'anime'
                        ? isUr
                          ? 'اینیمی'
                          : 'Anime'
                        : isUr
                          ? 'ریل انسان'
                          : 'Real Human'}
                  </span>
                )}
                {(masterVoiceoverUrl || scenes.some((s) => s.voiceoverUrl)) && (
                  <span>· {isUr ? 'آواز شامل ہے' : 'Audio Ready'}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'off', en: 'Photo/Film', ur: 'صرف تصویر' },
                      { id: 'stage', en: 'Talking Actor', ur: 'بولتا کردار' },
                      { id: 'corner', en: 'Corner Cam', ur: 'کونے میں کردار' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAvatarMode(opt.id);
                        setExportedVideoUrl(null);
                      }}
                      className={`px-2 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                        avatarMode === opt.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {isUr ? opt.ur : opt.en}
                    </button>
                  ))}
                </div>

                {exportedVideoUrl && (
                  <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPlayerView('mp4')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        playerView === 'mp4'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isUr ? 'MP4 ویڈیو' : 'MP4 Video'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayerView('canvas')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        playerView === 'canvas'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isUr ? 'ٹائم لائن' : 'Timeline'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Canvas kept mounted silently when viewing MP4 so exports work anytime */}
            <div
              className={`rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#050711] flex items-center justify-center aspect-video ${
                playerView === 'mp4' && exportedVideoUrl ? 'hidden' : ''
              }`}
            >
              <canvas ref={canvasRef} className="max-w-full max-h-full object-contain" />
            </div>

            {playerView === 'mp4' && exportedVideoUrl && (
              <div className="rounded-xl overflow-hidden border border-emerald-500/40 bg-[#050711] aspect-video flex items-center justify-center">
                <video
                  src={exportedVideoUrl}
                  controls
                  playsInline
                  muted={false}
                  onLoadedMetadata={(e) => {
                    e.currentTarget.volume = 1;
                    e.currentTarget.muted = false;
                  }}
                  className="w-full h-full object-contain"
                />
              </div>
            )}

            {/* Direct Video Download & Save-to-Gallery Action Bar directly underneath the Video */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0D132D] p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>
                  {isExporting
                    ? isUr
                      ? `آواز اور تصاویر کو ایک MP4 ویڈیو میں شامل کیا جا رہا ہے (${Math.min(100, Math.round((exportProgressSec / Math.max(1, totalDurationSec)) * 100))}%)...`
                      : `Embedding synced voice & scenes into MP4 video (${Math.min(100, Math.round((exportProgressSec / Math.max(1, totalDurationSec)) * 100))}%)...`
                    : exportedVideoUrl
                      ? exportedHasAudio
                        ? isUr
                          ? 'مکمل ویڈیو (آواز اندر شامل ہے ✓) ڈاؤن لوڈ اور گیلری میں محفوظ کرنے کے لیے تیار ہے!'
                          : 'Video with embedded voiceover ✓ is ready to watch, download & save!'
                        : isUr
                          ? 'ویڈیو تیار ہے (کچھ سینز کی آواز خالی تھی — آواز اپڈیٹ کرکے دوبارہ رینڈر کریں)۔'
                          : 'Video ready (no voice track found — add scene voice and re-render).'
                      : isUr
                        ? 'نیچے بٹن سے مکمل آواز والی MP4 ویڈیو تیار اور ڈاؤن لوڈ کریں'
                        : 'Generate and download your MP4 video with embedded voiceover'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                {exportedVideoUrl && !isExporting && (
                  <>
                    <a
                      href={exportedVideoUrl}
                      download={`hassan-ai-video-${Date.now()}.${exportedExt}`}
                      className="w-full sm:w-auto justify-center px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isUr ? `ویڈیو ڈاؤن لوڈ کریں (.${exportedExt})` : `Download Video (.${exportedExt})`}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleSaveToGallery()}
                      className="w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>{isUr ? 'گیلری میں محفوظ کریں' : 'Save to Gallery'}</span>
                    </button>
                  </>
                )}

                {!isExporting ? (
                  <button
                    type="button"
                    onClick={handleExportVideo}
                    className={`w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      exportedVideoUrl
                        ? 'bg-slate-700 hover:bg-slate-600'
                        : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>
                      {exportedVideoUrl
                        ? isUr
                          ? 'دوبارہ رینڈر کریں'
                          : 'Re-render MP4'
                        : isUr
                          ? 'MP4 ویڈیو بنائیں و ڈاؤن لوڈ کریں'
                          : 'Build & Download MP4'}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => exportAbortRef.current?.stopEarly()}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>{isUr ? 'یہیں محفوظ کریں' : 'Save Now'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportAbortRef.current?.cancel()}
                      className="px-3 py-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-medium cursor-pointer"
                    >
                      {isUr ? 'منسوخ' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Playback Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => {
                    ensurePreviewAudioCtx();
                    setPlayerView('canvas');
                    setIsPlaying((p) => !p);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-[#0D132D] border border-slate-700/60 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? (isUr ? 'روکیں' : 'Pause') : isUr ? 'پلے کریں' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => {
                    setPlayerView('canvas');
                    setIsPlaying(false);
                    setCurrentTimeSec(0);
                  }}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Restart"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatMMSS(isExporting ? exportProgressSec : currentTimeSec)} / {formatMMSS(totalDurationSec)}
                </span>
              </div>
            </div>

            {playerView === 'canvas' && (
              <input
                type="range"
                min={0}
                max={Math.max(1, totalDurationSec)}
                step={0.1}
                disabled={isExporting}
                value={isExporting ? exportProgressSec : currentTimeSec}
                onChange={(e) => setCurrentTimeSec(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            )}
          </div>

          {/* SINGLE CONTINUOUS MOVIE SUMMARY (or multi-clip strip only if user adds extra clips) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#090D1F] p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {scenes.length === 1
                    ? isUr
                      ? 'ایک مکمل مسلسل ویڈیو'
                      : 'Single Continuous Video'
                    : isUr
                      ? `مکمل ویڈیو (${scenes.length} حصے)`
                      : `Combined Video (${scenes.length} clips)`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {scenes.length === 1
                    ? (() => {
                        const shotsCount = scenes[0]?.subtitleBeats?.filter((b) => Boolean(b.imageUrl)).length || 1;
                        return isUr
                          ? `دورانیہ: ${formatMMSS(totalDurationSec)} · ${shotsCount} مختلف کرداری مناظر، مسلسل ایکشن، آواز اور سب ٹائٹلز ایک ہی ویڈیو میں شامل ہیں`
                          : `Duration: ${formatMMSS(totalDurationSec)} · ${shotsCount} unique character action shots, voiceover, and synced subtitles inside one continuous video`;
                      })()
                    : isUr
                      ? `${scenes.length} حصے · کسی بھی حصے پر کلک کریں`
                      : `${scenes.length} clips · select any clip to play or edit`}
                </p>
              </div>
              <button
                type="button"
                disabled={isExporting}
                onClick={addNewScene}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-500 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isUr ? 'مزید کلپ جوڑیں' : 'Add Extra Clip'}</span>
              </button>
            </div>

            {scenes.length === 1 && Array.isArray(scenes[0]?.subtitleBeats) && scenes[0].subtitleBeats.some((b) => Boolean(b.imageUrl)) && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {scenes[0].subtitleBeats.map((beat, bIdx) =>
                  beat.imageUrl ? (
                    <button
                      key={`shot-${bIdx}`}
                      type="button"
                      disabled={isExporting}
                      onClick={() => {
                        setPlayerView('canvas');
                        setCurrentTimeSec(beat.startSec);
                      }}
                      title={beat.actionDescription || beat.text.slice(0, 60)}
                      className="relative w-28 sm:w-32 aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 hover:border-emerald-500 shrink-0 cursor-pointer group"
                    >
                      <img
                        src={beat.imageUrl}
                        alt={beat.actionDescription || `Shot ${bIdx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-white">
                        {formatMMSS(beat.startSec)}
                      </span>
                    </button>
                  ) : null
                )}
              </div>
            )}

            {saveNote && (
              <div className="p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs">
                {saveNote}
              </div>
            )}

            {scenes.length > 1 && availableProjects.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0D132D] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <FolderPlus className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{isUr ? 'محفوظ ویڈیو مزید جوڑیں' : 'Append Saved Video'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availableProjects.slice(0, 6).map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => handleCombineProjectScenes(proj)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D1F] hover:border-emerald-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3 h-3 text-emerald-500" />
                      <span className="truncate max-w-[160px]">{proj.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {scenes.length > 1 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {timeline.map((item, idx) => {
                const s = item.scene;
                const isSelected = selectedScene?.id === s.id;
                const isCurrentlyPlayingScene = isPlaying && activePlaySceneId === s.id;
                const palette = THEME_PALETTES[s.theme] || THEME_PALETTES.indigo;

                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSceneId(s.id);
                      setPlayerView('canvas');
                      if (!isExporting) {
                        setCurrentTimeSec(item.startSec + 0.05);
                      }
                    }}
                    className={`group text-start rounded-xl overflow-hidden border transition-all cursor-pointer bg-slate-50 dark:bg-[#0D132D] ${
                      isSelected || isCurrentlyPlayingScene
                        ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                        : 'border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                    }`}
                  >
                    <div className="relative aspect-video bg-slate-950 overflow-hidden">
                      {s.mediaType === 'image' && s.mediaUrl ? (
                        <img
                          src={s.mediaUrl}
                          alt={s.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center p-2 text-center text-[11px] text-white/85 font-medium"
                          style={{
                            background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]}, ${palette[2]})`,
                          }}
                        >
                          <Sparkles className="w-4 h-4 opacity-70" />
                        </div>
                      )}

                      {(isSelected || isCurrentlyPlayingScene) && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                          <Check className="w-3 h-3" />
                        </span>
                      )}

                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono tabular-nums text-white">
                        {s.durationSec}s
                      </span>
                    </div>

                    <div className="px-2.5 py-2 flex items-center justify-between gap-1">
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {isUr ? `سین ${idx + 1}` : `Scene ${idx + 1}`}
                      </span>
                      {s.voiceoverUrl && <Volume2 className="w-3 h-3 text-emerald-500 shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
