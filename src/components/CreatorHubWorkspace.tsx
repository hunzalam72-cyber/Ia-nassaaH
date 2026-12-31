import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  Bell,
  BellRing,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  Film,
  Heart,
  Home,
  Link2,
  Lock,
  MessageCircle,
  Play,
  PlusSquare,
  Radio,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Search,
  Send,
  Share2,
  Square,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { apiRequest, getAuthToken } from '../lib/api';
import { CreatorLivePanel } from './CreatorLivePanel';
import { TikTokCameraRecorder } from './TikTokCameraRecorder';
import type {
  CreatorHubResponse,
  CreatorLiveSession,
  CreatorVideoComment,
  CreatorVideoItem,
  Language,
  UserProfile,
} from '../types/hassan';

interface CreatorHubWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
  onOpenSwitchAccount?: () => void;
}

type NavTab = 'home' | 'videos' | 'shorts' | 'live' | 'saved' | 'reposted' | 'monetize';
type PostMode = 'upload' | 'record' | 'youtube';

const MAX_VIDEO_MB = 40;
const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

function avatarColor(name: string): string {
  const palette = [
    'bg-red-600',
    'bg-slate-800',
    'bg-emerald-700',
    'bg-amber-700',
    'bg-sky-700',
    'bg-indigo-700',
    'bg-rose-700',
    'bg-teal-700',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return palette[Math.abs(hash) % palette.length];
}

function creatorInitial(name: string): string {
  const trimmed = (name || 'C').trim();
  return trimmed.slice(0, 1).toUpperCase();
}

export const CreatorHubWorkspace: React.FC<CreatorHubWorkspaceProps> = ({
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
  onOpenSwitchAccount,
}) => {
  const isUr = language === 'ur';
  const [navTab, setNavTab] = useState<NavTab>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [data, setData] = useState<CreatorHubResponse | null>(null);
  const [liveSessions, setLiveSessions] = useState<CreatorLiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Studio upload panel
  const [showUploadStudio, setShowUploadStudio] = useState(false);
  const [postMode, setPostMode] = useState<PostMode>('upload');
  const [videoFormat, setVideoFormat] = useState<'long' | 'short'>('long');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [posting, setPosting] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Direct file upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreviewUrl, setSelectedFilePreviewUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // In-app camera recorder state
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState('');
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Live streaming panel state
  const [livePanelMode, setLivePanelMode] = useState<null | { host: boolean; session: CreatorLiveSession | null }>(null);

  // Watch page & Shorts viewer state
  const [watchingVideo, setWatchingVideo] = useState<CreatorVideoItem | null>(null);
  const [watchingShortIndex, setWatchingShortIndex] = useState<number | null>(null);
  const [showShortComments, setShowShortComments] = useState(false);

  // Engagement state
  const [comments, setComments] = useState<CreatorVideoComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [subBusyId, setSubBusyId] = useState<string | null>(null);
  const [busyVideoAction, setBusyVideoAction] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const clearFlash = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<CreatorHubResponse>('/api/creator/hub');
      setData(res);
      setLiveSessions(res.liveSessions || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isUr
          ? 'ڈیٹا لوڈ کرنے میں مسئلہ آیا۔'
          : 'Failed to load Creator Hub.'
      );
    } finally {
      setLoading(false);
    }
  }, [isUr]);

  useEffect(() => {
    void loadHub();
  }, [loadHub, user?.id]);

  // Real-time lobby listener for Live Streams so newly started broadcasts appear immediately
  useEffect(() => {
    if (livePanelMode) return;
    let closed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/creator-live`);
    ws.onmessage = (ev) => {
      if (closed) return;
      try {
        const msg = JSON.parse(String(ev.data || '{}')) as {
          type?: string;
          liveSessions?: CreatorLiveSession[];
        };
        if ((msg.type === 'live:ready' || msg.type === 'live:list') && Array.isArray(msg.liveSessions)) {
          setLiveSessions(msg.liveSessions);
        }
      } catch {
        // ignore malformed packet
      }
    };
    return () => {
      closed = true;
      ws.close();
    };
  }, [livePanelMode]);

  // Camera cleanup
  const stopCameraStream = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (liveVideoRef.current) liveVideoRef.current.srcObject = null;
    setCameraActive(false);
    setIsRecording(false);
  }, []);

  useEffect(() => () => stopCameraStream(), [stopCameraStream]);
  useEffect(
    () => () => {
      if (selectedFilePreviewUrl) URL.revokeObjectURL(selectedFilePreviewUrl);
    },
    [selectedFilePreviewUrl]
  );
  useEffect(
    () => () => {
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
    },
    [recordedPreviewUrl]
  );
  useEffect(() => {
    if (!showUploadStudio || postMode !== 'record') stopCameraStream();
  }, [showUploadStudio, postMode, stopCameraStream]);

  const handleSelectVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    clearFlash();
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setErrorMsg(
        isUr
          ? `ویڈیو فائل ${MAX_VIDEO_MB} MB سے چھوٹی ہونی چاہیے۔`
          : `Video file must be under ${MAX_VIDEO_MB} MB.`
      );
      e.target.value = '';
      return;
    }
    if (selectedFilePreviewUrl) URL.revokeObjectURL(selectedFilePreviewUrl);
    const url = URL.createObjectURL(file);
    setSelectedFile(file);
    setSelectedFilePreviewUrl(url);
    // Auto-detect vertical videos as Shorts
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      if (probe.videoHeight > probe.videoWidth) setVideoFormat('short');
      else setVideoFormat('long');
    };
    probe.src = url;
    if (!newTitle.trim()) {
      const cleaned = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleaned.length >= 3) setNewTitle(cleaned.slice(0, 120));
    }
  };

  const startCamera = useCallback(
    async (mode: 'user' | 'environment' = facingMode) => {
      clearFlash();
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg(
          isUr
            ? 'آپ کا براؤزر کیمرہ ریکارڈنگ سپورٹ نہیں کرتا۔'
            : 'Camera recording is not supported on this browser.'
        );
        return;
      }
      stopCameraStream();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video:
            videoFormat === 'short'
              ? { facingMode: mode, width: { ideal: 720 }, height: { ideal: 1280 } }
              : { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true,
        });
        mediaStreamRef.current = stream;
        setCameraActive(true);
        setFacingMode(mode);
        window.requestAnimationFrame(() => {
          if (liveVideoRef.current) {
            liveVideoRef.current.srcObject = stream;
            void liveVideoRef.current.play().catch(() => {});
          }
        });
      } catch {
        setErrorMsg(
          isUr
            ? 'کیمرہ یا مائیکروفون کی اجازت نہیں ملی۔'
            : 'Camera or microphone permission was denied.'
        );
      }
    },
    [facingMode, isUr, stopCameraStream, videoFormat]
  );

  const handleStartRecording = () => {
    clearFlash();
    const stream = mediaStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') return;
    const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
    const mimeType = candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000 })
        : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data?.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || mimeType || 'video/webm' });
        if (blob.size > 0) {
          if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
          setRecordedBlob(blob);
          setRecordedPreviewUrl(URL.createObjectURL(blob));
        }
        stopCameraStream();
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setRecordSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= 180) {
            recorderRef.current?.stop();
            return 180;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg(isUr ? 'ریکارڈنگ شروع نہیں ہو سکی۔' : 'Could not start recording.');
    }
  };

  const handleStopRecording = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleRetake = () => {
    if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
    setRecordedBlob(null);
    setRecordedPreviewUrl('');
    setRecordSeconds(0);
    void startCamera(facingMode);
  };

  const uploadBinaryVideo = useCallback(
    (blob: Blob, title: string, description: string, format: 'long' | 'short'): Promise<CreatorVideoItem> =>
      new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/creator/upload', true);
        const token = getAuthToken();
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
        xhr.setRequestHeader('X-Video-Title', encodeURIComponent(title));
        xhr.setRequestHeader('X-Video-Description', encodeURIComponent(description));
        xhr.setRequestHeader('X-Video-Format', format);

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setUploadPct(Math.round((ev.loaded / ev.total) * 100));
          }
        };
        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300 && parsed.video) {
              resolve(parsed.video as CreatorVideoItem);
            } else {
              reject(new Error(parsed.error || `Upload failed (${xhr.status}).`));
            }
          } catch {
            reject(new Error(`Upload failed (${xhr.status}).`));
          }
        };
        xhr.onerror = () => reject(new Error(isUr ? 'نیٹ ورک خرابی سے اپ لوڈ رک گیا۔' : 'Network error during upload.'));
        xhr.send(blob);
      }),
    [isUr]
  );

  const prependVideo = (created: CreatorVideoItem) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            videos: [created, ...prev.videos],
            myStats: prev.myStats ? { ...prev.myStats, videosCount: prev.myStats.videosCount + 1 } : prev.myStats,
          }
        : prev
    );
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFlash();
    if (!user) {
      onRequireAuth();
      return;
    }
    const cleanTitle = newTitle.trim();
    const cleanDesc = newDesc.trim();
    if (cleanTitle.length < 3) {
      setErrorMsg(isUr ? 'کم از کم 3 حروف کا عنوان لکھیں۔' : 'Please enter a title (at least 3 characters).');
      return;
    }
    setPosting(true);
    setUploadPct(0);
    try {
      let createdVideo: CreatorVideoItem;
      if (postMode === 'upload') {
        if (!selectedFile) {
          setErrorMsg(isUr ? 'پہلے ویڈیو فائل منتخب کریں۔' : 'Select a video file first.');
          setPosting(false);
          return;
        }
        createdVideo = await uploadBinaryVideo(selectedFile, cleanTitle, cleanDesc, videoFormat);
        if (selectedFilePreviewUrl) URL.revokeObjectURL(selectedFilePreviewUrl);
        setSelectedFile(null);
        setSelectedFilePreviewUrl('');
        if (fileInputRef.current) fileInputRef.current.value = '';
      } else if (postMode === 'record') {
        if (!recordedBlob) {
          setErrorMsg(isUr ? 'پہلے ویڈیو ریکارڈ کریں۔' : 'Record a video first.');
          setPosting(false);
          return;
        }
        createdVideo = await uploadBinaryVideo(recordedBlob, cleanTitle, cleanDesc, videoFormat);
        if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
        setRecordedBlob(null);
        setRecordedPreviewUrl('');
        setRecordSeconds(0);
      } else {
        const res = await apiRequest<{ video: CreatorVideoItem }>('/api/creator/videos', {
          method: 'POST',
          body: JSON.stringify({
            title: cleanTitle,
            videoUrl: newVideoUrl.trim(),
            description: cleanDesc,
            videoFormat,
          }),
        });
        createdVideo = res.video;
        setNewVideoUrl('');
      }
      prependVideo(createdVideo);
      setNewTitle('');
      setNewDesc('');
      setUploadPct(0);
      setShowUploadStudio(false);
      setNavTab(createdVideo.videoFormat === 'short' ? 'shorts' : 'videos');
      setSuccessMsg(
        createdVideo.videoFormat === 'short'
          ? isUr
            ? 'آپ کی شارٹ ویڈیو شائع ہو گئی!'
            : 'Your Short is now live!'
          : isUr
          ? 'آپ کی لانگ ویڈیو شائع ہو گئی!'
          : 'Your video is now live!'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isUr ? 'ویڈیو پوسٹ نہیں ہو سکی۔' : 'Failed to publish video.');
    } finally {
      setPosting(false);
    }
  };

  const handleSaveReplayBlob = useCallback(
    async (blob: Blob, title: string, description: string, format: 'long' | 'short') => {
      const created = await uploadBinaryVideo(blob, title, description, format);
      prependVideo(created);
      setSuccessMsg(isUr ? 'لائیو ری پلے آپ کے چینل پر شائع ہو گیا!' : 'Live replay published to your channel!');
    },
    [isUr, uploadBinaryVideo]
  );

  // Filtered collections
  const allVideos = data?.videos || [];
  const matchesQuery = useCallback(
    (v: CreatorVideoItem) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.creatorName.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
      );
    },
    [searchQuery]
  );

  const filteredAll = useMemo(() => allVideos.filter(matchesQuery), [allVideos, matchesQuery]);
  const longVideos = useMemo(() => filteredAll.filter((v) => v.videoFormat !== 'short'), [filteredAll]);
  const shortVideos = useMemo(() => filteredAll.filter((v) => v.videoFormat === 'short'), [filteredAll]);
  const savedVideos = useMemo(() => filteredAll.filter((v) => v.savedByMe), [filteredAll]);
  const repostedVideos = useMemo(() => filteredAll.filter((v) => v.repostedByMe), [filteredAll]);

  const applyUpdatedVideo = useCallback((updated: CreatorVideoItem) => {
    setData((prev) =>
      prev ? { ...prev, videos: prev.videos.map((v) => (v.id === updated.id ? updated : v)) } : prev
    );
    setWatchingVideo((prev) => (prev?.id === updated.id ? updated : prev));
  }, []);

  const loadComments = useCallback(async (videoId: string) => {
    setLoadingComments(true);
    try {
      const res = await apiRequest<{ comments: CreatorVideoComment[] }>(
        `/api/creator/videos/${encodeURIComponent(videoId)}/comments`
      );
      setComments(res.comments || []);
    } catch {
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  }, []);

  const trackView = useCallback(
    async (videoId: string) => {
      try {
        const res = await apiRequest<{ counted: boolean; creatorCredited: boolean; video: CreatorVideoItem }>(
          `/api/creator/videos/${encodeURIComponent(videoId)}/view`,
          { method: 'POST' }
        );
        applyUpdatedVideo(res.video);
      } catch {
        // ignore soft view tracking errors
      }
    },
    [applyUpdatedVideo]
  );

  const openVideo = useCallback(
    (video: CreatorVideoItem) => {
      clearFlash();
      setLivePanelMode(null);
      setShowUploadStudio(false);
      if (video.videoFormat === 'short') {
        const idx = shortVideos.findIndex((s) => s.id === video.id);
        setWatchingVideo(null);
        setWatchingShortIndex(idx >= 0 ? idx : 0);
        setShowShortComments(false);
      } else {
        setWatchingShortIndex(null);
        setWatchingVideo(video);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      setCommentDraft('');
      void loadComments(video.id);
      void trackView(video.id);
    },
    [loadComments, shortVideos, trackView]
  );

  // Auto-open shared deep link (?video=<id>)
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current || !data || data.videos.length === 0) return;
    if (typeof window === 'undefined') return;
    const vid = new URLSearchParams(window.location.search).get('video');
    if (vid) {
      const found = data.videos.find((v) => v.id === vid);
      if (found) {
        deepLinkHandledRef.current = true;
        openVideo(found);
      }
    }
  }, [data, openVideo]);

  const activeShort =
    watchingShortIndex !== null && shortVideos[watchingShortIndex]
      ? shortVideos[watchingShortIndex]
      : null;

  const moveShort = (dir: -1 | 1) => {
    if (watchingShortIndex === null || shortVideos.length === 0) return;
    const nextIdx = (watchingShortIndex + dir + shortVideos.length) % shortVideos.length;
    setWatchingShortIndex(nextIdx);
    setShowShortComments(false);
    setCommentDraft('');
    const next = shortVideos[nextIdx];
    if (next) {
      void loadComments(next.id);
      void trackView(next.id);
    }
  };

  // Social engagement handlers
  const handleLike = async (videoId: string) => {
    if (!user) return onRequireAuth();
    setBusyVideoAction(`like:${videoId}`);
    try {
      const res = await apiRequest<{ liked: boolean; video: CreatorVideoItem }>(
        `/api/creator/videos/${encodeURIComponent(videoId)}/like`,
        { method: 'POST' }
      );
      applyUpdatedVideo(res.video);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update like.');
    } finally {
      setBusyVideoAction(null);
    }
  };

  const handleRepost = async (videoId: string) => {
    if (!user) return onRequireAuth();
    setBusyVideoAction(`repost:${videoId}`);
    try {
      const res = await apiRequest<{ reposted: boolean; video: CreatorVideoItem }>(
        `/api/creator/videos/${encodeURIComponent(videoId)}/repost`,
        { method: 'POST' }
      );
      applyUpdatedVideo(res.video);
      setSuccessMsg(
        res.reposted
          ? isUr
            ? 'ویڈیو ری پوسٹ ہو گئی!'
            : 'Video reposted!'
          : isUr
          ? 'ری پوسٹ ہٹا دیا گیا۔'
          : 'Repost removed.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not repost video.');
    } finally {
      setBusyVideoAction(null);
    }
  };

  const handleSave = async (videoId: string) => {
    if (!user) return onRequireAuth();
    setBusyVideoAction(`save:${videoId}`);
    try {
      const res = await apiRequest<{ saved: boolean; video: CreatorVideoItem }>(
        `/api/creator/videos/${encodeURIComponent(videoId)}/save`,
        { method: 'POST' }
      );
      applyUpdatedVideo(res.video);
      setSuccessMsg(
        res.saved
          ? isUr
            ? 'ویڈیو سیو ہو گئی!'
            : 'Saved to your library!'
          : isUr
          ? 'سیو لسٹ سے ہٹا دی گئی۔'
          : 'Removed from Saved.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save video.');
    } finally {
      setBusyVideoAction(null);
    }
  };

  const handleShare = async (video: CreatorVideoItem) => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?tool=creator-hub&video=${encodeURIComponent(video.id)}`
        : video.videoUrl;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: video.title, text: `${video.title} — ${video.creatorName}`, url: shareUrl });
        return;
      }
    } catch {
      // cancelled
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSuccessMsg(isUr ? 'ویڈیو کا لنک کاپی ہو گیا!' : 'Video link copied!');
    } catch {
      setErrorMsg(isUr ? 'لنک کاپی نہیں ہو سکا۔' : 'Could not copy link.');
    }
  };

  const handleDownloadVideo = (video: CreatorVideoItem) => {
    clearFlash();
    if (video.mediaType === 'upload' && video.videoUrl) {
      const safeName = video.title
        .replace(/[^a-zA-Z0-9._\-\s]/g, '')
        .replace(/\s+/g, '_')
        .slice(0, 50);
      const sep = video.videoUrl.includes('?') ? '&' : '?';
      const downloadUrl = `${video.videoUrl}${sep}download=1${safeName ? `&name=${encodeURIComponent(safeName)}` : ''}`;
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = safeName || 'video';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setSuccessMsg(isUr ? 'ویڈیو ڈاؤن لوڈ شروع ہو گئی!' : 'Video download started!');
      return;
    }
    setErrorMsg(
      isUr
        ? 'یوٹیوب ایمبیڈ لنک براہِ راست ڈاؤن لوڈ نہیں ہو سکتا۔ صرف ایپ میں اپلوڈ یا ریکارڈ کی گئی ویڈیوز ڈاؤن لوڈ ہوتی ہیں۔'
        : 'External YouTube embeds cannot be downloaded directly. In-app uploaded or recorded videos can be downloaded.'
    );
  };

  const handleSubscribe = async (creatorId: string) => {
    if (!user) return onRequireAuth();
    if (user.id === creatorId) return;
    setSubBusyId(creatorId);
    try {
      const res = await apiRequest<{ subscribed: boolean; subscribersCount: number }>(
        `/api/creator/${encodeURIComponent(creatorId)}/subscribe`,
        { method: 'POST' }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              videos: prev.videos.map((v) =>
                v.userId === creatorId
                  ? { ...v, creatorSubscribed: res.subscribed, creatorSubscribers: res.subscribersCount }
                  : v
              ),
            }
          : prev
      );
      setWatchingVideo((prev) =>
        prev && prev.userId === creatorId
          ? { ...prev, creatorSubscribed: res.subscribed, creatorSubscribers: res.subscribersCount }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update subscription.');
    } finally {
      setSubBusyId(null);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    try {
      await apiRequest(`/api/creator/videos/${encodeURIComponent(videoId)}`, { method: 'DELETE' });
      setData((prev) => (prev ? { ...prev, videos: prev.videos.filter((v) => v.id !== videoId) } : prev));
      if (watchingVideo?.id === videoId) setWatchingVideo(null);
      if (activeShort?.id === videoId) setWatchingShortIndex(null);
      setSuccessMsg(isUr ? 'ویڈیو ڈیلیٹ کر دی گئی۔' : 'Video deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete video.');
    }
  };

  const handlePostComment = async (e: React.FormEvent, targetVideo: CreatorVideoItem) => {
    e.preventDefault();
    if (!user) return onRequireAuth();
    const text = commentDraft.trim();
    if (!text) return;
    setPostingComment(true);
    try {
      const res = await apiRequest<{ comment: CreatorVideoComment; video: CreatorVideoItem }>(
        `/api/creator/videos/${encodeURIComponent(targetVideo.id)}/comments`,
        { method: 'POST', body: JSON.stringify({ body: text }) }
      );
      setComments((prev) => [res.comment, ...prev]);
      applyUpdatedVideo(res.video);
      setCommentDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string, targetVideo: CreatorVideoItem) => {
    try {
      await apiRequest(`/api/creator/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      applyUpdatedVideo({ ...targetVideo, commentsCount: Math.max(0, targetVideo.commentsCount - 1) });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete comment.');
    }
  };

  const referralUrl = useMemo(() => {
    const code = data?.myStats?.referralCode || user?.referralCode || '';
    if (!code || typeof window === 'undefined') return '';
    return `${window.location.origin}/?ref=${encodeURIComponent(code)}`;
  }, [data?.myStats?.referralCode, user?.referralCode]);

  const handleCopyReferral = async () => {
    if (!referralUrl) return;
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // ignore
    }
  };

  const targets = data?.monetizationTargets ?? { subscribers: 100, referrals: 20, views: 1000 };
  const mySubs = data?.myStats?.subscribersCount ?? 0;
  const myRefs = data?.myStats?.referralsCount ?? user?.referralsCount ?? 0;
  const myViews = data?.myStats?.totalViews ?? 0;
  const subsPct = Math.min(100, Math.round((mySubs / targets.subscribers) * 100));
  const refsPct = Math.min(100, Math.round((myRefs / targets.referrals) * 100));
  const viewsPct = Math.min(100, Math.round((myViews / targets.views) * 100));
  const isMonetized = Boolean(data?.myStats?.monetized);

  // Reusable YouTube-style 16:9 video card
  const renderLongVideoCard = (video: CreatorVideoItem) => {
    const isUpload = video.mediaType === 'upload';
    return (
      <article key={video.id} className="group flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => openVideo(video)}
          className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-900 text-start cursor-pointer"
        >
          {isUpload ? (
            <video
              src={`${video.videoUrl}#t=0.5`}
              preload="metadata"
              muted
              playsInline
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            />
          ) : (
            <img
              src={video.thumbnailUrl}
              alt={video.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            />
          )}
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
            <span className="w-11 h-11 rounded-full bg-black/75 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </span>
          </div>
          {!isUpload && (
            <span className="absolute bottom-2 end-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-semibold">
              YT
            </span>
          )}
        </button>

        <div className="flex items-start gap-2.5">
          <div
            className={`w-9 h-9 rounded-full shrink-0 text-white text-sm font-bold flex items-center justify-center ${avatarColor(
              video.creatorName
            )}`}
          >
            {creatorInitial(video.creatorName)}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <button
              type="button"
              onClick={() => openVideo(video)}
              className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 text-start leading-snug hover:text-red-600 dark:hover:text-red-400"
            >
              {video.title}
            </button>
            <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400">
              <span className="truncate">{video.creatorName}</span>
              {video.creatorMonetized && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatCompact(video.viewsCount)} {isUr ? 'ویوز' : 'views'} ·{' '}
              {formatCompact(video.likesCount)} {isUr ? 'لائک' : 'likes'} ·{' '}
              {new Date(video.createdAt).toLocaleDateString()}
            </div>
          </div>
        </div>
      </article>
    );
  };

  // Reusable YouTube-style 9:16 Short card
  const renderShortCard = (video: CreatorVideoItem) => {
    const isUpload = video.mediaType === 'upload';
    return (
      <article key={video.id} className="group flex flex-col gap-2">
        <button
          type="button"
          onClick={() => openVideo(video)}
          className="relative aspect-[9/16] w-full rounded-xl overflow-hidden bg-slate-900 text-start cursor-pointer"
        >
          {isUpload ? (
            <video
              src={`${video.videoUrl}#t=0.5`}
              preload="metadata"
              muted
              playsInline
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <img
              src={video.thumbnailUrl}
              alt={video.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 flex flex-col justify-end">
            <div className="text-xs font-semibold text-white line-clamp-2 leading-snug">{video.title}</div>
            <div className="text-[11px] text-white/80 tabular-nums mt-0.5">
              {formatCompact(video.viewsCount)} {isUr ? 'ویوز' : 'views'}
            </div>
          </div>
        </button>
      </article>
    );
  };

  // Reusable Live session card
  const renderLiveCard = (s: CreatorLiveSession) => (
    <button
      key={s.id}
      type="button"
      onClick={() => {
        clearFlash();
        setWatchingVideo(null);
        setWatchingShortIndex(null);
        setLivePanelMode({ host: false, session: s });
      }}
      className="group flex flex-col gap-2.5 text-start cursor-pointer"
    >
      <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-slate-950 border border-red-500/40">
        {s.thumbnailData ? (
          <img src={s.thumbnailData} alt={s.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
            <Radio className="w-8 h-8 text-red-500" />
            <span className="text-xs">{s.creatorName}</span>
          </div>
        )}
        <div className="absolute top-2 start-2 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            LIVE
          </span>
          <span className="px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-semibold tabular-nums">
            {s.viewersCount} {isUr ? 'ناظرین' : 'watching'}
          </span>
          {(s.giftsCredits ?? 0) > 0 && (
            <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
              🎁 {s.giftsCredits} Cr
            </span>
          )}
        </div>
      </div>
      <div className="flex items-start gap-2.5">
        <div
          className={`w-9 h-9 rounded-full shrink-0 text-white text-sm font-bold flex items-center justify-center ${avatarColor(
            s.creatorName
          )}`}
        >
          {creatorInitial(s.creatorName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">{s.title}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{s.creatorName}</div>
        </div>
      </div>
    </button>
  );

  // Reusable comments thread for watch page / Shorts drawer
  const renderCommentsBlock = (targetVideo: CreatorVideoItem) => (
    <div className="space-y-3">
      <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
        {isUr ? `${targetVideo.commentsCount} کمنٹس` : `${targetVideo.commentsCount} Comments`}
      </div>
      <form onSubmit={(e) => void handlePostComment(e, targetVideo)} className="flex gap-2">
        <input
          type="text"
          value={commentDraft}
          onChange={(e) => setCommentDraft(e.target.value)}
          maxLength={500}
          placeholder={
            user
              ? isUr
                ? 'کمنٹ لکھیں...'
                : 'Add a comment...'
              : isUr
              ? 'کمنٹ کے لیے لاگ ان کریں'
              : 'Sign in to comment...'
          }
          className="flex-1 min-w-0 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2 text-sm text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          disabled={postingComment || !commentDraft.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{isUr ? 'بھیجیں' : 'Post'}</span>
        </button>
      </form>
      {loadingComments ? (
        <div className="text-xs text-slate-500 py-2">{isUr ? 'لوڈ ہو رہا ہے...' : 'Loading comments...'}</div>
      ) : comments.length === 0 ? (
        <div className="text-xs text-slate-500 py-2">
          {isUr ? 'ابھی کوئی کمنٹ نہیں۔ پہلا کمنٹ آپ کریں۔' : 'No comments yet. Be the first to reply.'}
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          {comments.map((c) => {
            const canDel = Boolean(user && (user.id === c.userId || user.role === 'admin'));
            return (
              <div key={c.id} className="flex items-start gap-2.5">
                <div
                  className={`w-8 h-8 rounded-full shrink-0 text-white text-xs font-bold flex items-center justify-center ${avatarColor(
                    c.userName
                  )}`}
                >
                  {creatorInitial(c.userName)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white me-2">{c.userName}</span>
                    <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 break-words mt-0.5">{c.body}</p>
                </div>
                {canDel && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteComment(c.id, targetVideo)}
                    className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                    title={isUr ? 'ڈیلیٹ' : 'Delete'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-5" dir={isUr ? 'rtl' : 'ltr'}>
      {/* YouTube-Style Top Control Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isUr ? 'ویڈیوز، شارٹس یا کریئیٹرز تلاش کریں...' : 'Search videos, shorts, or creators'}
              className="w-full rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 ps-10 pe-4 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => {
              clearFlash();
              if (onOpenSwitchAccount) {
                onOpenSwitchAccount();
              } else {
                onRequireAuth();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4 text-indigo-500" />
            <span>{isUr ? 'اکاؤنٹ بدلیں' : 'Switch Account'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearFlash();
              if (!user) return onRequireAuth();
              setWatchingVideo(null);
              setWatchingShortIndex(null);
              setLivePanelMode(null);
              setShowUploadStudio((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <PlusSquare className="w-4 h-4" />
            <span>{isUr ? 'اپ لوڈ / بنائیں' : 'Create'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearFlash();
              if (!user) return onRequireAuth();
              setWatchingVideo(null);
              setWatchingShortIndex(null);
              setShowUploadStudio(false);
              setLivePanelMode({ host: true, session: null });
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Radio className="w-4 h-4" />
            <span>{isUr ? 'لائیو آئیں' : 'Go Live'}</span>
          </button>
        </div>
      </div>

      {/* Flash Alerts */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* YouTube-Style Horizontal Navigation Bar */}
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { key: 'home', label: isUr ? 'ہوم' : 'Home', icon: Home },
            { key: 'videos', label: isUr ? 'لانگ ویڈیوز' : 'Videos', icon: Video },
            { key: 'shorts', label: isUr ? 'شارٹس' : 'Shorts', icon: Film },
            {
              key: 'live',
              label: isUr ? `لائیو (${liveSessions.length})` : `Live (${liveSessions.length})`,
              icon: Radio,
            },
            { key: 'saved', label: isUr ? 'سیو شدہ' : 'Saved', icon: Bookmark },
            { key: 'reposted', label: isUr ? 'ری پوسٹ' : 'Reposted', icon: Repeat2 },
            { key: 'monetize', label: isUr ? 'مونیٹائزیشن' : 'Monetization', icon: Award },
          ] as Array<{ key: NavTab; label: string; icon: React.FC<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = !watchingVideo && watchingShortIndex === null && !livePanelMode && navTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                clearFlash();
                setWatchingVideo(null);
                setWatchingShortIndex(null);
                setLivePanelMode(null);
                setShowUploadStudio(false);
                setNavTab(item.key);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className={`w-4 h-4 ${item.key === 'live' && liveSessions.length > 0 ? 'text-red-500' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ACTIVE LIVE BROADCAST / VIEWER */}
      {livePanelMode && (
        <CreatorLivePanel
          language={language}
          user={user}
          activeSession={livePanelMode.session}
          startHosting={livePanelMode.host}
          initialFormat={videoFormat}
          onClose={() => {
            setLivePanelMode(null);
            setNavTab('live');
            void loadHub();
          }}
          onRequireAuth={onRequireAuth}
          onCreditsUpdated={onCreditsUpdated}
          onSessionsUpdated={setLiveSessions}
          onSwitchToRecord={(fmt) => {
            setVideoFormat(fmt);
            setLivePanelMode(null);
            setWatchingVideo(null);
            setWatchingShortIndex(null);
            setPostMode('record');
            setShowUploadStudio(true);
          }}
          onSaveReplayBlob={handleSaveReplayBlob}
        />
      )}

      {/* UPLOAD / RECORD STUDIO */}
      {showUploadStudio && !livePanelMode && (
        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {isUr ? 'نئی ویڈیو یا شارٹ اپ لوڈ کریں' : 'Upload or Record a Video / Short'}
            </h2>
            <button
              type="button"
              onClick={() => setShowUploadStudio(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Format selector: Long vs Short */}
          <div className="grid grid-cols-2 gap-2 max-w-md">
            <button
              type="button"
              onClick={() => setVideoFormat('long')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                videoFormat === 'long'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {isUr ? 'لانگ ویڈیو (16:9)' : 'Long Video (16:9)'}
            </button>
            <button
              type="button"
              onClick={() => setVideoFormat('short')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                videoFormat === 'short'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {isUr ? 'شارٹ ویڈیو (9:16)' : 'Short Video (9:16)'}
            </button>
          </div>

          {/* 3 Input Modes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { key: 'upload', label: isUr ? 'گیلری سے اپ لوڈ' : 'Upload File', icon: Upload },
                { key: 'record', label: isUr ? 'کیمرے سے ریکارڈ' : 'Record Now', icon: Camera },
                { key: 'youtube', label: isUr ? 'یوٹیوب لنک (اختیاری)' : 'YouTube Link', icon: Link2 },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              const active = postMode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    clearFlash();
                    setPostMode(m.key);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {postMode === 'upload' && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.ogg"
                onChange={handleSelectVideoFile}
                className="hidden"
                id="creator-yt-file-input"
              />
              {!selectedFile ? (
                <label
                  htmlFor="creator-yt-file-input"
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 p-7 cursor-pointer hover:border-red-500 transition-colors text-center"
                >
                  <Upload className="w-8 h-8 text-red-500" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {isUr ? 'ویڈیو منتخب کرنے کے لیے کلک کریں' : 'Click to pick a video from your device'}
                  </span>
                  <span className="text-xs text-slate-500">
                    MP4, WebM, MOV, OGG · {isUr ? `${MAX_VIDEO_MB} MB تک` : `Max ${MAX_VIDEO_MB} MB`}
                  </span>
                </label>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-black">
                  <video src={selectedFilePreviewUrl} controls playsInline className="w-full max-h-72 object-contain mx-auto" />
                  <div className="flex items-center justify-between gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-950 text-xs">
                    <span className="truncate font-medium">
                      {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(1)} MB)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedFilePreviewUrl) URL.revokeObjectURL(selectedFilePreviewUrl);
                        setSelectedFile(null);
                        setSelectedFilePreviewUrl('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="text-rose-600 font-semibold"
                    >
                      {isUr ? 'ہٹائیں' : 'Remove'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {postMode === 'record' && (
            <div>
              {recordedPreviewUrl && recordedBlob ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-black">
                  <video src={recordedPreviewUrl} controls playsInline className="w-full max-h-80 object-contain mx-auto" />
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-950 text-white text-xs">
                    <span className="font-semibold text-emerald-400 tabular-nums">
                      {formatTimer(recordSeconds)} · {(recordedBlob.size / (1024 * 1024)).toFixed(1)} MB ·{' '}
                      {videoFormat === 'short' ? '9:16 Short' : '16:9 Long'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
                          const a = document.createElement('a');
                          a.href = recordedPreviewUrl;
                          a.download = `hassan-ai-${videoFormat}-${Date.now()}.${ext}`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {isUr ? 'ڈاؤن لوڈ' : 'Download'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
                          setRecordedBlob(null);
                          setRecordedPreviewUrl('');
                          setRecordSeconds(0);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-semibold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {isUr ? 'دوبارہ' : 'Retake'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <TikTokCameraRecorder
                  language={language}
                  format={videoFormat}
                  onFormatChange={setVideoFormat}
                  onVideoReady={(blob, durationSec, chosenFormat) => {
                    if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
                    setRecordedBlob(blob);
                    setRecordedPreviewUrl(URL.createObjectURL(blob));
                    setRecordSeconds(durationSec);
                    setVideoFormat(chosenFormat);
                    setSuccessMsg(
                      isUr
                        ? 'ویڈیو تیار ہے! اب عنوان لکھ کر شائع کریں۔'
                        : 'Video ready! Add a title and hit Publish.'
                    );
                  }}
                  onOpenGallery={() => {
                    setPostMode('upload');
                    window.setTimeout(() => {
                      fileInputRef.current?.click();
                    }, 80);
                  }}
                  onSwitchToLive={(fmt) => {
                    clearFlash();
                    if (!user) return onRequireAuth();
                    setVideoFormat(fmt);
                    setShowUploadStudio(false);
                    setWatchingVideo(null);
                    setWatchingShortIndex(null);
                    setLivePanelMode({ host: true, session: null });
                  }}
                />
              )}
            </div>
          )}

          {postMode === 'youtube' && (
            <input
              type="text"
              value={newVideoUrl}
              onChange={(e) => setNewVideoUrl(e.target.value)}
              required={postMode === 'youtube'}
              placeholder="https://youtube.com/watch?v=... or https://youtube.com/shorts/..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              maxLength={140}
              required
              placeholder={isUr ? 'عنوان لکھیں *' : 'Video or Short title *'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              maxLength={600}
              placeholder={isUr ? 'تفصیل (اختیاری)' : 'Description (optional)'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {posting && postMode !== 'youtube' && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-500 tabular-nums">
                <span>{isUr ? 'اپ لوڈ ہو رہی ہے...' : 'Uploading...'}</span>
                <span>{uploadPct}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-red-600 transition-all" style={{ width: `${uploadPct}%` }} />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={posting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              <span>{posting ? (isUr ? 'شائع ہو رہا ہے...' : 'Publishing...') : isUr ? 'شائع کریں' : 'Publish'}</span>
            </button>
          </div>
        </form>
      )}

      {/* YOUTUBE-STYLE 2-COLUMN WATCH PAGE */}
      {watchingVideo && !livePanelMode && (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setWatchingVideo(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isUr ? 'فیڈ پر واپس جائیں' : 'Back to feed'}</span>
          </button>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black">
                {watchingVideo.mediaType === 'upload' ? (
                  <video src={watchingVideo.videoUrl} controls autoPlay playsInline className="w-full h-full bg-black" />
                ) : (
                  <iframe
                    src={`https://www.youtube.com/embed/${encodeURIComponent(watchingVideo.youtubeVideoId)}?rel=0&autoplay=1`}
                    title={watchingVideo.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                )}
              </div>

              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                {watchingVideo.title}
              </h1>

              {/* Channel row + all 6 actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full shrink-0 text-white font-bold flex items-center justify-center ${avatarColor(
                      watchingVideo.creatorName
                    )}`}
                  >
                    {creatorInitial(watchingVideo.creatorName)}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1 truncate">
                      <span>{watchingVideo.creatorName}</span>
                      {watchingVideo.creatorMonetized && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatCompact(watchingVideo.creatorSubscribers)} {isUr ? 'سبسکرائبر' : 'subscribers'}
                    </div>
                  </div>
                  {(!user || user.id !== watchingVideo.userId) && (
                    <button
                      type="button"
                      disabled={subBusyId === watchingVideo.userId}
                      onClick={() => void handleSubscribe(watchingVideo.userId)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold ms-2 shrink-0 ${
                        watchingVideo.creatorSubscribed
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'bg-red-600 hover:bg-red-700 text-white'
                      }`}
                    >
                      {watchingVideo.creatorSubscribed ? (
                        <>
                          <BellRing className="w-3.5 h-3.5" />
                          <span>{isUr ? 'سبسکرائبڈ' : 'Subscribed'}</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-3.5 h-3.5" />
                          <span>{isUr ? 'سبسکرائب' : 'Subscribe'}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <button
                    type="button"
                    disabled={busyVideoAction === `like:${watchingVideo.id}`}
                    onClick={() => void handleLike(watchingVideo.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-semibold ${
                      watchingVideo.likedByMe
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${watchingVideo.likedByMe ? 'fill-current' : ''}`} />
                    <span>{formatCompact(watchingVideo.likesCount)}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyVideoAction === `repost:${watchingVideo.id}`}
                    onClick={() => void handleRepost(watchingVideo.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-semibold ${
                      watchingVideo.repostedByMe
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Repeat2 className="w-4 h-4" />
                    <span>{isUr ? 'ری پوسٹ' : 'Repost'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShare(watchingVideo)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>{isUr ? 'شیئر' : 'Share'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyVideoAction === `save:${watchingVideo.id}`}
                    onClick={() => void handleSave(watchingVideo.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-semibold ${
                      watchingVideo.savedByMe
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${watchingVideo.savedByMe ? 'fill-current' : ''}`} />
                    <span>{watchingVideo.savedByMe ? (isUr ? 'سیو شدہ' : 'Saved') : isUr ? 'سیو' : 'Save'}</span>
                  </button>

                  {watchingVideo.mediaType === 'upload' && (
                    <button
                      type="button"
                      onClick={() => handleDownloadVideo(watchingVideo)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isUr ? 'ڈاؤن لوڈ' : 'Download'}</span>
                    </button>
                  )}

                  {user && (user.id === watchingVideo.userId || user.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteVideo(watchingVideo.id)}
                      className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-600"
                      title={isUr ? 'ڈیلیٹ' : 'Delete'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Description box */}
              <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-4 space-y-1 text-sm">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  {formatCompact(watchingVideo.viewsCount)} {isUr ? 'ویوز' : 'views'} ·{' '}
                  {new Date(watchingVideo.createdAt).toLocaleDateString()}
                  {watchingVideo.creditsEarned > 0 && ` · +${watchingVideo.creditsEarned} Cr`}
                </div>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                  {watchingVideo.description ||
                    (isUr ? 'کریئیٹر کی شیئر کردہ ویڈیو۔' : 'Community uploaded video.')}
                </p>
              </div>

              {/* Comments thread */}
              <div className="pt-2">{renderCommentsBlock(watchingVideo)}</div>
            </div>

            {/* Right Rail: Up Next Videos */}
            <aside className="lg:col-span-4 space-y-3">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {isUr ? 'اگلی ویڈیوز' : 'Up Next'}
              </div>
              <div className="space-y-3">
                {allVideos
                  .filter((v) => v.id !== watchingVideo.id)
                  .slice(0, 12)
                  .map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => openVideo(v)}
                      className="w-full flex gap-2.5 text-start group cursor-pointer"
                    >
                      <div className="relative w-40 aspect-video rounded-lg overflow-hidden bg-slate-900 shrink-0">
                        {v.mediaType === 'upload' ? (
                          <video src={`${v.videoUrl}#t=0.5`} preload="metadata" muted playsInline className="w-full h-full object-cover" />
                        ) : (
                          <img src={v.thumbnailUrl} alt={v.title} loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 group-hover:text-red-600 dark:group-hover:text-red-400">
                          {v.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{v.creatorName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatCompact(v.viewsCount)} {isUr ? 'ویوز' : 'views'}
                        </div>
                      </div>
                    </button>
                  ))}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* VERTICAL YOUTUBE SHORTS PLAYER */}
      {activeShort && !livePanelMode && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setWatchingShortIndex(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isUr ? 'شارٹس پر واپس' : 'Back to Shorts'}</span>
          </button>

          <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-5">
            <div className="flex items-center gap-3">
              <div className="relative w-[320px] sm:w-[360px] aspect-[9/16] rounded-2xl overflow-hidden bg-black shadow-xl">
                {activeShort.mediaType === 'upload' ? (
                  <video
                    key={activeShort.id}
                    src={activeShort.videoUrl}
                    controls
                    autoPlay
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <iframe
                    key={activeShort.id}
                    src={`https://www.youtube.com/embed/${encodeURIComponent(activeShort.youtubeVideoId)}?rel=0&autoplay=1&loop=1`}
                    title={activeShort.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none">
                  <div className="flex items-center gap-2 pointer-events-auto">
                    <div
                      className={`w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center ${avatarColor(
                        activeShort.creatorName
                      )}`}
                    >
                      {creatorInitial(activeShort.creatorName)}
                    </div>
                    <span className="text-xs font-bold text-white">{activeShort.creatorName}</span>
                    {(!user || user.id !== activeShort.userId) && (
                      <button
                        type="button"
                        onClick={() => void handleSubscribe(activeShort.userId)}
                        className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold"
                      >
                        {activeShort.creatorSubscribed ? (isUr ? 'سبسکرائبڈ' : 'Subscribed') : isUr ? 'سبسکرائب' : 'Subscribe'}
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-white font-medium mt-2 line-clamp-2">{activeShort.title}</p>
                </div>
              </div>

              {/* Right-side vertical Shorts action stack */}
              <div className="flex flex-col items-center gap-3 text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                <button
                  type="button"
                  onClick={() => moveShort(-1)}
                  className="p-2.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                  aria-label="Previous Short"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleLike(activeShort.id)}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={`p-3 rounded-full ${
                      activeShort.likedByMe ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <Heart className={`w-5 h-5 ${activeShort.likedByMe ? 'fill-current' : ''}`} />
                  </span>
                  <span>{formatCompact(activeShort.likesCount)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowShortComments((p) => !p)}
                  className="flex flex-col items-center gap-1"
                >
                  <span className="p-3 rounded-full bg-slate-100 dark:bg-slate-800">
                    <MessageCircle className="w-5 h-5" />
                  </span>
                  <span>{formatCompact(activeShort.commentsCount)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRepost(activeShort.id)}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={`p-3 rounded-full ${
                      activeShort.repostedByMe ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <Repeat2 className="w-5 h-5" />
                  </span>
                  <span>{formatCompact(activeShort.repostsCount)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare(activeShort)}
                  className="flex flex-col items-center gap-1"
                >
                  <span className="p-3 rounded-full bg-slate-100 dark:bg-slate-800">
                    <Share2 className="w-5 h-5" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave(activeShort.id)}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={`p-3 rounded-full ${
                      activeShort.savedByMe ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <Bookmark className={`w-5 h-5 ${activeShort.savedByMe ? 'fill-current' : ''}`} />
                  </span>
                </button>
                {activeShort.mediaType === 'upload' && (
                  <button
                    type="button"
                    onClick={() => handleDownloadVideo(activeShort)}
                    className="flex flex-col items-center gap-1"
                    title={isUr ? 'ڈاؤن لوڈ' : 'Download'}
                  >
                    <span className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700">
                      <Download className="w-5 h-5" />
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => moveShort(1)}
                  className="p-2.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                  aria-label="Next Short"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            </div>

            {showShortComments && (
              <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 max-h-[560px] overflow-y-auto">
                {renderCommentsBlock(activeShort)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MAIN FEEDS (when not watching a specific video / live stream) */}
      {!watchingVideo && !activeShort && !livePanelMode && (
        <>
          {loading && !data ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 py-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="space-y-2 animate-pulse">
                  <div className="aspect-video rounded-xl bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
              ))}
            </div>
          ) : navTab === 'home' ? (
            <div className="space-y-8">
              {/* Live Now Shelf */}
              {liveSessions.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Radio className="w-4 h-4 text-red-600" />
                      <span>{isUr ? 'ابھی لائیو' : 'Live Now'}</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setNavTab('live')}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      {isUr ? 'سب دیکھیں' : 'View all'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {liveSessions.slice(0, 3).map(renderLiveCard)}
                  </div>
                </section>
              )}

              {/* Shorts Shelf */}
              {shortVideos.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Film className="w-4 h-4 text-red-600" />
                      <span>{isUr ? 'شارٹس' : 'Shorts'}</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setNavTab('shorts')}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      {isUr ? 'سب شارٹس' : 'View all'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                    {shortVideos.slice(0, 6).map(renderShortCard)}
                  </div>
                </section>
              )}

              {/* Long Videos Grid */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Video className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                    <span>{isUr ? 'ویڈیوز' : 'Videos'}</span>
                  </h2>
                </div>
                {longVideos.length === 0 && shortVideos.length === 0 && liveSessions.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                    <Video className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {isUr
                        ? 'ابھی کوئی ویڈیو موجود نہیں۔ پہلی ویڈیو یا شارٹ اپ لوڈ کریں یا لائیو آئیں!'
                        : 'No videos yet. Upload the first Video or Short, or Go Live!'}
                    </p>
                  </div>
                ) : longVideos.length === 0 ? (
                  <div className="text-sm text-slate-500 py-4">
                    {isUr ? 'ابھی کوئی لانگ ویڈیو نہیں۔' : 'No long videos uploaded yet.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-7">
                    {longVideos.map(renderLongVideoCard)}
                  </div>
                )}
              </section>
            </div>
          ) : navTab === 'videos' ? (
            longVideos.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                {isUr ? 'کوئی لانگ ویڈیو نہیں ملی۔' : 'No long videos found.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-7">
                {longVideos.map(renderLongVideoCard)}
              </div>
            )
          ) : navTab === 'shorts' ? (
            shortVideos.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                <Film className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-sm text-slate-500">
                  {isUr ? 'ابھی کوئی شارٹ ویڈیو نہیں۔ پہلی شارٹ بنا کر ڈالیں!' : 'No Shorts yet. Upload or record your first vertical Short!'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {shortVideos.map(renderShortCard)}
              </div>
            )
          ) : navTab === 'live' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {isUr
                    ? 'کریئیٹرز کو براہِ راست لائیو دیکھیں اور چیٹ کریں، یا اپنا لائیو اسٹریم شروع کریں۔'
                    : 'Watch creators live with real-time chat, or start your own live broadcast right here.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!user) return onRequireAuth();
                    setLivePanelMode({ host: true, session: null });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  <Radio className="w-4 h-4" />
                  <span>{isUr ? 'ابھی لائیو آئیں' : 'Start Live Broadcast'}</span>
                </button>
              </div>
              {liveSessions.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                  <Radio className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-sm text-slate-500">
                    {isUr ? 'اس وقت کوئی کریئیٹر لائیو نہیں ہے۔ آپ پہلے لائیو آئیں!' : 'No one is live right now. Be the first to go live!'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {liveSessions.map(renderLiveCard)}
                </div>
              )}
            </div>
          ) : navTab === 'saved' ? (
            savedVideos.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                {isUr ? 'ابھی کوئی سیو شدہ ویڈیو نہیں۔' : 'You have not saved any videos yet.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-7">
                {savedVideos.map(renderLongVideoCard)}
              </div>
            )
          ) : navTab === 'reposted' ? (
            repostedVideos.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                {isUr ? 'ابھی کوئی ری پوسٹ شدہ ویڈیو نہیں۔' : 'You have not reposted any videos yet.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-7">
                {repostedVideos.map(renderLongVideoCard)}
              </div>
            )
          ) : (
            /* MONETIZATION TAB */
            <div className="space-y-5 max-w-4xl">
              {!user ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
                  <Lock className="w-10 h-10 text-amber-500 mx-auto" />
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {isUr ? 'مونیٹائزیشن دیکھنے کے لیے لاگ ان کریں' : 'Sign In to Track Monetization'}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {isUr
                      ? '100 سبسکرائبر، 20 ریفر اور 1,000 ویوز پر مونیٹائزیشن خودکار کھلتی ہے۔'
                      : 'Unlock monetization at 100 subscribers, 20 referrals, and 1,000 views.'}
                  </p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="px-5 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold"
                  >
                    {isUr ? 'لاگ ان کریں' : 'Sign In'}
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {isUr ? 'مونیٹائزیشن شرائط' : 'Monetization Requirements'}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isMonetized
                            ? isUr
                              ? 'آپ کا اکاؤنٹ مونیٹائزڈ ہے۔ ہر منفرد روزانہ ویو پر +1 ان-ایپ کریڈٹ ملے گا۔'
                              : 'Your channel is monetized. You earn +1 in-app credit per unique daily view.'
                            : isUr
                            ? 'تینوں ہدف مکمل ہوتے ہی مونیٹائزیشن خودکار آن ہو جائے گی۔'
                            : 'Complete all three targets below to unlock automatic monetization.'}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${
                          isMonetized
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {isMonetized ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        {isMonetized ? (isUr ? 'مونیٹائزڈ' : 'Monetized') : isUr ? 'زیرِ تکمیل' : 'In Progress'}
                      </span>
                    </div>

                    {[
                      { label: isUr ? 'سبسکرائبرز' : 'Subscribers', cur: mySubs, max: targets.subscribers, pct: subsPct, bar: 'bg-red-600' },
                      { label: isUr ? 'ریفرلز' : 'Referrals', cur: myRefs, max: targets.referrals, pct: refsPct, bar: 'bg-amber-500' },
                      { label: isUr ? 'کل ویوز' : 'Total Views', cur: myViews, max: targets.views, pct: viewsPct, bar: 'bg-sky-500' },
                    ].map((row) => (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex justify-between text-sm">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{row.label}</span>
                          <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                            {row.cur.toLocaleString()} / {row.max.toLocaleString()} ({row.pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${row.cur >= row.max ? 'bg-emerald-500' : row.bar}`}
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}

                    <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-center">
                        <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                          {data?.myStats?.videosCount ?? 0}
                        </div>
                        <div className="text-xs text-slate-500">{isUr ? 'ویڈیوز' : 'Videos'}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{mySubs}</div>
                        <div className="text-xs text-slate-500">{isUr ? 'سبسکرائبر' : 'Subscribers'}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          +{data?.myStats?.totalEarned ?? 0}
                        </div>
                        <div className="text-xs text-slate-500">{isUr ? 'کریڈٹس' : 'Credits Earned'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <Users className="w-4 h-4 text-red-600" />
                      <span>{isUr ? 'آپ کا ریفرل لنک' : 'Your Referral Link'}</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        readOnly
                        value={referralUrl}
                        dir="ltr"
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyReferral()}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shrink-0"
                      >
                        {copiedRef ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedRef ? (isUr ? 'کاپی ہو گیا' : 'Copied') : isUr ? 'لنک کاپی کریں' : 'Copy Link'}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {isUr
                  ? 'اہم وضاحت: کریئیٹر مونیٹائزیشن کی ارننگ HASSAN AI کے ان-ایپ کریڈٹس کی صورت میں جمع ہوتی ہے، بینک کیش ادائیگی نہیں ہے۔'
                  : 'Note: Creator monetization earnings are issued as in-app HASSAN AI Credits — they are not real cash bank payouts.'}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
