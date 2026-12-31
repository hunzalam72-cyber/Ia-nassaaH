import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/hassan';

interface PWAInstallButtonProps {
  language: Language;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  language,
  compact = false,
}) => {
  const isUr = language === 'ur';
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-600/10 dark:bg-indigo-500/15 hover:bg-indigo-600 hover:text-white text-indigo-700 dark:text-indigo-300 font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs' : 'px-3 py-1.5 text-xs'
        }`}
        title={isUr ? 'ایپ انسٹال کریں' : 'Install HASSAN AI App'}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {isUr ? 'ایپ انسٹال کریں' : 'Install App'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    {isUr ? 'HASSAN AI موبائل ایپ انسٹال کریں' : 'Install HASSAN AI App'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isIOS ? 'iPhone / iPad (Safari)' : 'Android & Desktop (Chrome / Edge)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside">
                <li>
                  {isUr
                    ? 'Safari میں نیچے Share آئیکن پر ٹیپ کریں۔'
                    : 'Tap the Share button in the Safari toolbar.'}
                </li>
                <li>
                  {isUr
                    ? 'نیچے سکرول کر کے "Add to Home Screen" منتخب کریں۔'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
                <li>
                  {isUr
                    ? 'اوپر "Add" پر ٹیپ کریں — ایپ آپ کے فون پر آ جائے گی۔'
                    : 'Tap "Add" — HASSAN AI will launch full-screen like a native app.'}
                </li>
              </ol>
            ) : (
              <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside">
                <li>
                  {isUr
                    ? 'اس سائٹ کو الگ Chrome براؤزر ٹیب میں کھولیں۔'
                    : 'Open this app directly in a full Chrome or Edge browser tab.'}
                </li>
                <li>
                  {isUr
                    ? 'اوپر دائیں طرف مینیو (⋮) پر کلک کریں اور "Install App" یا "Add to Home screen" دبائیں۔'
                    : 'Tap the browser menu (⋮) and choose "Install app" or "Add to Home screen".'}
                </li>
                <li>
                  {isUr
                    ? 'انسٹال ہونے کے بعد ایپ بغیر براؤزر بار کے موبائل ایپ کی طرح چلے گی۔'
                    : 'Once added, it runs full-screen with offline shell support and quick shortcuts.'}
                </li>
              </ol>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <a
                href={typeof window !== 'undefined' ? window.location.href : '/'}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                {isUr ? 'الگ ٹیب میں کھولیں ↗' : 'Open Full Tab ↗'}
              </a>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
              >
                {isUr ? 'سمجھ آ گئی' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
