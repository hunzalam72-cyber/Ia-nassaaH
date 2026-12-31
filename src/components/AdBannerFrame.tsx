import React, { useMemo } from 'react';
import { AD_NETWORK_CONFIG, type BannerAdId } from '../config/ads';

const SANDBOX_FLAGS = 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms';

function escapeAttr(value: string): string {
  return value.replace(/[^a-zA-Z0-9:/._-]/g, '');
}

function buildBannerSrcDoc(banner: (typeof AD_NETWORK_CONFIG.banners)[BannerAdId]): string {
  const key = escapeAttr(banner.key);
  const src = escapeAttr(banner.src);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  html, body { margin: 0; padding: 0; overflow: hidden; background: transparent; display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; }
</style>
</head>
<body>
<script>
  atOptions = {
    'key' : '${key}',
    'format' : 'iframe',
    'height' : ${banner.height},
    'width' : ${banner.width},
    'params' : {}
  };
</script>
<script data-cfasync="false" src="${src}"></script>
</body>
</html>`;
}

function buildNativeSrcDoc(): string {
  const containerId = escapeAttr(AD_NETWORK_CONFIG.nativeBanner.containerId);
  const src = escapeAttr(AD_NETWORK_CONFIG.nativeBanner.src);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  html, body { margin: 0; padding: 4px; background: transparent; font-family: system-ui, sans-serif; color: #94a3b8; }
</style>
</head>
<body>
<script async fetchpriority="high" data-cfasync="false" src="${src}"></script>
<div id="${containerId}"></div>
</body>
</html>`;
}

function buildAuxiliaryScriptsSrcDoc(isUr: boolean): string {
  const popunderSrc = escapeAttr(AD_NETWORK_CONFIG.popunderSrc);
  const socialBarSrc = escapeAttr(AD_NETWORK_CONFIG.socialBarSrc);
  const badge = isUr ? 'اسپانسرڈ آفر' : 'Sponsored Offer';
  const cta = isUr ? 'اشتہار دیکھنے کے لیے یہاں کلک کریں' : 'Tap here to open sponsored ad';
  const dir = isUr ? 'rtl' : 'ltr';
  return `<!doctype html>
<html dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
    font-family: system-ui, -apple-system, sans-serif;
  }
  .tap-surface {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    padding: 10px 14px;
    border-radius: 10px;
    background: linear-gradient(90deg, #f59e0b 0%, #ea580c 100%);
    color: #0f172a;
    cursor: pointer;
    user-select: none;
    text-decoration: none;
    font-size: 13px;
    font-weight: 700;
  }
  .badge {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    background: rgba(15, 23, 42, 0.14);
    padding: 3px 8px;
    border-radius: 999px;
    white-space: nowrap;
  }
  .cta {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .arrow {
    font-size: 16px;
    line-height: 1;
    flex-shrink: 0;
  }
</style>
</head>
<body>
<div class="tap-surface" role="button" tabindex="0">
  <span class="badge">${badge}</span>
  <span class="cta">${cta}</span>
  <span class="arrow">${isUr ? '←' : '→'}</span>
</div>
<script data-cfasync="false" src="${popunderSrc}"></script>
<script data-cfasync="false" src="${socialBarSrc}"></script>
</body>
</html>`;
}

interface AdBannerSlotProps {
  bannerId: BannerAdId;
  className?: string;
  eager?: boolean;
}

