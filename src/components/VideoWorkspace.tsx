import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  Clapperboard,
  Copy,
  Download,
  Film,
  FolderOpen,
  Globe,
  Loader2,
  Pencil,
  Play,
  Sliders,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { COPY } from '../lib/i18n';
import {
  deleteUserVideoProject,
  listUserVideoProjects,
  saveUserVideoProject,
  type SavedVideoProject,
} from '../lib/videoProjectsStore';
import { VideoEditorStudio, type EditorScene } from './VideoEditorStudio';
import type { Language, UserProfile, VideoStudioResult, VideoVisualStyle } from '../types/hassan';

const VOICE_OPTIONS = [
  { id: 'auto', labelEn: 'Auto Match Story Voice (Recommended)', labelUr: 'کہانی کے مطابق خودکار آواز (تجویز کردہ)' },
  { id: 'Charon', labelEn: 'Charon (Wise / Elder / Maulvi)', labelUr: 'Charon (باوقار / بزرگ / مولوی انداز)' },
  { id: 'Puck', labelEn: 'Puck (Lively Cartoon / Youth)', labelUr: 'Puck (زندہ دل کارٹون / نوجوان)' },
  { id: 'Zephyr', labelEn: 'Zephyr (Warm Emotional)', labelUr: 'Zephyr (نرم اور جذباتی انداز)' },
  { id: 'Fenrir', labelEn: 'Fenrir (Bold Cinema / Action)', labelUr: 'Fenrir (دمدار سنیما / ایکشن)' },
  { id: 'Kore', labelEn: 'Kore (Balanced Studio)', labelUr: 'Kore (متوازن اسٹوڈیو آواز)' },
] as const;

const DURATION_PRESETS = [
  { value: '1 minute', labelEn: '1 Min (1 Credit)', labelUr: '1 منٹ ویڈیو (1 کریڈٹ)', seconds: 60, cost: 1 },
  { value: '2 minutes', labelEn: '2 Min (20 Credits)', labelUr: '2 منٹ (20 کریڈٹ)', seconds: 120, cost: 20 },
  { value: '3 minutes', labelEn: '3 Min (30 Credits)', labelUr: '3 منٹ (30 کریڈٹ)', seconds: 180, cost: 30 },
  { value: '5 minutes', labelEn: '5 Min (50 Credits)', labelUr: '5 منٹ (50 کریڈٹ)', seconds: 300, cost: 50 },
  {
    value: '10 minutes (Full Production)',
    labelEn: '10 Min (100 Credits)',
    labelUr: '10 منٹ (100 کریڈٹ)',
    seconds: 600,
    cost: 100,
  },
] as const;

function getDurationCost(dur: string): number {
  if (/10\s*min/i.test(dur)) return 100;
  if (/5\s*min/i.test(dur)) return 50;
  if (/3\s*min/i.test(dur)) return 30;
  if (/2\s*min/i.test(dur)) return 20;
  return 1;
}

function mapActionCueToMotion(cue: string | undefined, idx: number): EditorScene['motion'] {
  const c = (cue || '').toLowerCase();
  if (c.includes('pan-left')) return 'pan-left';
  if (c.includes('pan-right')) return 'pan-right';
  if (c.includes('zoom-out')) return 'zoom-out';
  if (c.includes('kinetic')) return 'kinetic-action';
  if (c.includes('push') || c.includes('zoom-in')) return 'zoom-in';
  const cycle: EditorScene['motion'][] = ['zoom-in', 'pan-left', 'kinetic-action', 'pan-right', 'zoom-out'];
  return cycle[idx % cycle.length];
}

interface VideoWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  paidVideoConfigured: boolean;
  initialPrompt?: string;
  onConsumeInitialPrompt?: () => void;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
}

