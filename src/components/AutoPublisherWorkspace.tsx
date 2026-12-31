import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Sparkles,
  Trash2,
  Video,
  AlertCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Language, UserProfile } from '../types/hassan';

interface AutoPublisherWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
  onOpenVideoWithPrompt: (prompt: string) => void;
}

interface ScheduledPostItem {
  id: string;
  userId: string;
  title: string;
  topic: string;
  platforms: string[];
  caption: string;
  hashtags: string;
  videoPrompt: string;
  bestTime: string;
  scheduleType: 'once' | 'daily' | 'weekly';
  scheduledFor: string | null;
  language: 'ur' | 'en';
  status: 'scheduled' | 'ready' | 'published';
  createdAt: string;
}

const ALL_PLATFORMS = ['YouTube', 'Facebook', 'TikTok', 'X', 'Instagram'] as const;

const UPLOAD_URLS: Record<string, string> = {
  YouTube: 'https://studio.youtube.com',
  Facebook: 'https://business.facebook.com/latest/composer',
  TikTok: 'https://www.tiktok.com/upload',
  X: 'https://x.com/compose/post',
  Instagram: 'https://www.instagram.com',
};

export function AutoPublisherWorkspace({
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
  onOpenVideoWithPrompt,
}: AutoPublisherWorkspaceProps) {
  const isUr = language === 'ur';

  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['YouTube', 'TikTok', 'Facebook']);
  const [postLang, setPostLang] = useState<'ur' | 'en'>(language);
  const [topic, setTopic] = useState('');
  const [scheduleType, setScheduleType] = useState<'once' | 'daily' | 'weekly'>('daily');
  const [scheduledFor, setScheduledFor] = useState('');

  const [posts, setPosts] = useState<ScheduledPostItem[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setPostLang(language);
  }, [language]);

  const loadPosts = async () => {
    if (!user) {
      setPosts([]);
      return;
    }
    setLoadingPosts(true);
    try {
      const data = await apiRequest<{ posts: ScheduledPostItem[] }>('/api/autopost/posts');
      setPosts(data.posts || []);
    } catch {
      // Keep UI quiet on empty initial load
    } finally {
      setLoadingPosts(false);
    }
  };

  useEffect(() => {
    loadPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const togglePlatform = (name: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(name) ? (prev.length > 1 ? prev.filter((p) => p !== name) : prev) : [...prev, name]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!topic.trim()) {
      setError(isUr ? 'براہِ کرم ویڈیو کا موضوع یا چینل کی کیٹیگری لکھیں۔' : 'Please enter a video topic or niche.');
      return;
    }

    setGenerating(true);
    try {
      const data = await apiRequest<{ post: ScheduledPostItem; creditsRemaining?: number }>('/api/autopost/generate', {
        method: 'POST',
        body: JSON.stringify({
          topic: topic.trim(),
          platforms: selectedPlatforms,
          language: postLang,
          scheduleType,
          scheduledFor: scheduledFor || null,
        }),
      });
      if (typeof data.creditsRemaining === 'number') {
        onCreditsUpdated(data.creditsRemaining);
      }
      setPosts((prev) => [data.post, ...prev]);
      setTopic('');
      setScheduledFor('');
    } catch (err) {
      setError(err instanceof Error ? err.message : isUr ? 'پوسٹ تیار نہیں ہو سکی۔' : 'Could not generate post package.');
    } finally {
      setGenerating(false);
    }
  };

  const handleStatusChange = async (id: string, status: 'scheduled' | 'ready' | 'published') => {
    try {
      await apiRequest(`/api/autopost/posts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/autopost/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCopy = async (post: ScheduledPostItem) => {
    const text = `${post.title}\n\n${post.caption}\n\n${post.hashtags}`.trim();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(post.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === post.id ? null : cur)), 2000);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {isUr ? 'آٹو ویڈیو اور پبلش ہب' : 'Auto Video & Post Hub'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isUr
              ? 'اپنے پلیٹ فارمز کے لیے ٹائٹل، کیپشن، ہیش ٹیگز، بہترین وقت اور مکمل ویڈیو پرامپٹ خود تیار کروائیں اور شیڈول کریں۔'
              : 'Automatically create SEO titles, captions, hashtags, best posting times & Video Studio prompts for your scheduled queue.'}
          </p>
        </div>
        <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border border-indigo-500/30 rounded-lg px-3 py-1.5 self-start sm:self-auto shrink-0">
          {isUr ? '2 کریڈٹس فی پیکج' : '2 Credits / Package'}
        </span>
      </div>

      {/* Honest Platform Note */}
      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          {isUr
            ? 'وضاحت: یوٹیوب، فیس بک، ٹک ٹاک اور X بغیر آفیشل OAuth منظوری کے خودکار خفیہ اپلوڈ کی اجازت نہیں دیتے۔ اس لیے HASSAN AI آپ کی ویڈیو کا پورا پیکج خود بنا کر شیڈول کرتا ہے، ایک کلک میں ویڈیو اسٹوڈیو کھولتا ہے، اور آفیشل اپلوڈ صفحے کا لنک دیتا ہے۔'
            : 'Honest Note: Direct silent auto-uploading to YouTube, Facebook, TikTok & X requires official platform OAuth approval. HASSAN AI automates creation, SEO metadata, your persistent schedule queue, 1-click Video Studio handoff, and direct official upload links.'}
        </span>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isUr ? 'پلیٹ فارم منتخب کریں' : 'Select Platforms'}
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_PLATFORMS.map((p) => {
                const active = selectedPlatforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isUr ? 'زبان' : 'Post Language'}
              </label>
              <select
                value={postLang}
                onChange={(e) => setPostLang(e.target.value === 'en' ? 'en' : 'ur')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs"
              >
                <option value="ur">اردو (Urdu)</option>
                <option value="en">English</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isUr ? 'شیڈول' : 'Frequency'}
              </label>
              <select
                value={scheduleType}
                onChange={(e) => setScheduleType(e.target.value as 'once' | 'daily' | 'weekly')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs"
              >
                <option value="once">{isUr ? 'ایک بار' : 'Once'}</option>
                <option value="daily">{isUr ? 'روزانہ' : 'Daily'}</option>
                <option value="weekly">{isUr ? 'ہفتہ وار' : 'Weekly'}</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isUr ? 'ویڈیو کا موضوع یا چینل کی کیٹیگری' : 'Video Topic / Channel Niche'}
            </label>
            <textarea
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={
                isUr
                  ? 'مثلاً: اسلامی واقعات، کاروباری ٹپس، گیمنگ ہائی لائٹس، یا کوکنگ ویڈیوز...'
                  : 'e.g. Daily Islamic reminders, mobile tech reviews, PUBG highlights, or quick cooking recipes...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isUr ? 'تاریخ اور وقت (اختیاری)' : 'Schedule Date & Time (Optional)'}
              </label>
              <input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {generating
                  ? (isUr ? 'تیار ہو رہا ہے...' : 'Generating...')
                  : (isUr ? 'پیکج بنا کر شیڈول کریں (2c)' : 'Generate & Schedule Post (2c)')}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Queue List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {isUr ? `شیڈول شدہ پوسٹس (${posts.length})` : `Scheduled Queue (${posts.length})`}
          </h2>
        </div>

        {!user ? (
          <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isUr ? 'اپنی پوسٹس تیار اور محفوظ رکھنے کے لیے لاگ ان کریں۔' : 'Sign in to generate and manage your persistent posting queue.'}
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
            >
              {isUr ? 'لاگ ان / اکاؤنٹ بنائیں' : 'Sign In / Create Account'}
            </button>
          </div>
        ) : loadingPosts ? (
          <div className="p-8 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isUr ? 'لوڈ ہو رہا ہے...' : 'Loading queue...'}</span>
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white dark:bg-[#0D132D] border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isUr
              ? 'ابھی کوئی پوسٹ شیڈول نہیں ہے۔ اوپر موضوع لکھیں اور "پیکج بنا کر شیڈول کریں" پر کلک کریں۔'
              : 'No posts scheduled yet. Enter a topic above to generate your first ready-to-publish video package.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {posts.map((post) => (
              <div
                key={post.id}
                className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">{post.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {post.platforms.join(' · ')}
                      </span>
                      <span>•</span>
                      <span className="uppercase">{post.language}</span>
                      <span>•</span>
                      <span className="capitalize">{post.scheduleType}</span>
                      {post.bestTime && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {post.bestTime}
                          </span>
                        </>
                      )}
                      {post.scheduledFor && (
                        <>
                          <span>•</span>
                          <span>{post.scheduledFor.replace('T', ' ')}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={post.status}
                      onChange={(e) =>
                        handleStatusChange(post.id, e.target.value as 'scheduled' | 'ready' | 'published')
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs font-medium"
                    >
                      <option value="scheduled">{isUr ? 'شیڈولڈ' : 'Scheduled'}</option>
                      <option value="ready">{isUr ? 'تیار' : 'Ready'}</option>
                      <option value="published">{isUr ? 'پبلش شدہ' : 'Published'}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDelete(post.id)}
                      aria-label="Delete post"
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#090E23] border border-slate-200 dark:border-slate-800 space-y-2 text-xs leading-relaxed">
                  <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">{post.caption}</p>
                  {post.hashtags && (
                    <p className="text-indigo-600 dark:text-indigo-400 font-medium">{post.hashtags}</p>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    {isUr ? 'ویڈیو اسٹوڈیو پرامپٹ: ' : 'Video Studio Prompt: '}
                  </span>
                  {post.videoPrompt}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenVideoWithPrompt(post.videoPrompt)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>{isUr ? 'ویڈیو اسٹوڈیو میں بنائیں' : 'Create Video in Studio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(post)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedId === post.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === post.id ? (isUr ? 'کاپی ہو گیا' : 'Copied') : (isUr ? 'کیپشن اور ٹیگز کاپی' : 'Copy Caption & Tags')}</span>
                  </button>
                  {post.platforms.map((p) => {
                    const href = UPLOAD_URLS[p];
                    if (!href) return null;
                    return (
                      <a
                        key={p}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{isUr ? `${p} اپلوڈ` : `Upload ${p}`}</span>
                      </a>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