export const AdBannerSlot: React.FC<AdBannerSlotProps> = ({
  bannerId,
  className = '',
  eager = false,
}) => {
  const banner = AD_NETWORK_CONFIG.banners[bannerId];
  const srcDoc = useMemo(() => buildBannerSrcDoc(banner), [banner]);

  return (
    <div
      className={`overflow-hidden flex items-center justify-center rounded-lg bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/70 ${className}`}
      style={{ width: banner.width, height: banner.height, maxWidth: '100%' }}
    >
      <iframe
        title={banner.label}
        srcDoc={srcDoc}
        sandbox={SANDBOX_FLAGS}
        loading={eager ? 'eager' : 'lazy'}
        width={banner.width}
        height={banner.height}
        className="border-0 block"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
};

interface AdNativeCardProps {
  className?: string;
  label?: string;
  eager?: boolean;
  tall?: boolean;
}

export const AdNativeCard: React.FC<AdNativeCardProps> = ({
  className = '',
  label = 'Sponsored',
  eager = false,
  tall = false,
}) => {
  const srcDoc = useMemo(() => buildNativeSrcDoc(), []);

  return (
    <div
      className={`rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/60 p-2 ${className}`}
    >
      <div className="px-1 pb-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <iframe
        title="Sponsored Native Banner"
        srcDoc={srcDoc}
        sandbox={SANDBOX_FLAGS}
        loading={eager ? 'eager' : 'lazy'}
        className={`w-full ${tall ? 'min-h-[260px]' : 'min-h-[110px]'} border-0 block rounded-lg bg-transparent`}
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
};

/**
 * Isolated frame for Popunder and Social Bar ad tags so they load on open
 * and trigger on click without accessing app login tokens, passwords, or camera APIs.
 */
export const AdAuxiliaryScriptFrame: React.FC<{ active: boolean; language?: 'en' | 'ur' }> = ({
  active,
  language = 'en',
}) => {
  const isUr = language === 'ur';
  const srcDoc = useMemo(() => buildAuxiliaryScriptsSrcDoc(isUr), [isUr]);
  if (!active) return null;

  return (
    <iframe
      title={isUr ? 'اسپانسرڈ آفر' : 'Sponsored Offer'}
      srcDoc={srcDoc}
      sandbox={SANDBOX_FLAGS}
      className="w-full h-[54px] border-0 block rounded-xl bg-transparent overflow-hidden"
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
};

/**
 * Dismissible floating sponsor bar that mounts immediately when the app opens
 * (excluding login/admin screens) so the popunder & social bar scripts load
 * right away and trigger when a visitor clicks on the bar.
 */
export const FloatingPopunderSponsorBar: React.FC<{ language?: 'en' | 'ur' }> = ({
  language = 'en',
}) => {
  const isUr = language === 'ur';
  const [dismissed, setDismissed] = React.useState(false);

  if (dismissed) return null;

  return (
    <div
      dir={isUr ? 'rtl' : 'ltr'}
      className="fixed bottom-3 inset-x-3 sm:inset-x-auto sm:end-4 z-40 sm:w-[360px] rounded-2xl border border-amber-500/40 bg-white/95 dark:bg-[#0B1126]/95 shadow-2xl backdrop-blur-md p-2 flex items-center gap-2"
    >
      <div className="flex-1 min-w-0">
        <AdAuxiliaryScriptFrame active language={language} />
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={isUr ? 'بند کریں' : 'Dismiss'}
        className="w-7 h-7 rounded-full border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
      >
        ×
      </button>
    </div>
  );
};

export const ResponsiveTopAdBanner: React.FC<{ label?: string }> = ({ label = 'Sponsored' }) => (
  <div className="w-full flex flex-col items-center justify-center gap-1 py-1">
    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">{label}</span>
    <div className="hidden lg:flex justify-center w-full">
      <AdBannerSlot bannerId="leaderboard728x90" />
    </div>
    <div className="hidden sm:flex lg:hidden justify-center w-full">
      <AdBannerSlot bannerId="banner468x60" />
    </div>
    <div className="flex sm:hidden justify-center w-full">
      <AdBannerSlot bannerId="mobileBanner320x50" />
    </div>
  </div>
);

export const AdSideRail: React.FC = () => (
  <aside
    aria-label="Sponsored"
    className="hidden 2xl:flex flex-col items-center gap-4 w-[176px] shrink-0 pt-4 px-2 sticky top-16 h-fit"
  >
    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Sponsored</span>
    <AdBannerSlot bannerId="skyscraper160x600" />
    <AdBannerSlot bannerId="skyscraper160x300" />
  </aside>
);
