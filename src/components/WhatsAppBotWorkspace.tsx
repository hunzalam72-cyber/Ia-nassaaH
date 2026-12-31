import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  MessageCircle,
  Power,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Language, UserProfile } from '../types/hassan';

interface WhatsAppBotWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

interface WhatsAppConfig {
  enabled: boolean;
  phoneNumberId: string;
  verifyToken: string;
  hasAccessToken: boolean;
  tokenPreview: string;
  displayName: string;
  tone: string;
  businessInfo: string;
  customInstructions: string;
  blockedKeywords: string;
  updatedAt: string | null;
}

interface WhatsAppLogItem {
  id: string;
  senderPhone: string;
  senderName: string;
  incomingText: string;
  replyText: string;
  source: string;
  deliveryStatus: string;
  createdAt: string;
}

const TONE_OPTIONS = [
  { id: 'friendly', en: 'Friendly & Natural', ur: 'دوستانہ اور قدرتی' },
  { id: 'islamic', en: 'Islamic Polite', ur: 'اسلامی و باادب انداز' },
  { id: 'professional', en: 'Professional', ur: 'پروفیشنل / دفتری' },
  { id: 'sales', en: 'Shop & Sales', ur: 'دکان / بزنس سیلز' },
  { id: 'study', en: 'Study Helper', ur: 'پڑھائی اور استاد' },
];

