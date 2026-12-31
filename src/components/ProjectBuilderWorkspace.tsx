import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  Monitor,
  Rocket,
  Smartphone,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Language, PublishedSiteSummary, UserProfile } from '../types/hassan';

interface ProjectBuilderWorkspaceProps {
  mode: 'website' | 'app';
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
  onOpenPublicShowcase?: () => void;
}

const WEBSITE_TEMPLATES = [
  { id: 'Business', en: 'Business', ur: 'بزنس' },
  { id: 'Shop / Store', en: 'Online Shop', ur: 'دکان / اسٹور' },
  { id: 'Restaurant', en: 'Restaurant', ur: 'ریسٹورنٹ' },
  { id: 'Portfolio', en: 'Portfolio', ur: 'پورٹ فولیو' },
  { id: 'Education / Academy', en: 'School / LMS', ur: 'اسکول / اکیڈمی' },
  { id: 'Mosque / Islamic', en: 'Islamic Center', ur: 'مسجد / اسلامی' },
  { id: 'Clinic / Hospital', en: 'Clinic / Medical', ur: 'کلینک / ہسپتال' },
  { id: 'Real Estate', en: 'Real Estate', ur: 'پراپرٹی / رئیل اسٹیٹ' },
  { id: 'News / Blog', en: 'News / Blog', ur: 'خبریں / بلاگ' },
  { id: 'Travel / Agency', en: 'Travel Agency', ur: 'ٹریول ایجنسی' },
  { id: 'Job Portal', en: 'Jobs & Services', ur: 'جابز / نوکریاں' },
  { id: 'Custom Website', en: 'Any Custom Type', ur: 'اپنی مرضی کی ویب سائٹ' },
];

const APP_TEMPLATES = [
  { id: 'Shop Khata / Ledger App', en: 'Shop Khata', ur: 'دکان کھاتہ' },
  { id: 'Task & Habit Tracker', en: 'Task Tracker', ur: 'روزمرہ کام' },
  { id: 'Expense & Budget App', en: 'Budget App', ur: 'اخراجات ایپ' },
  { id: 'Quiz & Study App', en: 'Quiz App', ur: 'کوئز اور پڑھائی' },
  { id: 'Booking & Appointment App', en: 'Booking App', ur: 'بکنگ ایپ' },
  { id: 'Inventory / Stock App', en: 'Stock Manager', ur: 'اسٹاک مینجر' },
  { id: 'Mini Game App', en: 'Interactive Game', ur: 'گیم ایپ' },
  { id: 'Delivery / Order App', en: 'Delivery / Orders', ur: 'آرڈر / ڈلیوری' },
  { id: 'Social / Community App', en: 'Social / Chat UI', ur: 'سوشل / کمیونٹی' },
  { id: 'Fitness / Gym App', en: 'Fitness / Health', ur: 'فٹنس / صحت' },
  { id: 'Notes & Voice Memos App', en: 'Notes & Diary', ur: 'نوٹس / ڈائری' },
  { id: 'Custom App', en: 'Any Custom App', ur: 'اپنی مرضی کی ایپ' },
];