export const VideoWorkspace: React.FC<VideoWorkspaceProps> = ({
  language,
  user,
  paidVideoConfigured,
  initialPrompt,
  onConsumeInitialPrompt,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';

  const [mode, setMode] = useState<'storyboard' | 'editor'>('storyboard');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeProjectTitle, setActiveProjectTitle] = useState<string>('');
  const [editorScenes, setEditorScenes] = useState<EditorScene[] | undefined>(undefined);
  const [editorMasterAudio, setEditorMasterAudio] = useState<string | null>(null);
  const [editorAspectRatio, setEditorAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [autoRenderToken, setAutoRenderToken] = useState<number>(0);

  const [projects, setProjects] = useState<SavedVideoProject[]>([]);
  const [projectSearch, setProjectSearch] = useState('');

  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState('YouTube (16:9)');
  const [duration, setDuration] = useState('1 minute');
  const [videoLanguage, setVideoLanguage] = useState<Language>(language);
  const [visualStyle, setVisualStyle] = useState<VideoVisualStyle>('human-realistic');
  const [tone, setTone] = useState('Cinematic & Engaging');
  const [voice, setVoice] = useState('auto');
  const [includeVoiceover, setIncludeVoiceover] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VideoStudioResult | null>(null);
  const [copiedScene, setCopiedScene] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setTopic(initialPrompt.trim());
      setMode('storyboard');
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  useEffect(() => {
    if (!user?.id) {
      setProjects([]);
      return;
    }
    void listUserVideoProjects(user.id).then(setProjects);
  }, [user?.id]);

  const currentCost = getDurationCost(duration);

  const buildEditorTimelineFromResult = (
    videoPkg: VideoStudioResult,
    overrideMasterAudio?: string | null
  ): { mapped: EditorScene[]; ratio: '16:9' | '9:16' | '1:1'; masterAudio: string | null } => {
    const matchedPreset = DURATION_PRESETS.find((d) => d.value === duration);
    const targetSec =
      matchedPreset?.seconds ??
      (/10\s*min/i.test(duration)
        ? 600
        : /5\s*min/i.test(duration)
          ? 300
          : /3\s*min/i.test(duration)
            ? 180
            : /2\s*min/i.test(duration)
              ? 120
              : 60);
    const artworks = Array.isArray(videoPkg.sceneArtworks) ? videoPkg.sceneArtworks : [];
    const sceneAudios = Array.isArray(videoPkg.sceneAudioUrls) ? videoPkg.sceneAudioUrls : [];
    const sceneAudioDurs = Array.isArray(videoPkg.sceneAudioDurationsSec) ? videoPkg.sceneAudioDurationsSec : [];
    const primaryScene = videoPkg.scenes[0];
    const heroArtwork = artworks[0];
    const masterAudio =
      overrideMasterAudio !== undefined
        ? overrideMasterAudio
        : videoPkg.voiceoverAudioDataUrl || sceneAudios[0] || null;
    const audioDur = Number(sceneAudioDurs[0] || 0);
    const inferredStyle: 'human-realistic' | 'cartoon' | 'anime' =
      primaryScene?.visualStyle === 'cartoon' || primaryScene?.visualStyle === 'anime'
        ? primaryScene.visualStyle
        : visualStyle === 'cartoon' || visualStyle === 'anime'
          ? visualStyle
          : 'human-realistic';

    // Always ONE single continuous video scene covering the entire requested duration (or full narration if longer)
    const fullDurationSec = audioDur > 0 ? Math.max(targetSec, Math.ceil(audioDur + 0.8)) : targetSec;
    const subtitleBeats = Array.isArray(videoPkg.subtitleBeats) ? videoPkg.subtitleBeats : undefined;
    const initialCaption =
      subtitleBeats && subtitleBeats.length > 0
        ? subtitleBeats[0].text
        : primaryScene?.voiceover || primaryScene?.visualDescription || videoPkg.fullScript || topic;

    const mapped: EditorScene[] = [
      {
        id: `single-video-${Date.now()}`,
        title: videoPkg.title || (isUr ? 'مکمل ویڈیو' : 'Full Video'),
        caption: initialCaption,
        durationSec: fullDurationSec,
        mediaType: heroArtwork ? 'image' : 'theme',
        mediaUrl: heroArtwork,
        theme: 'emerald',
        motion: mapActionCueToMotion(primaryScene?.actionCue, 2),
        transition: 'cut',
        brightness: 102,
        contrast: 106,
        saturation: 112,
        voiceoverUrl: masterAudio || undefined,
        visualStyle: inferredStyle,
        subtitleBeats,
        characterName: videoPkg.characterName || primaryScene?.characterName,
        actorRole: primaryScene?.actorRole,
      },
    ];

    const isPortrait = platform.toLowerCase().includes('tiktok') || platform.toLowerCase().includes('reel');
    const ratio: '16:9' | '9:16' | '1:1' = isPortrait ? '9:16' : '16:9';

    setEditorAspectRatio(ratio);
    setEditorScenes(mapped);
    setEditorMasterAudio(masterAudio);
    setActiveProjectTitle(videoPkg.title || topic);

    return { mapped, ratio, masterAudio };
  };

  const loadStoryboardIntoEditor = () => {
    if (!result) return;
    buildEditorTimelineFromResult(result, result.voiceoverAudioDataUrl || null);
    setMode('editor');
  };

  const handleOpenSavedProject = (proj: SavedVideoProject, autoRender = false) => {
    setActiveProjectId(proj.id);
    setActiveProjectTitle(proj.title || proj.prompt);
    setEditorAspectRatio(proj.aspectRatio || '16:9');
    setEditorScenes(proj.scenes);
    setEditorMasterAudio(proj.masterVoiceoverUrl || null);
    setVoice(proj.voice || 'auto');
    if (proj.videoLanguage === 'ur' || proj.videoLanguage === 'en') {
      setVideoLanguage(proj.videoLanguage);
    }
    setResult(null);
    if (autoRender) {
      setAutoRenderToken((n) => n + 1);
    }
    setMode('editor');
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteUserVideoProject(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (activeProjectId === projectId) {
      setActiveProjectId(null);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!topic.trim() || loading) return;

    setLoading(true);
    setError(null);
    setSaved(false);

    try {
      const res = await apiRequest<{ result: VideoStudioResult; creditsRemaining: number }>('/api/ai/video', {
        method: 'POST',
        body: JSON.stringify({
          topic,
          platform,
          duration,
          tone,
          language: videoLanguage,
          voice,
          includeVoiceover,
          visualStyle,
        }),
      });
      setResult(res.result);
      onCreditsUpdated(res.creditsRemaining);

      const { mapped, ratio, masterAudio } = buildEditorTimelineFromResult(
        res.result,
        res.result.voiceoverAudioDataUrl || null
      );

      const projectId = `proj-${Date.now()}`;
      const newProject: SavedVideoProject = {
        id: projectId,
        userId: user.id,
        title: res.result.title || topic.trim().slice(0, 80),
        prompt: topic.trim().slice(0, 2000),
        durationLabel: duration,
        aspectRatio: ratio,
        voice,
        videoLanguage,
        createdAt: new Date().toISOString(),
        scenes: mapped,
        masterVoiceoverUrl: masterAudio,
      };
      setActiveProjectId(projectId);
      setProjects((prev) => [newProject, ...prev]);
      void saveUserVideoProject(newProject);

      // Open the Scene Editor AND start building the downloadable MP4 with scenes + audio right away
      setAutoRenderToken((n) => n + 1);
      setMode('editor');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate video from prompt.');
    } finally {
      setLoading(false);
    }
  };

  const handleScenesUpdated = (updatedScenes: EditorScene[]) => {
    setEditorScenes(updatedScenes);
    if (!activeProjectId || !user?.id) return;
    setProjects((prev) => {
      const next = prev.map((p) => (p.id === activeProjectId ? { ...p, scenes: updatedScenes } : p));
      const matched = next.find((p) => p.id === activeProjectId);
      if (matched) {
        void saveUserVideoProject(matched);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!user || !result) return;
    const formatted = [
      `# ${result.title}`,
      `**Logline:** ${result.logline}`,
      `\n## Full Script\n${result.fullScript}`,
      `\n## Thumbnail Concept\n${result.thumbnailConcept}`,
      `\n## Storyboard Scenes`,
      ...result.scenes.map(
        (s) =>
          `### Scene ${s.sceneNumber} (${s.duration})\n- Visual: ${s.visualDescription}\n- Camera: ${s.cameraAngle}\n- Voiceover: ${s.voiceover}\n- Video Prompt: ${s.aiVideoPrompt}`
      ),
    ].join('\n\n');

    await apiRequest('/api/saved', {
      method: 'POST',
      body: JSON.stringify({
        toolId: 'video',
        toolName: 'AI Video Studio',
        title: result.title,
        prompt: topic,
        content: formatted,
      }),
    });
    setSaved(true);
  };

  const filteredProjects = projects.filter((p) => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return true;
    return p.title.toLowerCase().includes(q) || p.prompt.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Flow Cinema Studio Header & Mode Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#090D1F]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0E142D] border border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setMode('storyboard')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'storyboard'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clapperboard className="w-4 h-4" />
            <span>{isUr ? 'Flow ویڈیو اسٹوڈیو' : 'Flow Video Studio'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('editor')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'editor'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>{isUr ? 'سین ایڈیٹر و MP4 ڈاؤن لوڈ' : 'Scene Editor & MP4'}</span>
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#0E142D] border border-slate-200 dark:border-slate-800">
            {mode === 'storyboard'
              ? isUr
                ? `${currentCost} ${currentCost === 1 ? 'کریڈٹ' : 'کریڈٹس'} · ${duration}`
                : `${currentCost} ${currentCost === 1 ? 'credit' : 'credits'} · ${duration}`
              : isUr
                ? 'Flow سنیما ایڈیٹر'
                : 'Flow Cinema Editor'}
          </span>
        </div>
      </div>

      {mode === 'editor' ? (
        <div className="space-y-5">
          {result && (
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  {result.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isUr
                    ? `ایک ہی مسلسل مکمل ویڈیو${result.characterName ? ` · کردار: ${result.characterName}` : ''}${result.voiceMoodLabel ? ` · آواز: ${result.voiceMoodLabel}` : ''} (حرکت + سب ٹائٹلز شامل)۔`
                    : `One single continuous movie video${result.characterName ? ` · Character: ${result.characterName}` : ''}${result.voiceMoodLabel ? ` · ${result.voiceMoodLabel}` : ''} with synced motion, subtitles, and embedded audio.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMode('storyboard')}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1026] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 cursor-pointer"
                >
                  {isUr ? 'نیا پرامپٹ / پروجیکٹس' : 'New Prompt / Projects'}
                </button>
              </div>
            </div>
          )}

          {result?.renderedVideoDataUrl && (
            <div className="rounded-2xl border border-indigo-500/30 bg-white dark:bg-[#0B1026] p-5 space-y-3">
              <h3 className="font-display font-bold text-slate-900 dark:text-white">
                {isUr ? 'کلاؤڈ MP4 کلپ' : 'Cloud Rendered MP4 Clip'}
              </h3>
              <video src={result.renderedVideoDataUrl} controls className="w-full max-h-[380px] rounded-xl bg-black" />
              <div className="flex justify-end">
                <a
                  href={result.renderedVideoDataUrl}
                  download={`hassan-ai-video-${Date.now()}.mp4`}
                  className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  <span>{isUr ? 'ویڈیو ڈاؤن لوڈ کریں (.mp4)' : 'Download Video (.mp4)'}</span>
                </a>
              </div>
            </div>
          )}

          <VideoEditorStudio
            language={language}
            videoLanguage={videoLanguage}
            user={user}
            projectTitle={activeProjectTitle}
            initialScenes={editorScenes}
            initialMasterVoiceoverUrl={editorMasterAudio}
            initialVoice={voice}
            initialAspectRatio={editorAspectRatio}
            availableProjects={projects}
            autoRenderToken={autoRenderToken}
            onScenesUpdated={handleScenesUpdated}
            onCreditsUpdated={onCreditsUpdated}
            onRequireAuth={onRequireAuth}
          />
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#090D1F] p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isUr ? 'گوگل فلو اسٹائل سنیما پروڈکشن' : 'Flow-Grade Cinema Production'}</span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {isUr
                    ? 'ریل انسان اور 3D کارٹون AI ویڈیو اسٹوڈیو'
                    : 'Real Human & 3D Cartoon AI Video Studio'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
                  {isUr
                    ? 'چاہے 1 منٹ ہو، 2 منٹ، 5 منٹ یا 10 منٹ — علیحدہ سینز کے بجائے ایک ہی مسلسل مکمل فلمی ویڈیو تیار ہو گی، اور کہانی و کردار کے مطابق باوقار آواز، ایکشن اور سب ٹائٹلز اندر شامل ہوں گے۔'
                    : 'Whether 1, 2, 5, or 10 minutes — generates one single continuous movie video with story-matched voice acting, living cinema motion, and synced subtitles inside the video.'}
                </p>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0E142D] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 font-mono tabular-nums">
                {isUr ? '1m=1c · 2m=20c · 3m=30c · 5m=50c · 10m=100c' : '1m=1c · 2m=20c · 3m=30c · 5m=50c · 10m=100c'}
              </div>
            </div>

            <form onSubmit={handleGenerate} className="space-y-5">
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Globe className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{isUr ? 'ویڈیو کی زبان منتخب کریں (اردو / انگلش)' : 'Video Language (Urdu / English)'}</span>
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVideoLanguage('ur')}
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      videoLanguage === 'ur'
                        ? 'bg-emerald-600/12 border-emerald-500 ring-1 ring-emerald-500/40 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">اردو ویڈیو (Urdu)</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isUr ? 'آواز، کہانی اور سب ٹائٹلز اردو میں' : 'Urdu voiceover & subtitles'}
                      </div>
                    </div>
                    {videoLanguage === 'ur' && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoLanguage('en')}
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      videoLanguage === 'en'
                        ? 'bg-emerald-600/12 border-emerald-500 ring-1 ring-emerald-500/40 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold">English Video (انگریزی)</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isUr ? 'آواز، کہانی اور سب ٹائٹلز انگلش میں' : 'English voiceover & subtitles'}
                      </div>
                    </div>
                    {videoLanguage === 'en' && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0D132D] p-3.5 space-y-2 focus-within:border-emerald-500 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isUr ? 'سین یا کہانی کی تفصیل لکھیں' : 'Describe Your Scene or Story'}
                  </label>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                    {videoLanguage === 'ur' ? 'اردو' : 'English'} · {paidVideoConfigured ? 'Veo + Flow Studio' : 'Flow Real Media Engine'}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={
                    videoLanguage === 'ur'
                      ? 'مثلاً: ایک بزرگ مولوی صاحب گاؤں کی مسجد میں سچائی کی کہانی سناتے ہیں...'
                      : 'e.g., A heartfelt village story with real people at sunset, or a 3D animated adventure through a sunlit forest...'
                  }
                  className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-y"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isUr ? 'کرداروں اور ویڈیو کا انداز (Visual Style)' : 'Visual Style (Real Human / 3D Cartoon)'}
                </label>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {(
                    [
                      {
                        id: 'auto',
                        en: 'Auto Match',
                        subEn: 'Follows your prompt',
                        ur: 'خودکار انتخاب',
                        subUr: 'پرامپٹ کے مطابق',
                        icon: Sparkles,
                      },
                      {
                        id: 'human-realistic',
                        en: 'Real Human Cinema',
                        subEn: 'Photorealistic people',
                        ur: 'ریل انسان (تصاویر)',
                        subUr: 'اصلی انسانی سنیما',
                        icon: Camera,
                      },
                      {
                        id: 'cartoon',
                        en: '3D Pixar Cartoon',
                        subEn: 'High-detail 3D render',
                        ur: 'ریل 3D کارٹون',
                        subUr: 'Pixar اسٹائل کارٹون',
                        icon: Clapperboard,
                      },
                      {
                        id: 'anime',
                        en: 'Anime Cinema',
                        subEn: 'Detailed anime film',
                        ur: 'اینیمی فلم اسٹائل',
                        subUr: 'سنیما اینیمی آرٹ',
                        icon: Film,
                      },
                    ] as const
                  ).map((st) => {
                    const active = visualStyle === st.id;
                    const Icon = st.icon;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setVisualStyle(st.id)}
                        className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex items-start gap-2.5 ${
                          active
                            ? 'bg-emerald-600/12 border-emerald-500 ring-1 ring-emerald-500/40 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60'
                        }`}
                      >
                        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${active ? 'text-emerald-500' : 'text-slate-400'}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{isUr ? st.ur : st.en}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {isUr ? st.subUr : st.subEn}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isUr ? 'ویڈیو کا دورانیہ منتخب کریں' : 'Video Duration & Credits'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {DURATION_PRESETS.map((preset) => {
                    const active = duration === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setDuration(preset.value)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                        }`}
                      >
                        {isUr ? preset.labelUr : preset.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    {isUr ? 'پلیٹ فارم و اسکرین' : 'Platform & Aspect'}
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="YouTube (16:9)">YouTube (16:9)</option>
                    <option value="TikTok / Reels (9:16)">TikTok / Reels (9:16)</option>
                    <option value="Commercial Brand Ad">Commercial Brand Ad (16:9)</option>
                    <option value="Educational Explainer">Educational Explainer (16:9)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    {isUr ? 'کیمرہ و ماحول' : 'Tone & Mood'}
                  </label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Cinematic & Engaging">Cinematic &amp; Engaging</option>
                    <option value="Fast-Paced & Energetic">Fast-Paced &amp; Energetic</option>
                    <option value="Documentary & Informative">Documentary &amp; Informative</option>
                    <option value="Minimalist Luxury">Minimalist Luxury</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    {isUr ? 'وائس اوور کی آواز' : 'Narrator Voice'}
                  </label>
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {isUr ? v.labelUr : v.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeVoiceover}
                    onChange={(e) => setIncludeVoiceover(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    {isUr
                      ? 'ویڈیو کے ساتھ خودکار AI وائس اوور آڈیو (.wav) شامل کریں'
                      : 'Include automatic AI studio voiceover narration (.wav)'}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading || !topic.trim()}
                  className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-all cursor-pointer shadow-sm"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                  <span>
                    {loading
                      ? isUr
                        ? 'ریل تصاویر، آواز اور ویڈیو بن رہی ہے...'
                        : 'Creating Real Scene Visuals, Voice & Video...'
                      : user
                        ? isUr
                          ? `ویڈیو بنائیں (${currentCost} کریڈٹ)`
                          : `Generate Flow Video (${currentCost} credits)`
                        : isUr
                          ? 'ویڈیو بنانے کے لیے سائن ان کریں'
                          : 'Sign In to Create Video'}
                  </span>
                </button>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm">
                  {error}
                </div>
              )}
            </form>
          </div>

          {/* SAVED VIDEO PROJECTS GALLERY (Flow Projects Gallery) */}
          {user && projects.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#090D1F] p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <FolderOpen className="w-5 h-5 text-emerald-500" />
                    <span>{isUr ? 'آپ کے ویڈیو پروجیکٹس (Projects)' : 'Projects'}</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isUr
                      ? `${projects.length} پروجیکٹس · کسی بھی ویڈیو کو کھول کر سین تبدیل کریں یا MP4 ڈاؤن لوڈ کریں`
                      : `${projects.length} projects · open any project to direct scenes or download MP4`}
                  </p>
                </div>
                <input
                  type="text"
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder={isUr ? 'پروجیکٹس تلاش کریں...' : 'Search projects...'}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProjects.map((proj) => {
                  const thumbScene = proj.scenes.find((s) => s.mediaType === 'image' && s.mediaUrl) || proj.scenes[0];
                  return (
                    <div
                      key={proj.id}
                      className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] hover:border-emerald-500/60 transition-colors overflow-hidden flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenSavedProject(proj, false)}
                        className="relative aspect-video bg-slate-950 overflow-hidden cursor-pointer block w-full text-start"
                      >
                        {thumbScene?.mediaUrl ? (
                          <img
                            src={thumbScene.mediaUrl}
                            alt={proj.title}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                            <Film className="w-6 h-6" />
                          </div>
                        )}
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-medium text-white">
                          {proj.scenes.length} {isUr ? 'سینز' : 'scenes'}
                        </span>
                      </button>

                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono uppercase">
                            {proj.videoLanguage === 'ur' ? 'اردو' : 'EN'} · {proj.durationLabel}
                          </span>
                          <span>{new Date(proj.createdAt).toLocaleDateString()}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                          {proj.prompt || proj.title}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleOpenSavedProject(proj, true)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{isUr ? 'ایڈٹ و ڈاؤن لوڈ' : 'Edit & Export'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProject(proj.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            title={isUr ? 'حذف کریں' : 'Delete Project'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-6">
              {result.renderedVideoDataUrl ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090D1F] p-6 space-y-3">
                  <h3 className="font-display font-bold text-slate-900 dark:text-white">
                    {isUr ? 'تیار شدہ ویڈیو کلپ' : 'Rendered Video Clip'}
                  </h3>
                  <video src={result.renderedVideoDataUrl} controls className="w-full max-h-[440px] rounded-xl bg-black" />
                  <div className="flex justify-end">
                    <a
                      href={result.renderedVideoDataUrl}
                      download={`hassan-ai-video-${Date.now()}.mp4`}
                      className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isUr ? 'ویڈیو ڈاؤن لوڈ کریں (.mp4)' : 'Download Video (.mp4)'}</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 space-y-2">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300 text-sm">
                      <Video className="w-4 h-4 shrink-0" />
                      <span>{isUr ? 'آپ کی AI ویڈیو آواز اور مناظر کے ساتھ تیار ہے!' : 'Your AI Video with Embedded Voice Is Ready!'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={loadStoryboardIntoEditor}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>{isUr ? 'ویڈیو چلائیں اور ڈاؤن لوڈ کریں' : 'Play & Download Video'}</span>
                    </button>
                  </div>
                  {result.videoNotice && (
                    <p className="text-xs sm:text-sm text-emerald-900/90 dark:text-emerald-200/90 leading-relaxed">
                      {result.videoNotice}
                    </p>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090D1F] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">{result.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{result.logline}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{saved ? t.savedBtn : t.saveBtn}</span>
                  </button>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {isUr ? 'ویڈیو کے اندر شامل ڈائیلاگ اور کہانی' : 'In-Video Dialogue & Story Script'}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{result.fullScript}</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {isUr ? 'تھمب نیل آئیڈیا' : 'Thumbnail Concept'}
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">{result.thumbnailConcept}</p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090D1F] p-6 space-y-4">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Film className="w-5 h-5 text-emerald-500" />
                  <span>{isUr ? 'سین بہ سین اسٹوری بورڈ' : 'Scene-by-Scene Storyboard'}</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {result.scenes.map((scene) => (
                    <div
                      key={scene.sceneNumber}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            Scene {scene.sceneNumber}
                          </span>
                          <span className="tabular-nums">
                            {scene.duration} · {scene.cameraAngle}
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-200">{scene.visualDescription}</p>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          <strong>{isUr ? 'سین ڈائیلاگ:' : 'Spoken Line:'}</strong> “{scene.voiceover}”
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <span className="text-[11px] font-mono text-slate-500 truncate">{scene.aiVideoPrompt}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(scene.aiVideoPrompt);
                            setCopiedScene(scene.sceneNumber);
                            setTimeout(() => setCopiedScene(null), 1600);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 shrink-0 cursor-pointer"
                        >
                          {copiedScene === scene.sceneNumber ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedScene === scene.sceneNumber ? t.copiedBtn : 'Copy Prompt'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