export const WhatsAppBotWorkspace: React.FC<WhatsAppBotWorkspaceProps> = ({
  language,
  user,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [config, setConfig] = useState<WhatsAppConfig>({
    enabled: false,
    phoneNumberId: '',
    verifyToken: '',
    hasAccessToken: false,
    tokenPreview: '',
    displayName: user?.name || '',
    tone: 'friendly',
    businessInfo: '',
    customInstructions: '',
    blockedKeywords: '',
    updatedAt: null,
  });
  const [accessTokenInput, setAccessTokenInput] = useState('');
  const [logs, setLogs] = useState<WhatsAppLogItem[]>([]);

  // Instant reply tester state
  const [testSenderName, setTestSenderName] = useState('');
  const [testSenderPhone, setTestSenderPhone] = useState('');
  const [testIncoming, setTestIncoming] = useState('');
  const [lastReply, setLastReply] = useState<string>('');
  const [lastWaMeUrl, setLastWaMeUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const webhookUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/whatsapp/webhook` : '/api/whatsapp/webhook';

  const copyText = (key: string, value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const loadConfigAndLogs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ config: WhatsAppConfig; logs: WhatsAppLogItem[] }>('/api/whatsapp/config');
      setConfig(res.config);
      setLogs(Array.isArray(res.logs) ? res.logs : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load WhatsApp settings.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadConfigAndLogs();
  }, [loadConfigAndLogs]);

  const handleSaveConfig = async (overrideEnabled?: boolean) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        enabled: typeof overrideEnabled === 'boolean' ? overrideEnabled : config.enabled,
        phoneNumberId: config.phoneNumberId.trim(),
        verifyToken: config.verifyToken.trim(),
        accessToken: accessTokenInput.trim() || undefined,
        displayName: config.displayName.trim(),
        tone: config.tone,
        businessInfo: config.businessInfo,
        customInstructions: config.customInstructions,
        blockedKeywords: config.blockedKeywords,
      };
      const res = await apiRequest<{ config: WhatsAppConfig }>('/api/whatsapp/config', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setConfig(res.config);
      setAccessTokenInput('');
      setNotice(
        isUr
          ? 'واٹس ایپ اے آئی کی سیٹنگز محفوظ ہو گئیں!'
          : 'WhatsApp AI settings saved successfully!'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearToken = async () => {
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ config: WhatsAppConfig }>('/api/whatsapp/config', {
        method: 'POST',
        body: JSON.stringify({
          enabled: config.enabled,
          phoneNumberId: config.phoneNumberId,
          verifyToken: config.verifyToken,
          clearAccessToken: true,
          displayName: config.displayName,
          tone: config.tone,
          businessInfo: config.businessInfo,
          customInstructions: config.customInstructions,
          blockedKeywords: config.blockedKeywords,
        }),
      });
      setConfig(res.config);
      setAccessTokenInput('');
      setNotice(isUr ? 'سیو کیا گیا ایکسیس ٹوکن ہٹا دیا گیا۔' : 'Saved access token removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove token.');
    } finally {
      setSaving(false);
    }
  };

  const handleSimulateReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!testIncoming.trim()) return;
    setSimulating(true);
    setError(null);
    setNotice(null);
    setLastReply('');
    setLastWaMeUrl('');
    try {
      const res = await apiRequest<{
        skipped: boolean;
        reason?: string;
        replyText: string;
        waMeUrl: string | null;
        log: WhatsAppLogItem;
      }>('/api/whatsapp/simulate', {
        method: 'POST',
        body: JSON.stringify({
          senderName: testSenderName.trim(),
          senderPhone: testSenderPhone.trim(),
          incomingText: testIncoming.trim(),
        }),
      });
      if (res.skipped) {
        setNotice(res.reason || (isUr ? 'یہ میسج آپ کے رول کی وجہ سے روک دیا گیا۔' : 'Skipped per your keyword rule.'));
      } else {
        setLastReply(res.replyText);
        setLastWaMeUrl(res.waMeUrl || '');
      }
      if (res.log) {
        setLogs((prev) => [res.log, ...prev.filter((l) => l.id !== res.log.id)]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI reply.');
    } finally {
      setSimulating(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    try {
      await apiRequest(`/api/whatsapp/logs/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setLogs((prev) => prev.filter((item) => item.id !== id));
    } catch {
      // ignore
    }
  };

  if (!user) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
          <MessageCircle className="w-8 h-8" />
        </div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {isUr ? 'واٹس ایپ اے آئی کنٹرول سینٹر' : 'WhatsApp AI Auto-Reply Control Center'}
        </h2>
        <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
          {isUr
            ? 'اپنے واٹس ایپ کے آنے والے میسجز کا AI سے خودکار جواب دینے اور فوری ریپلائی تیار کرنے کے لیے لاگ ان کریں۔'
            : 'Sign in to configure AI auto-replies for your official WhatsApp Business account or draft one-tap replies instantly.'}
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
        >
          {isUr ? 'لاگ ان / سائن اپ کریں' : 'Sign In / Sign Up'}
        </button>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header Banner */}
      <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-white to-slate-50 dark:from-emerald-950/40 dark:via-[#0D132D] dark:to-[#090E23] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs">
            <MessageCircle className="w-4 h-4" />
            <span>{isUr ? 'آفیشل واٹس ایپ AI آٹو ریپلائی' : 'OFFICIAL WHATSAPP AI CONTROL'}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {isUr ? 'واٹس ایپ میسجز کو AI سے کنٹرول کریں' : 'Control WhatsApp Messages with HASSAN AI'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {isUr
              ? 'نیچے کسی بھی آنے والے میسج کا AI جواب فوری تیار کر کے ایک کلک سے واٹس ایپ پر بھیجیں، یا 24/7 مکمل خودکار جواب کے لیے اپنا آفیشل Meta WhatsApp Business Cloud API جوڑیں۔'
              : 'Draft and send AI replies in one tap with zero setup below, or connect your official Meta WhatsApp Business Cloud API for 24/7 automatic replies.'}
          </p>
        </div>

        <button
          type="button"
          disabled={saving || loading}
          onClick={() => void handleSaveConfig(!config.enabled)}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
            config.enabled
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
              : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
          }`}
        >
          <Power className="w-4 h-4" />
          <span>
            {config.enabled
              ? isUr
                ? 'آٹو ریپلائی: آن'
                : 'Auto-Reply: ON'
              : isUr
                ? 'آٹو ریپلائی: آف'
                : 'Auto-Reply: OFF'}
          </span>
        </button>
      </div>

      {/* Honest security note */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <p>
          {isUr
            ? 'سیکیورٹی وضاحت: کوئی بھی ویب سائٹ آپ کی اجازت کے بغیر ذاتی واٹس ایپ اکاؤنٹ کو چپکے سے کنٹرول نہیں کر سکتی۔ مکمل خودکار جواب کے لیے آفیشل Meta WhatsApp Business Cloud API استعمال کریں — اور آپ کا ایکسیس ٹوکن محفوظ طریقے سے صرف سرور پر رہتا ہے اور کسی کو دکھایا نہیں جاتا۔'
            : 'Security note: No website can silently take over a personal WhatsApp account. For true 24/7 auto-replies, connect your official Meta WhatsApp Business Cloud API credentials below. Your access token stays encrypted/masked server-side and is never shown back in the browser.'}
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Instant One-Tap WhatsApp AI Reply Generator (Works immediately!) */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-500" />
              <span>{isUr ? 'فوری واٹس ایپ AI ریپلائی (بغیر سیٹ اپ)' : 'Instant AI Reply & One-Tap Send'}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isUr
                ? 'کسی بھی واٹس ایپ میسج کو یہاں پیسٹ کریں — AI آپ کی سیٹنگ کے مطابق فوراً جواب لکھ کر دے گا۔'
                : 'Paste any incoming WhatsApp message here to test your rules or send the AI reply immediately via wa.me.'}
            </p>
          </div>

          <form onSubmit={handleSimulateReply} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'بھیجنے والے کا نام (اختیاری)' : 'Sender Name (optional)'}
                </label>
                <input
                  type="text"
                  value={testSenderName}
                  onChange={(e) => setTestSenderName(e.target.value)}
                  placeholder={isUr ? 'مثلاً علی / کسٹمر' : 'e.g., Ali'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'فون نمبر ملک کوڈ کے ساتھ' : 'WhatsApp Number (with code)'}
                </label>
                <input
                  type="text"
                  value={testSenderPhone}
                  onChange={(e) => setTestSenderPhone(e.target.value)}
                  placeholder="923001234567"
                  dir="ltr"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isUr ? 'آنے والا واٹس ایپ میسج *' : 'Incoming WhatsApp Message *'}
              </label>
              <textarea
                rows={3}
                required
                value={testIncoming}
                onChange={(e) => setTestIncoming(e.target.value)}
                placeholder={
                  isUr
                    ? 'مثلاً: السلام علیکم بھائی، آپ کی دکان کتنے بجے کھلتی ہے اور ڈیلیوری کا کیا ریٹ ہے؟'
                    : 'e.g., Assalamu Alaikum, what are your shop timings and delivery charges?'
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>

            <button
              type="submit"
              disabled={simulating || !testIncoming.trim()}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
              <span>{simulating ? (isUr ? 'AI جواب لکھ رہا ہے...' : 'Generating Reply...') : isUr ? 'AI سے جواب تیار کریں' : 'Generate AI Reply'}</span>
            </button>
          </form>

          {lastReply && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-3">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {isUr ? 'تیار شدہ AI جواب:' : 'AI Reply Ready:'}
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                {lastReply}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => copyText('last-reply', lastReply)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'last-reply' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'last-reply' ? (isUr ? 'کاپی ہو گیا' : 'Copied') : isUr ? 'جواب کاپی کریں' : 'Copy Reply'}</span>
                </button>
                {lastWaMeUrl && (
                  <a
                    href={lastWaMeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isUr ? 'واٹس ایپ میں کھول کر بھیجیں' : 'Send on WhatsApp'}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </section>

        {/* 2. AI Rules, Tone & Business Context */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4">
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
            {isUr ? 'AI کا انداز اور جواب کے اصول' : 'AI Personality & Reply Rules'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isUr ? 'آپ کا / کاروبار کا نام' : 'Display / Business Name'}
              </label>
              <input
                type="text"
                value={config.displayName}
                onChange={(e) => setConfig((prev) => ({ ...prev, displayName: e.target.value }))}
                placeholder="HASSAN Traders"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isUr ? 'جواب کا لہجہ (Tone)' : 'Reply Tone'}
              </label>
              <select
                value={config.tone}
                onChange={(e) => setConfig((prev) => ({ ...prev, tone: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white"
              >
                {TONE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {isUr ? opt.ur : opt.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {isUr ? 'کاروبار / اکاؤنٹ کی معلومات (اوقات، قیمت، پتہ، رابطہ)' : 'Business / Info Context (hours, prices, location)'}
            </label>
            <textarea
              rows={3}
              value={config.businessInfo}
              onChange={(e) => setConfig((prev) => ({ ...prev, businessInfo: e.target.value }))}
              placeholder={
                isUr
                  ? 'مثلاً: دکان صبح 9 سے رات 9 بجے تک کھلی ہے۔ پورے پاکستان میں ڈلیوری 250 روپے ہے۔'
                  : 'e.g., Open 9 AM to 9 PM Mon-Sat. Nationwide delivery fee Rs. 250.'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {isUr ? 'خصوصی ہدایات (AI کس طرح جواب دے)' : 'Custom Instructions'}
            </label>
            <textarea
              rows={2}
              value={config.customInstructions}
              onChange={(e) => setConfig((prev) => ({ ...prev, customInstructions: e.target.value }))}
              placeholder={
                isUr
                  ? 'مثلاً: ہر سلام کا جواب وعليكم السلام سے دیں، اور مختصر جواب لکھیں۔'
                  : 'e.g., Keep replies under 3 sentences and ask for city when taking orders.'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {isUr ? 'ان الفاظ پر AI خودکار جواب نہ دے (کاما سے الگ کریں)' : 'Manual-Reply Keywords (comma-separated)'}
            </label>
            <input
              type="text"
              value={config.blockedKeywords}
              onChange={(e) => setConfig((prev) => ({ ...prev, blockedKeywords: e.target.value }))}
              placeholder={isUr ? 'مثلاً: شکایت, ریفنڈ, urgent, complaint' : 'e.g., complaint, refund, urgent, lawyer'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveConfig()}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isUr ? 'سیٹنگز محفوظ کریں' : 'Save Rules & Settings'}</span>
          </button>
        </section>
      </div>

      {/* 3. Official Meta WhatsApp Business Cloud API Connection */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-500" />
              <span>{isUr ? 'آفیشل WhatsApp Business Cloud API سیٹ اپ (24/7 آٹو ریپلائی)' : 'Official Meta WhatsApp Business Cloud API Setup'}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isUr
                ? 'Meta Developers پورٹل میں یہ Webhook URL اور Verify Token ڈال کر اپنا WhatsApp نمبر جوڑیں۔'
                : 'Paste the Webhook URL and Verify Token below into your Meta Developers WhatsApp app configuration.'}
            </p>
          </div>
          <span
            className={`inline-flex items-center self-start px-3 py-1 rounded-lg text-xs font-semibold ${
              config.hasAccessToken && config.phoneNumberId
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {config.hasAccessToken && config.phoneNumberId
              ? isUr
                ? 'API ٹوکن محفوظ ہے'
                : 'Cloud API Linked'
              : isUr
                ? 'ابھی کنیکٹ نہیں'
                : 'Not Connected Yet'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {isUr ? 'Webhook Callback URL' : 'Webhook Callback URL'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={webhookUrl}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#090E23] text-xs text-slate-700 dark:text-slate-300 font-mono"
              />
              <button
                type="button"
                onClick={() => copyText('webhook', webhookUrl)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedKey === 'webhook' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{isUr ? 'کاپی' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {isUr ? 'Verify Token (کم از کم 6 حروف)' : 'Webhook Verify Token (6+ chars)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                dir="ltr"
                value={config.verifyToken}
                onChange={(e) => setConfig((prev) => ({ ...prev, verifyToken: e.target.value }))}
                placeholder={isUr ? 'سیو کرنے پر خود بن جائے گا' : 'Auto-generated on save if empty'}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white font-mono"
              />
              {config.verifyToken && (
                <button
                  type="button"
                  onClick={() => copyText('verify', config.verifyToken)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedKey === 'verify' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isUr ? 'کاپی' : 'Copy'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {isUr ? 'WhatsApp Phone Number ID (صرف ہندسے)' : 'WhatsApp Phone Number ID (digits only)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={config.phoneNumberId}
              onChange={(e) => setConfig((prev) => ({ ...prev, phoneNumberId: e.target.value }))}
              placeholder="123456789012345"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white font-mono"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {isUr ? 'Permanent Access Token (سرور پر محفوظ رہتا ہے)' : 'Permanent Access Token (stored server-side)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="password"
                dir="ltr"
                value={accessTokenInput}
                onChange={(e) => setAccessTokenInput(e.target.value)}
                placeholder={
                  config.hasAccessToken
                    ? `${isUr ? 'محفوظ شدہ:' : 'Saved:'} ${config.tokenPreview}`
                    : 'EAAG...'
                }
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white font-mono"
              />
              {config.hasAccessToken && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleClearToken()}
                  className="px-3 py-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium cursor-pointer shrink-0"
                >
                  {isUr ? 'ہٹائیں' : 'Clear'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveConfig()}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isUr ? 'API کنکشن محفوظ کریں' : 'Save Cloud API Settings'}</span>
          </button>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {isUr
              ? 'Meta Webhook میں فیلڈ "messages" سبسکرائب کریں۔'
              : 'Subscribe to the "messages" webhook field inside Meta Developers.'}
          </span>
        </div>
      </section>

      {/* 4. Message & Auto-Reply Log */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
            {isUr ? 'واٹس ایپ میسجز اور AI جوابات کی ہسٹری' : 'Recent WhatsApp Messages & AI Replies'}
          </h3>
          <button
            type="button"
            onClick={() => void loadConfigAndLogs()}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isUr ? 'تازہ کریں' : 'Refresh'}</span>
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            {isUr
              ? 'ابھی تک کوئی واٹس ایپ میسج لاگ نہیں ہوا۔ اوپر فوری ٹیسٹر میں پہلا میسج آزمائیں!'
              : 'No messages logged yet. Test an incoming message above or connect your webhook.'}
          </p>
        ) : (
          <div className="space-y-3">
            {logs.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090E23] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {item.senderName || item.senderPhone || (isUr ? 'واٹس ایپ رابطہ' : 'Contact')}
                    </span>
                    {item.senderPhone && <span dir="ltr">{item.senderPhone}</span>}
                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {item.source === 'webhook' ? 'Cloud API' : isUr ? 'ٹیسٹ / ڈرافٹ' : 'Draft'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded ${
                        item.deliveryStatus === 'sent'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : item.deliveryStatus === 'skipped'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : item.deliveryStatus === 'send_failed'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {item.deliveryStatus}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                    <button
                      type="button"
                      aria-label="Delete log"
                      onClick={() => void handleDeleteLog(item.id)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-500">{isUr ? 'آیا میسج:' : 'Incoming:'}</span> {item.incomingText}
                </div>
                <div className="text-xs text-emerald-800 dark:text-emerald-300">
                  <span className="font-semibold">{isUr ? 'AI جواب:' : 'AI Reply:'}</span> {item.replyText}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