export const ProjectBuilderWorkspace: React.FC<ProjectBuilderWorkspaceProps> = ({
  mode,
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
  onOpenPublicShowcase,
}) => {
  const isUr = language === 'ur';
  const isApp = mode === 'app';
  const templates = isApp ? APP_TEMPLATES : WEBSITE_TEMPLATES;

  const [template, setTemplate] = useState(templates[0].id);
  const [prompt, setPrompt] = useState('');
  const [refineText, setRefineText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [html, setHtml] = useState('');

  const [activeTab, setActiveTab] = useState<'preview' | 'code'>('preview');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>(isApp ? 'mobile' : 'desktop');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishedSite, setPublishedSite] = useState<PublishedSiteSummary | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleBuild = async (isRefine = false) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const text = isRefine ? refineText.trim() : prompt.trim();
    if (!text) return;

    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const res = await apiRequest<{
        title: string;
        summary: string;
        html: string;
        creditsRemaining: number;
      }>('/api/ai/build-project', {
        method: 'POST',
        body: JSON.stringify({
          kind: mode,
          prompt: isRefine ? prompt.trim() : text,
          template,
          language,
          currentHtml: isRefine ? html : undefined,
          refineInstruction: isRefine ? text : undefined,
        }),
      });
      setTitle(res.title);
      setSummary(res.summary);
      setHtml(res.html);
      setActiveTab('preview');
      if (isRefine) setRefineText('');
      onCreditsUpdated(res.creditsRemaining);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Build failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!html) return;
    try {
      await navigator.clipboard.writeText(html);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (title || mode).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || mode;
    a.download = `${slug}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSave = async () => {
    if (!user || !html) return;
    try {
      await apiRequest('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          toolId: isApp ? 'app-builder' : 'website-builder',
          toolName: isApp ? 'Create App' : 'Create Website',
          title: title || (isApp ? 'Custom App' : 'Custom Website'),
          prompt: prompt.slice(0, 1500),
          content: html.slice(0, 60_000),
        }),
      });
      setSaved(true);
    } catch {
      // Ignore save error
    }
  };

  const handlePublishPublic = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!html) return;
    setPublishing(true);
    setError(null);
    try {
      const res = await apiRequest<{ site: PublishedSiteSummary; publicPath: string }>('/api/sites/publish', {
        method: 'POST',
        body: JSON.stringify({
          kind: mode,
          title: title || (isApp ? 'Custom App' : 'Custom Website'),
          category: template,
          summary: summary || prompt.slice(0, 180),
          html,
          existingId: publishedSite?.id,
        }),
      });
      setPublishedSite(res.site);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish publicly.');
    } finally {
      setPublishing(false);
    }
  };

  const publicUrl = publishedSite ? `${window.location.origin}/site/${publishedSite.slug}` : '';

  const handleCopyPublicUrl = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            {isApp ? <Smartphone className="w-6 h-6 text-indigo-500" /> : <Globe className="w-6 h-6 text-indigo-500" />}
            <span>
              {isApp
                ? isUr
                  ? 'ایپ بنائیں (Create App)'
                  : 'Create App'
                : isUr
                  ? 'ویب سائٹ بنائیں (Create Website)'
                  : 'Create Website'}
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isApp
              ? isUr
                ? 'اردو یا انگلش میں اپنی ایپ لکھیں — مکمل چلنے والی موبائل ایپ فوراً تیار کر کے آزمائیں اور ڈاؤن لوڈ کریں۔'
                : 'Describe your app idea in English or Urdu to generate a working interactive mobile-first web app with live preview and HTML export.'
              : isUr
                ? 'اردو یا انگلش میں لکھ کر مکمل رسپانسیو ویب سائٹ بنائیں، لائیو دیکھیں، تبدیلی کروائیں اور HTML ڈاؤن لوڈ کریں۔'
                : 'Describe any website in English or Urdu to build a responsive multi-section site with live preview, edits, code view, and HTML download.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenPublicShowcase && (
            <button
              type="button"
              onClick={onOpenPublicShowcase}
              className="px-3 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-indigo-500/20 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isUr ? 'پبلک گیلری دیکھیں' : 'View Public Gallery'}</span>
            </button>
          )}
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isUr ? '5 کریڈٹس (تبدیلی: 3 کریڈٹس · پبلک: مفت)' : '5 credits · Refine: 3c · Publish: Free'}
          </div>
        </div>
      </div>

      {/* Prompt + Template Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {templates.map((tpl) => {
            const active = template === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setTemplate(tpl.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {isUr ? tpl.ur : tpl.en}
              </button>
            );
          })}
        </div>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            isApp
              ? isUr
                ? 'مثال: کریانہ دکان کے لیے ایک کھاتہ ایپ بنائیں جس میں گاہک کا نام، ادھار رقم، واپسی اور کل بیلنس خود حساب ہو...'
                : 'Example: Build a daily shop khata ledger app to track customer names, credit/debit amounts, search, and total balance...'
              : isUr
                ? 'مثال: لاہور کے ایک بریانی ریسٹورنٹ کی خوبصورت ویب سائٹ بنائیں جس میں مینو، قیمتیں اور آرڈر فارم ہو...'
                : 'Example: Build a modern bakery website with hero banner, menu items with prices, customer reviews, and an order form...'
          }
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isUr ? 'آپ اردو یا انگلش دونوں زبانوں میں لکھ سکتے ہیں۔' : 'Works in both English & Urdu.'}
          </span>
          <button
            type="button"
            disabled={loading || !prompt.trim()}
            onClick={() => void handleBuild(false)}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            <span>
              {loading
                ? isUr
                  ? 'تیار ہو رہا ہے...'
                  : 'Building...'
                : isApp
                  ? isUr
                    ? 'ایپ بنائیں'
                    : 'Generate App'
                  : isUr
                    ? 'ویب سائٹ بنائیں'
                    : 'Generate Website'}
            </span>
          </button>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs">
            {error}
          </div>
        )}
      </div>

      {/* Live Preview & Code Workspace */}
      {html && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{title}</div>
              {summary && <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">{summary}</div>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800/80 p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                    activeTab === 'preview' ? 'bg-white dark:bg-[#0D132D] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{isUr ? 'لائیو' : 'Preview'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('code')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                    activeTab === 'code' ? 'bg-white dark:bg-[#0D132D] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>{isUr ? 'کوڈ' : 'Code'}</span>
                </button>
              </div>

              {activeTab === 'preview' && (
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800/80 p-0.5">
                  <button
                    type="button"
                    aria-label="Desktop View"
                    onClick={() => setViewport('desktop')}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      viewport === 'desktop' ? 'bg-white dark:bg-[#0D132D] text-indigo-600 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Mobile View"
                    onClick={() => setViewport('mobile')}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      viewport === 'mobile' ? 'bg-white dark:bg-[#0D132D] text-indigo-600 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isUr ? 'کاپی' : 'Copied') : isUr ? 'کوڈ کاپی' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSave()}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {saved ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Bookmark className="w-3.5 h-3.5" />}
                <span>{saved ? (isUr ? 'محفوظ' : 'Saved') : isUr ? 'سیو' : 'Save'}</span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishPublic()}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
                <span>
                  {publishedSite
                    ? isUr
                      ? 'پبلک اپ ڈیٹ'
                      : 'Update Live'
                    : isUr
                      ? 'پبلک کریں (Live)'
                      : 'Publish Public'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isUr ? 'ڈاؤن لوڈ HTML' : 'Download'}</span>
              </button>
            </div>
          </div>

          {publishedSite && (
            <div className="px-4 py-3 bg-emerald-500/10 border-b border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {isUr
                    ? 'مبارک ہو! آپ کی تخلیق اب پبلک اور لائیو ہے!'
                    : 'Your creation is now live and visible publicly!'}
                </div>
                <div className="text-[11px] font-mono text-slate-700 dark:text-slate-200 truncate">{publicUrl}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyPublicUrl()}
                  className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-white dark:bg-[#0D132D] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? (isUr ? 'لنک کاپی' : 'Copied') : isUr ? 'لنک کاپی کریں' : 'Copy Link'}</span>
                </button>
                <a
                  href={`/site/${publishedSite.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isUr ? 'لائیو کھولیں' : 'Open Public Site'}</span>
                </a>
                {onOpenPublicShowcase && (
                  <button
                    type="button"
                    onClick={onOpenPublicShowcase}
                    className="px-3 py-1.5 rounded-lg border border-indigo-500/40 text-indigo-700 dark:text-indigo-300 text-xs font-medium cursor-pointer"
                  >
                    {isUr ? 'پبلک گیلری' : 'Gallery'}
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'preview' ? (
            <div className="bg-slate-100 dark:bg-[#070B19] p-4 flex justify-center">
              <div
                className={`bg-white shadow-xl overflow-hidden transition-all duration-200 ${
                  viewport === 'mobile'
                    ? 'w-[390px] max-w-full h-[680px] rounded-[28px] border-[8px] border-slate-900'
                    : 'w-full h-[600px] rounded-xl border border-slate-300 dark:border-slate-700'
                }`}
              >
                <iframe
                  title={title || 'Generated Preview'}
                  sandbox="allow-scripts"
                  srcDoc={html}
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            </div>
          ) : (
            <pre className="p-4 bg-[#070B19] text-emerald-200 text-xs font-mono overflow-auto max-h-[600px] leading-relaxed">
              <code>{html}</code>
            </pre>
          )}

          {/* Quick Follow-Up Edit Bar */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-slate-50/70 dark:bg-[#090E23]">
            <input
              type="text"
              value={refineText}
              onChange={(e) => setRefineText(e.target.value)}
              placeholder={
                isUr
                  ? 'کچھ تبدیل کروانا ہو تو لکھیں (مثلاً: رنگ نیلا کر دیں یا نیا بٹن لگائیں)...'
                  : 'Ask for any edit (e.g., change colors to dark emerald, add a WhatsApp button)...'
              }
              className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] text-xs focus:outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              disabled={loading || !refineText.trim()}
              onClick={() => void handleBuild(true)}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              <span>{isUr ? 'تبدیل کریں (3c)' : 'Apply Edit (3c)'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
