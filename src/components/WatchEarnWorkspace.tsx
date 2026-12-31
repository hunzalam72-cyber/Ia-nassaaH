import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Megaphone,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import { AD_NETWORK_CONFIG, AD_WATCH_MIN_SECONDS, AD_WATCH_REWARD_CREDITS } from '../config/ads';
import { apiRequest } from '../lib/api';
import { AdAuxiliaryScriptFrame, AdBannerSlot, AdNativeCard } from './AdBannerFrame';
import type {
  CreatorHubResponse,
  Language,
  UserProfile,
  WatchEarnVideoItem,
} from '../types/hassan';

interface AdEarnStatus {
  rewardCredits: number;
  minSeconds: number;
  dailyLimit: number;
  watchedToday: number;
  remainingToday: number;
}

interface WatchEarnWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
}

const CLIENT_WATCH_SECONDS = 25;

export const WatchEarnWorkspace: React.FC<WatchEarnWorkspaceProps> = ({
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';
  const [data, setData] = useState<CreatorHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Watch & Earn player modal
  const [activeWatchVideo, setActiveWatchVideo] = useState<WatchEarnVideoItem | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(CLIENT_WATCH_SECONDS);
  const [watchReady, setWatchReady] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const timerRef = useRef<number | null>(null);

  // Admin Watch & Earn manager state
  const [syncing, setSyncing] = useState(false);
  const [adminVideoUrl, setAdminVideoUrl] = useState('');
  const [adminVideoTitle, setAdminVideoTitle] = useState('');
  const [adminVideoReward, setAdminVideoReward] = useState('2');
  const [addingAdminVideo, setAddingAdminVideo] = useState(false);

  // Watch Ads & Earn state
  const [sectionTab, setSectionTab] = useState<'ads' | 'videos'>('ads');
  const [adStatus, setAdStatus] = useState<AdEarnStatus>({
    rewardCredits: AD_WATCH_REWARD_CREDITS,
    minSeconds: AD_WATCH_MIN_SECONDS,
    dailyLimit: 15,
    watchedToday: 0,
    remainingToday: 15,
  });
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [adSessionToken, setAdSessionToken] = useState('');
  const [adSecondsLeft, setAdSecondsLeft] = useState<number>(AD_WATCH_MIN_SECONDS);
  const [adReady, setAdReady] = useState(false);
  const [adClaiming, setAdClaiming] = useState(false);
  const [adStarting, setAdStarting] = useState(false);
  const [adRoundKey, setAdRoundKey] = useState(0);
  const adTimerRef = useRef<number | null>(null);

  const isAdmin = user?.role === 'admin';

  const loadAdStatus = useCallback(async () => {
    try {
      const res = await apiRequest<{ ok: boolean } & AdEarnStatus>('/api/ads/status');
      if (res.ok) {
        setAdStatus({
          rewardCredits: res.rewardCredits,
          minSeconds: res.minSeconds,
          dailyLimit: res.dailyLimit,
          watchedToday: res.watchedToday,
          remainingToday: res.remainingToday,
        });
      }
    } catch {
      // Keep default display values if offline
    }
  }, []);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<CreatorHubResponse>('/api/creator/hub');
      setData(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isUr
          ? 'ویڈیوز لوڈ کرنے میں مسئلہ آیا۔'
          : 'Failed to load Watch & Earn videos.'
      );
    } finally {
      setLoading(false);
    }
  }, [isUr]);

  useEffect(() => {
    void loadVideos();
    void loadAdStatus();
  }, [loadVideos, loadAdStatus, user?.id]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
      if (adTimerRef.current !== null) {
        window.clearInterval(adTimerRef.current);
      }
    };
  }, []);

  const clearFlash = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  const stopWatchTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopAdTimer = () => {
    if (adTimerRef.current !== null) {
      window.clearInterval(adTimerRef.current);
      adTimerRef.current = null;
    }
  };

  const handleStartWatchAd = async () => {
    clearFlash();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (adStatus.remainingToday <= 0) {
      setErrorMsg(
        isUr
          ? `آج کی اشتہار دیکھنے کی حد (${adStatus.dailyLimit}) پوری ہو چکی ہے۔ کل دوبارہ آئیں!`
          : `Daily ad limit (${adStatus.dailyLimit}) reached. Come back tomorrow!`
      );
      return;
    }

    stopAdTimer();
    setAdStarting(true);
    try {
      const res = await apiRequest<{
        ok: true;
        sessionToken: string;
        minSeconds: number;
        watchedToday: number;
        remainingToday: number;
        dailyLimit: number;
      }>('/api/ads/watch/start', { method: 'POST', body: JSON.stringify({}) });

      setAdStatus((prev) => ({
        ...prev,
        minSeconds: res.minSeconds,
        watchedToday: res.watchedToday,
        remainingToday: res.remainingToday,
        dailyLimit: res.dailyLimit,
      }));
      setAdSessionToken(res.sessionToken);
      setAdSecondsLeft(res.minSeconds || AD_WATCH_MIN_SECONDS);
      setAdReady(false);
      setAdRoundKey((k) => k + 1);
      setAdModalOpen(true);

      adTimerRef.current = window.setInterval(() => {
        setAdSecondsLeft((prev) => {
          if (prev <= 1) {
            stopAdTimer();
            setAdReady(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isUr
            ? 'اشتہار سیشن شروع کرنے میں مسئلہ آیا۔'
            : 'Unable to start ad session.'
      );
    } finally {
      setAdStarting(false);
    }
  };

  const handleCloseAdModal = () => {
    stopAdTimer();
    setAdModalOpen(false);
    setAdSessionToken('');
    setAdReady(false);
  };

  const handleClaimAdReward = async () => {
    if (!adSessionToken || !user) return;
    clearFlash();
    setAdClaiming(true);
    try {
      const res = await apiRequest<{
        ok: true;
        creditsAwarded: number;
        creditsRemaining: number;
        watchedToday: number;
        remainingToday: number;
      }>('/api/ads/watch/claim', {
        method: 'POST',
        body: JSON.stringify({ sessionToken: adSessionToken }),
      });

      onCreditsUpdated(res.creditsRemaining);
      setAdStatus((prev) => ({
        ...prev,
        watchedToday: res.watchedToday,
        remainingToday: res.remainingToday,
      }));
      setSuccessMsg(
        isUr
          ? `مبارک ہو! اشتہار دیکھنے کے +${res.creditsAwarded} کریڈٹس آپ کے اکاؤنٹ میں جمع ہو گئے۔`
          : `Earned +${res.creditsAwarded} credits from watching the sponsored ad!`
      );
      handleCloseAdModal();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isUr
            ? 'کریڈٹس حاصل کرنے میں مسئلہ آیا۔'
            : 'Could not claim ad reward.'
      );
    } finally {
      setAdClaiming(false);
    }
  };

  const handleOpenWatchVideo = async (video: WatchEarnVideoItem) => {
    clearFlash();
    if (!user) {
      onRequireAuth();
      return;
    }
    stopWatchTimer();
    setActiveWatchVideo(video);

    if (video.claimed) {
      setSecondsLeft(0);
      setWatchReady(false);
      return;
    }

    setSecondsLeft(CLIENT_WATCH_SECONDS);
    setWatchReady(false);

    try {
      await apiRequest(`/api/creator/watch/${encodeURIComponent(video.id)}/start`, {
        method: 'POST',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start watch timer.');
      return;
    }

    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          stopWatchTimer();
          setWatchReady(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleCloseWatchModal = () => {
    stopWatchTimer();
    setActiveWatchVideo(null);
  };

  const handleClaimWatchReward = async () => {
    if (!activeWatchVideo || !user) return;
    clearFlash();
    setClaiming(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        creditsAwarded: number;
        creditsRemaining: number;
      }>(`/api/creator/watch/${encodeURIComponent(activeWatchVideo.id)}/claim`, {
        method: 'POST',
      });
      onCreditsUpdated(res.creditsRemaining);
      setSuccessMsg(
        isUr
          ? `مبارک ہو! اس ویڈیو کے +${res.creditsAwarded} کریڈٹس آپ کے اکاؤنٹ میں شامل ہو گئے۔`
          : `Awarded +${res.creditsAwarded} credits to your account!`
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              watchVideos: prev.watchVideos.map((v) =>
                v.id === activeWatchVideo.id ? { ...v, claimed: true } : v
              ),
            }
          : prev
      );
      setActiveWatchVideo((prev) => (prev ? { ...prev, claimed: true } : prev));
      setWatchReady(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isUr
          ? 'کریڈٹ حاصل کرنے میں مسئلہ آیا۔'
          : 'Could not claim reward.'
      );
    } finally {
      setClaiming(false);
    }
  };

  const handleAdminSyncRss = async () => {
    clearFlash();
    setSyncing(true);
    try {
      const res = await apiRequest<{ ok: boolean; syncedCount: number }>(
        '/api/admin/watch-videos/sync',
        { method: 'POST', body: JSON.stringify({}) }
      );
      setSuccessMsg(
        isUr
          ? `یوٹیوب چینل سے ${res.syncedCount} تازہ ترین ویڈیوز سنک ہو گئیں۔`
          : `Synced ${res.syncedCount} latest videos from YouTube.`
      );
      await loadVideos();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'YouTube RSS sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleAdminAddWatchVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFlash();
    setAddingAdminVideo(true);
    try {
      await apiRequest('/api/admin/watch-videos', {
        method: 'POST',
        body: JSON.stringify({
          videoUrl: adminVideoUrl.trim(),
          title: adminVideoTitle.trim() || 'TLP MEDIA 786 Video',
          rewardCredits: Number(adminVideoReward) || 2,
        }),
      });
      setAdminVideoUrl('');
      setAdminVideoTitle('');
      setSuccessMsg(
        isUr ? 'نئی واچ اینڈ ارن ویڈیو شامل ہو گئی۔' : 'Added video to Watch & Earn list.'
      );
      await loadVideos();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add video.');
    } finally {
      setAddingAdminVideo(false);
    }
  };

  const handleAdminDeleteWatchVideo = async (videoId: string) => {
    clearFlash();
    try {
      await apiRequest(`/api/admin/watch-videos/${encodeURIComponent(videoId)}`, {
        method: 'DELETE',
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              watchVideos: prev.watchVideos.filter((v) => v.id !== videoId),
            }
          : prev
      );
      setSuccessMsg(isUr ? 'ویڈیو ہٹا دی گئی۔' : 'Watch video removed.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove video.');
    }
  };

  const claimedCount = useMemo(
    () => (data?.watchVideos || []).filter((v) => v.claimed).length,
    [data?.watchVideos]
  );

  const totalWatchCount = data?.watchVideos.length ?? 0;
  const rewardPerVideo = data?.watchRewardCredits ?? 2;
  const earnedFromWatch = claimedCount * rewardPerVideo;

  return (
    <div
      className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6"
      dir={isUr ? 'rtl' : 'ltr'}
    >
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-red-600 dark:text-red-400">
              <Youtube className="w-4 h-4" />
              <span>{isUr ? 'واچ اینڈ ارن' : 'Watch & Earn'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {isUr
                ? `ویڈیو دیکھیں اور فی ویڈیو +${rewardPerVideo} کریڈٹ حاصل کریں`
                : `Watch Official Videos & Earn +${rewardPerVideo} Credits Each`}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              {isUr
                ? `${data?.channelTitle || 'TLP MEDIA 786'} چینل کی ویڈیو کھول کر مختصر ٹائمر مکمل کریں اور ہر ویڈیو کے بدلے +${rewardPerVideo} ان-ایپ کریڈٹس اپنے اکاؤنٹ میں جمع کریں۔`
                : `Play videos from ${data?.channelTitle || 'TLP MEDIA 786'}, finish the short timer, and claim +${rewardPerVideo} in-app credits once per video.`}
            </p>
          </div>

          <a
            href={data?.channelUrl || 'https://youtube.com/@tlpmedia-786'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors shrink-0"
          >
            <Youtube className="w-4 h-4" />
            <span>{data?.channelTitle || 'TLP MEDIA 786'}</span>
          </a>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isUr ? 'فی ویڈیو ریوارڈ' : 'Per Video'}
            </div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              +{rewardPerVideo} {isUr ? 'کریڈٹ' : 'Cr'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isUr ? 'مکمل شدہ ویڈیوز' : 'Watched'}
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {claimedCount} / {totalWatchCount}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isUr ? 'حاصل کردہ کریڈٹ' : 'Credits Earned'}
            </div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              +{earnedFromWatch}
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher Tabs: Watch Ads | Watch YouTube Videos */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setSectionTab('ads')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            sectionTab === 'ads'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>{isUr ? 'اشتہار دیکھیں (+کریڈٹ)' : 'Watch Ads (+Credits)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setSectionTab('videos')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            sectionTab === 'videos'
              ? 'bg-red-600 text-white'
              : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Youtube className="w-4 h-4" />
          <span>{isUr ? 'یوٹیوب ویڈیوز دیکھیں' : 'Watch YouTube Videos'}</span>
        </button>
      </div>

      {/* Flash Alerts */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg('')} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* WATCH ADS & EARN SECTION */}
      {sectionTab === 'ads' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                  <Megaphone className="w-4 h-4" />
                  <span>{isUr ? 'ایڈز واچ اینڈ ارن' : 'Watch Ads & Earn'}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {isUr
                    ? `اسپانسرڈ اشتہار دیکھیں اور +${adStatus.rewardCredits} کریڈٹ کمائیں`
                    : `Watch Sponsored Ads & Earn +${adStatus.rewardCredits} Credits`}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl">
                  {isUr
                    ? `صرف ${adStatus.minSeconds} سیکنڈ کا اشتہار دیکھیں یا اسپانسر لنک کھولیں اور روزانہ ${adStatus.dailyLimit} مرتبہ مفت ان-ایپ کریڈٹس حاصل کریں۔`
                    : `View a sponsored ad for ${adStatus.minSeconds} seconds and earn +${adStatus.rewardCredits} in-app credits up to ${adStatus.dailyLimit} times per day.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={adStarting || adStatus.remainingToday <= 0}
                  onClick={() => void handleStartWatchAd()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {adStarting
                      ? isUr
                        ? 'لوڈ ہو رہا ہے...'
                        : 'Starting...'
                      : adStatus.remainingToday <= 0
                        ? isUr
                          ? 'آج کی حد مکمل'
                          : 'Daily Limit Reached'
                        : isUr
                          ? `ابھی اشتہار دیکھیں (+${adStatus.rewardCredits})`
                          : `Watch Ad (+${adStatus.rewardCredits} Cr)`}
                  </span>
                </button>

                <a
                  href={AD_NETWORK_CONFIG.directLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{isUr ? 'ڈائریکٹ اسپانسر لنک 1' : 'Direct Sponsor 1'}</span>
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {AD_NETWORK_CONFIG.directLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isUr ? link.labelUr : link.labelEn}</span>
                </a>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUr ? 'فی اشتہار' : 'Per Ad'}
                </div>
                <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  +{adStatus.rewardCredits} {isUr ? 'کریڈٹ' : 'Cr'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUr ? 'آج دیکھے گئے' : 'Watched Today'}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {adStatus.watchedToday} / {adStatus.dailyLimit}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isUr ? 'آج باقی' : 'Remaining'}
                </div>
                <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
                  {adStatus.remainingToday}
                </div>
              </div>
            </div>

            {/* Inline sponsored banner slots */}
            <div className="pt-2 flex flex-col lg:flex-row items-center justify-center gap-4">
              <AdBannerSlot bannerId="rectangle300x250" />
              <div className="hidden sm:block">
                <AdBannerSlot bannerId="banner468x60" />
              </div>
              <div className="block sm:hidden">
                <AdBannerSlot bannerId="mobileBanner320x50" />
              </div>
            </div>
          </div>

          <AdNativeCard label={isUr ? 'اسپانسرڈ اشتہارات' : 'Sponsored'} />
        </div>
      )}

      {/* Admin YouTube Video Manager */}
      {sectionTab === 'videos' && isAdmin && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                {isUr
                  ? 'ایڈمن یوٹیوب ویڈیو منیجر (TLP MEDIA 786)'
                  : 'Admin YouTube Video Manager (TLP MEDIA 786)'}
              </h3>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                {isUr
                  ? 'تازہ ترین 15 ویڈیوز خودکار سنک ہوتی ہیں۔ پرانی یا اضافی ویڈیو نیچے لنک سے شامل کریں۔'
                  : 'Latest 15 videos sync automatically via YouTube RSS. Paste any older or extra video URL below.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAdminSyncRss()}
              disabled={syncing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{isUr ? 'چینل ویڈیوز سنک کریں' : 'Sync Channel RSS'}</span>
            </button>
          </div>
          <form
            onSubmit={handleAdminAddWatchVideo}
            className="grid grid-cols-1 md:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={adminVideoUrl}
              onChange={(e) => setAdminVideoUrl(e.target.value)}
              placeholder={isUr ? 'یوٹیوب ویڈیو لنک یا ID' : 'YouTube Video URL or ID'}
              required
              className="md:col-span-5 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={adminVideoTitle}
              onChange={(e) => setAdminVideoTitle(e.target.value)}
              placeholder={isUr ? 'ویڈیو کا عنوان' : 'Video title (optional)'}
              className="md:col-span-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={adminVideoReward}
              onChange={(e) => setAdminVideoReward(e.target.value)}
              className="md:col-span-1 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-white text-center tabular-nums"
            />
            <button
              type="submit"
              disabled={addingAdminVideo}
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isUr ? 'شامل کریں' : 'Add Video'}</span>
            </button>
          </form>
        </div>
      )}

      {sectionTab === 'videos' && (loading && !data ? (
        <div className="py-16 text-center text-sm text-slate-500">
          {isUr ? 'ویڈیوز لوڈ ہو رہی ہیں...' : 'Loading videos...'}
        </div>
      ) : data && data.watchVideos.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <Youtube className="w-10 h-10 text-red-500 mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isUr
              ? 'ابھی کوئی واچ اینڈ ارن ویڈیو موجود نہیں۔'
              : 'No Watch & Earn videos synced yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(data?.watchVideos || []).map((video) => (
            <div
              key={video.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
            >
              <div className="relative aspect-video bg-slate-900">
                <img
                  src={video.thumbnailUrl}
                  alt={video.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => void handleOpenWatchVideo(video)}
                    className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-transform hover:scale-105"
                    aria-label={video.title}
                  >
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </button>
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <span className="font-semibold text-red-600 dark:text-red-400 truncate">
                      {video.channelTitle}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                      +{video.rewardCredits} {isUr ? 'کریڈٹ' : 'Cr'}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                    {video.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleOpenWatchVideo(video)}
                    className={`flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-colors ${
                      video.claimed
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                        : 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900'
                    }`}
                  >
                    {video.claimed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isUr ? 'کریڈٹ مل چکے' : 'Claimed'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>
                          {isUr
                            ? `دیکھیں (+${video.rewardCredits} کریڈٹ)`
                            : `Watch (+${video.rewardCredits} Credits)`}
                        </span>
                      </>
                    )}
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleAdminDeleteWatchVideo(video.id)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-600 hover:border-rose-300"
                      title={isUr ? 'ویڈیو ہٹائیں' : 'Remove video'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}

      {/* Honest in-app credits notice */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        {isUr
          ? 'اہم وضاحت: واچ اینڈ ارن سے ملنے والے کریڈٹس HASSAN AI کے ان-ایپ کریڈٹس ہیں جو ایپ کے ٹولز میں استعمال ہوتے ہیں، یہ بینک کیش ادائیگی نہیں ہے۔'
          : 'Note: Watch & Earn rewards are issued as in-app HASSAN AI Credits for use inside the app — they are not real cash bank payouts.'}
      </div>

      {/* WATCH & EARN PLAYER MODAL */}
      {activeWatchVideo && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div
            className="w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl"
            dir={isUr ? 'rtl' : 'ltr'}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {activeWatchVideo.channelTitle}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {activeWatchVideo.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseWatchModal}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-video bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${encodeURIComponent(activeWatchVideo.youtubeVideoId)}?rel=0`}
                title={activeWatchVideo.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>

            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                {activeWatchVideo.claimed ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {isUr
                        ? 'اس ویڈیو کے کریڈٹس آپ حاصل کر چکے ہیں۔'
                        : 'You already claimed the credits for this video.'}
                    </span>
                  </>
                ) : watchReady ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {isUr
                        ? `ٹائمر مکمل! اب +${activeWatchVideo.rewardCredits} کریڈٹ حاصل کریں۔`
                        : `Timer complete! Claim your +${activeWatchVideo.rewardCredits} credits now.`}
                    </span>
                  </>
                ) : (
                  <>
                    <Clock className="w-5 h-5 text-amber-500" />
                    <span className="tabular-nums">
                      {isUr
                        ? `+${activeWatchVideo.rewardCredits} کریڈٹ ان لاک ہونے میں ${secondsLeft} سیکنڈ باقی ہیں...`
                        : `Watch ${secondsLeft}s more to unlock +${activeWatchVideo.rewardCredits} credits...`}
                    </span>
                  </>
                )}
              </div>

              {!activeWatchVideo.claimed && (
                <button
                  type="button"
                  disabled={!watchReady || claiming}
                  onClick={() => void handleClaimWatchReward()}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold shrink-0"
                >
                  {claiming
                    ? isUr
                      ? 'جمع ہو رہے ہیں...'
                      : 'Claiming...'
                    : isUr
                    ? `+${activeWatchVideo.rewardCredits} کریڈٹ حاصل کریں`
                    : `Claim +${activeWatchVideo.rewardCredits} Credits`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SPONSORED AD WATCH PLAYER MODAL */}
      {adModalOpen && (
        <div className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-auto"
            dir={isUr ? 'rtl' : 'ltr'}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {isUr ? 'اسپانسرڈ اشتہار دیکھیں' : 'Watch Sponsored Ad'}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {isUr
                    ? `مکمل دیکھنے پر +${adStatus.rewardCredits} کریڈٹ`
                    : `Complete to earn +${adStatus.rewardCredits} Credits`}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseAdModal}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto" key={adRoundKey}>
              <div className="flex justify-center">
                <AdBannerSlot bannerId="rectangle300x250" />
              </div>
              <div className="hidden sm:flex justify-center">
                <AdBannerSlot bannerId="banner468x60" />
              </div>
              <div className="flex sm:hidden justify-center">
                <AdBannerSlot bannerId="mobileBanner320x50" />
              </div>
              <AdNativeCard label={isUr ? 'اسپانسرڈ لنکس' : 'Sponsored'} />
              <AdAuxiliaryScriptFrame active={adModalOpen} language={language} />
              <div className="flex flex-wrap justify-center gap-2">
                {AD_NETWORK_CONFIG.directLinks.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isUr ? link.labelUr : link.labelEn}</span>
                  </a>
                ))}
              </div>
            </div>

            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                {adReady ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {isUr
                        ? `ٹائمر مکمل! اب +${adStatus.rewardCredits} کریڈٹ حاصل کریں۔`
                        : `Complete! Claim your +${adStatus.rewardCredits} credits now.`}
                    </span>
                  </>
                ) : (
                  <>
                    <Clock className="w-5 h-5 text-amber-500" />
                    <span className="tabular-nums">
                      {isUr
                        ? `+${adStatus.rewardCredits} کریڈٹ ان لاک ہونے میں ${adSecondsLeft} سیکنڈ باقی ہیں...`
                        : `Wait ${adSecondsLeft}s to unlock +${adStatus.rewardCredits} credits...`}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={!adReady || adClaiming}
                onClick={() => void handleClaimAdReward()}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold shrink-0 cursor-pointer"
              >
                {adClaiming
                  ? isUr
                    ? 'جمع ہو رہے ہیں...'
                    : 'Claiming...'
                  : isUr
                    ? `+${adStatus.rewardCredits} کریڈٹ حاصل کریں`
                    : `Claim +${adStatus.rewardCredits} Credits`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
