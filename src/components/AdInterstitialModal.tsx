import React, { useEffect, useState } from 'react';
import { Clock, ExternalLink, Play, Volume2, X } from 'lucide-react';
import { AD_INTERSTITIAL_SKIP_SECONDS, AD_NETWORK_CONFIG } from '../config/ads';
import type { Language } from '../types/hassan';
import { AdAuxiliaryScriptFrame, AdBannerSlot, AdNativeCard } from './AdBannerFrame';

export type AdGateReason = 'app-open' | 'switch-feature' | 'close-feature';

interface AdInterstitialModalProps {
  open: boolean;
  reason: AdGateReason;
  adKey?: number;
  language: Language;
  onContinue: () => void;
  onOpenWatchAds?: () => void;
}

export const AdInterstitialModal: React.FC<AdInterstitialModalProps> = ({
  open,
  reason,
  adKey = 0,
  language,
  onContinue,
  onOpenWatchAds,
}) => {
  const isUr = language === 'ur';
  const [secondsLeft, setSecondsLeft] = useState<number>(AD_INTERSTITIAL_SKIP_SECONDS);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(AD_INTERSTITIAL_SKIP_SECONDS);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(id);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, reason, adKey]);

  if (!open) return null;

  const progressPct = Math.min(
    100,
    Math.max(0, ((AD_INTERSTITIAL_SKIP_SECONDS - secondsLeft) / AD_INTERSTITIAL_SKIP_SECONDS) * 100)
  );
  const canClose = secondsLeft <= 0;

  const links = AD_NETWORK_CONFIG.directLinks;
  const featuredLink = links[adKey % links.length] || links[0];

  const heading =
    reason === 'app-open'
      ? isUr
        ? 'ایپ کھل رہی ہے — مکمل اسپانسرڈ اشتہار'
        : 'Welcome — Full-Screen Sponsored Ad'
      : reason === 'close-feature'
        ? isUr
          ? 'آپشن بند ہو رہا ہے — اسپانسرڈ اشتہار'
          : 'Closing Option — Sponsored Ad'
        : isUr
          ? 'نیا آپشن کھلنے سے پہلے — اسپانسرڈ اشتہار'
          : 'Before Opening — Sponsored Ad';

  return (
    <div
      className="fixed inset-0 z-[120] w-screen h-screen bg-[#040712] text-white flex flex-col overflow-hidden"
      dir={isUr ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
    >
      {/* Top Progress Bar (30s countdown) */}
      <div className="w-full h-1.5 bg-slate-800 shrink-0">
        <div
          className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-[width] duration-1000 ease-linear"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Top Full-Screen Ad Header */}
      <div className="px-4 sm:px-6 py-3 bg-[#090F24] border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider shrink-0">
            <Volume2 className="w-3.5 h-3.5" />
            <span>{isUr ? 'اشتہار' : 'AD'}</span>
          </span>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-white truncate">{heading}</h2>
            <p className="text-[11px] text-slate-400 truncate">
              {canClose
                ? isUr
                  ? 'اشتہار مکمل ہو گیا — اب اوپر کٹ (×) بٹن سے بند کریں۔'
                  : 'Ad finished — tap Close (×) to continue.'
                : isUr
                  ? `بند کرنے کا بٹن ${secondsLeft} سیکنڈ بعد ظاہر ہوگا`
                  : `Close button unlocks in ${secondsLeft}s`}
            </p>
          </div>
        </div>

        {/* Locked Countdown / Unlocked X Cut Button */}
        {canClose ? (
          <button
            type="button"
            onClick={onContinue}
            aria-label={isUr ? 'اشتہار بند کریں' : 'Close Ad'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold shadow-lg cursor-pointer shrink-0 transition-transform active:scale-95"
          >
            <X className="w-4 h-4 stroke-[3]" />
            <span>{isUr ? 'بند کریں' : 'Close'}</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-amber-400 text-xs sm:text-sm font-mono font-bold tabular-nums shrink-0">
            <Clock className="w-4 h-4" />
            <span>{isUr ? `${secondsLeft} سیکنڈ` : `${secondsLeft}s`}</span>
          </div>
        )}
      </div>

      {/* Full-Screen Scrollable Ad Stage */}
      <div
        key={`ad-stage-${adKey}-${reason}`}
        className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col items-center justify-start gap-4 bg-gradient-to-b from-[#060B1D] via-[#09112A] to-[#040712]"
      >
        <div className="w-full max-w-4xl space-y-4">
          {/* Primary Clickable Sponsor Offer Banner (Popunder + Social Bar inside isolated sandbox) */}
          <AdAuxiliaryScriptFrame active={open} language={language} />

          {/* Featured Large Clickable CTA */}
          <a
            href={featuredLink.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-rose-500/20 hover:from-amber-500/30 hover:to-rose-500/30 p-4 sm:p-5 transition-colors"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  {isUr ? 'اسپانسر کی مکمل آفر' : 'Featured Sponsor Offer'}
                </div>
                <div className="text-base sm:text-lg font-extrabold text-white">
                  {isUr
                    ? 'مکمل اشتہار اور اسپانسر ویب سائٹ دیکھنے کے لیے کلک کریں'
                    : 'Tap anywhere here to open the full sponsor ad in a new tab'}
                </div>
              </div>
              <span className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold shrink-0">
                <ExternalLink className="w-4 h-4" />
                <span>{isUr ? 'ابھی کھولیں' : 'Open Now'}</span>
              </span>
            </div>
          </a>

          {/* Wide Leaderboard / Tablet / Mobile Banner */}
          <div className="hidden lg:flex justify-center w-full">
            <AdBannerSlot bannerId="leaderboard728x90" eager />
          </div>
          <div className="hidden sm:flex lg:hidden justify-center w-full">
            <AdBannerSlot bannerId="banner468x60" eager />
          </div>
          <div className="flex sm:hidden justify-center w-full">
            <AdBannerSlot bannerId="mobileBanner320x50" eager />
          </div>

          {/* Center Display Ad + Tall Full-Image Native Ad Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-5 flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
              <AdBannerSlot bannerId="rectangle300x250" eager />
            </div>
            <div className="md:col-span-7 flex flex-col">
              <AdNativeCard
                eager
                tall
                className="flex-1 bg-slate-900/70 border-slate-800"
                label={isUr ? 'اسپانسرڈ تصاویر اور لنکس' : 'Sponsored Images & Offers'}
              />
            </div>
          </div>

          {/* All 4 Direct Sponsor Link Buttons */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold text-slate-400 text-center">
              {isUr ? 'مزید اسپانسر اشتہارات (کلک کر کے کھولیں)' : 'More Sponsor Links (Tap to Open)'}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {links.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isUr ? link.labelUr : link.labelEn}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Sticky Action Footer */}
      <div className="px-4 sm:px-6 py-3 bg-[#090F24] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {onOpenWatchAds ? (
          <button
            type="button"
            disabled={!canClose}
            onClick={onOpenWatchAds}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-300 text-xs font-semibold hover:bg-emerald-900/60 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isUr ? 'اشتہار دیکھ کر کریڈٹ کمائیں' : 'Watch Ads & Earn Credits'}</span>
          </button>
        ) : (
          <span className="text-xs text-slate-400">
            {isUr ? 'اسپانسرڈ اشتہار جاری ہے' : 'Sponsored advertisement'}
          </span>
        )}

        <button
          type="button"
          disabled={!canClose}
          onClick={onContinue}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors shrink-0 ${
            canClose
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
              : 'bg-slate-800 text-slate-400 cursor-not-allowed'
          }`}
        >
          {canClose
            ? isUr
              ? '× اشتہار بند کریں اور آگے بڑھیں'
              : '× Close Ad & Continue'
            : isUr
              ? `برائے مہربانی ${secondsLeft} سیکنڈ انتظار کریں...`
              : `Please wait ${secondsLeft}s...`}
        </button>
      </div>
    </div>
  );
};
