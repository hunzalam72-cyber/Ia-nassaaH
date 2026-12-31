import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { Language } from '../types/hassan';

export const OfflineBanner: React.FC<{ language: Language }> = ({ language }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 rounded-xl bg-amber-600 text-white px-4 py-2.5 text-xs font-semibold shadow-xl inline-flex items-center gap-2"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {language === 'ur'
          ? 'آپ آف لائن ہیں — کیش شدہ ڈیٹا استعمال ہو رہا ہے۔'
          : 'You are offline — showing cached app shell.'}
      </span>
    </div>
  );
};
