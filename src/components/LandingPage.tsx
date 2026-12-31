import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Globe,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { HassanLogo } from './Logo';
import { PWAInstallButton } from './PWAInstallButton';
import { ToolIcon } from './ToolIcon';
import { COPY } from '../lib/i18n';
import {
  TOOLS_CATALOG,
  type Language,
  type ThemeMode,
  type ToolCategory,
  type ToolId,
  type UserProfile,
} from '../types/hassan';

interface LandingPageProps {
  language: Language;
  theme: ThemeMode;
  user: UserProfile | null;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onOpenWorkspace: (toolId?: ToolId, initialPrompt?: string) => void;
  onOpenPage: (page: 'auth' | 'pricing' | 'about' | 'contact' | 'privacy' | 'terms' | 'admin' | 'dashboard') => void;
}

const FAQS = [
  {
    qEn: 'What can I do with HASSAN AI?',
    qUr: 'میں HASSAN AI کے ساتھ کیا کر سکتا ہوں؟',
    aEn: 'You get 16 dedicated AI workspaces in one platform: general AI chat, long-form writing, coding help, Urdu-English translation, study quizzes, business planning, video script storyboards, email drafting, CV building, math step-by-step tutoring, and voice assistance.',
    aUr: 'آپ ایک ہی پلیٹ فارم پر 16 مخصوص اے آئی ٹولز استعمال کر سکتے ہیں: چیٹ، مضمون نویسی، کوڈنگ، اردو انگریزی ترجمہ، اسٹڈی نوٹس، بزنس پلان، ویڈیو اسکرپٹ، ای میل، سی وی بلڈر، ریاضی اور وائس اسسٹنٹ۔',
  },
  {
    qEn: 'How does the 100 free credits starter plan work?',
    qUr: '100 مفت کریڈٹس والا پلان کیسے کام کرتا ہے؟',
    aEn: 'Every newly registered account receives 100 free credits automatically, plus +50 bonus credits for subscribing on YouTube (1 Credit = Rs. 1). Video rates scale cleanly: 1-Min AI Video = 1 Credit, 3-Min = 30 Credits, 5-Min = 50 Credits, and 10-Min = 100 Credits.',
    aUr: 'ہر نئے اکاؤنٹ پر خودکار 100 مفت کریڈٹس اور یوٹیوب سبسکرائب پر +50 بونس ملتا ہے (1 کریڈٹ = 1 روپیہ)۔ ویڈیو نرخ: 1 منٹ ویڈیو = 1 کریڈٹ، 3 منٹ = 30 کریڈٹس، 5 منٹ = 50 کریڈٹس اور 10 منٹ ویڈیو = 100 کریڈٹس۔',
  },
  {
    qEn: 'Can I try HASSAN AI without creating an account?',
    qUr: 'کیا میں اکاؤنٹ بنائے بغیر HASSAN AI آزما سکتا ہوں؟',
    aEn: 'Yes. Guest users can try core text tools including AI Chat, AI Writer, AI Coding, AI Translator, Study Assistant, Email Writer, Summarizer, and Math Assistant up to 5 free requests per hour. Registering unlocks all 16 tools, 100 free credits, +50 YouTube bonus, chat history, and saved outputs.',
    aUr: 'جی ہاں، مہمان صارفین بنیادی ٹولز فی گھنٹہ 5 مفت درخواستوں تک آزما سکتے ہیں۔ مفت اکاؤنٹ بنانے سے تمام 16 ٹولز، 100 مفت کریڈٹس، +50 یوٹیوب بونس، چیٹ ہسٹری اور محفوظ مواد دستیاب ہو جاتا ہے۔',
  },
  {
    qEn: 'How do Image and Video generation work on the free tier?',
    qUr: 'مفت پلان میں تصویر اور ویڈیو جنریشن کیسے کام کرتی ہے؟',
    aEn: 'When a paid image or video model key is configured on the server, HASSAN AI generates images or video clips directly. On free-tier keys, HASSAN AI never fakes media—it transparently informs you and creates detailed production image prompts or scene-by-scene video scripts and storyboards instead.',
    aUr: 'اگر سرور پر پیڈ امیج یا ویڈیو ماڈل فعال ہو تو براہ راست میڈیا بنتا ہے، ورنہ مفت پلان پر جعلی نتائج دکھانے کے بجائے تفصیلی امیج پرامپٹس اور مکمل ویڈیو اسکرپٹ و اسٹوری بورڈ تیار کیا جاتا ہے۔',
  },
  {
    qEn: 'How can I buy more credits?',
    qUr: 'میں مزید کریڈٹس کیسے خرید سکتا ہوں؟',
    aEn: 'Credits cost Rs. 1 each (1 Credit = Rs. 1). Send payment to JazzCash (Ahmad yar: 03041200163) or Easypaisa (Muhammad Hasnain: 03401166948) and submit your Transaction ID (TID) inside Buy Credits in your dashboard. First purchase minimum is 500 Credits (Rs. 500); afterward you can buy any amount.',
    aUr: 'ایک کریڈٹ کی قیمت 1 روپیہ ہے۔ کریڈٹس خریدنے کے لیے JazzCash (Ahmad yar: 03041200163) یا Easypaisa (Muhammad Hasnain: 03401166948) پر رقم بھیج کر ڈیش بورڈ میں TID جمع کرائیں۔ پہلی بار کم از کم 500 کریڈٹس (500 روپے) لینا لازمی ہے، اس کے بعد جتنے مرضی کریڈٹس لے سکتے ہیں۔',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  language,
  theme,
  user,
  onToggleLanguage,
  onToggleTheme,
  onOpenWorkspace,
  onOpenPage,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';
  const [heroPrompt, setHeroPrompt] = useState('');
  const [activeCategory, setActiveCategory] = useState<ToolCategory>('all');
  const [toolSearch, setToolSearch] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [imgFallback1, setImgFallback1] = useState(false);
  const [imgFallback2, setImgFallback2] = useState(false);

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = heroPrompt.trim();
    onOpenWorkspace('chat', cleaned || undefined);
  };

  const filteredTools = TOOLS_CATALOG.filter((tool) => {
    const matchesCat = activeCategory === 'all' || tool.category === activeCategory;
    const q = toolSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      tool.nameEn.toLowerCase().includes(q) ||
      tool.nameUr.includes(q) ||
      tool.shortDescEn.toLowerCase().includes(q) ||
      tool.shortDescUr.includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div dir={isUr ? 'rtl' : 'ltr'} className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#060918] text-slate-900 dark:text-slate-100">
      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#060918]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <a href="#top" className="whitespace-nowrap shrink-0">
            <HassanLogo />
          </a>

          {/* Zone 2: 4-5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#top" className="hover:text-indigo-600 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.navHome}
            </a>
            <a href="#tools" className="hover:text-indigo-600 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.navTools}
            </a>
            <button
              type="button"
              onClick={() => onOpenPage('pricing')}
              className="hover:text-indigo-600 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.navPricing}
            </button>
            <button
              type="button"
              onClick={() => onOpenPage('about')}
              className="hover:text-indigo-600 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.navAbout}
            </button>
            <a href="#faq" className="hover:text-indigo-600 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.navFaq}
            </a>
          </nav>

          {/* Zone 3: Single primary action + mobile menu toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenWorkspace('chat')}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              {t.launchStudio}
            </button>
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] px-4 py-4 space-y-3">
            <div className="flex flex-col gap-2 text-sm font-medium">
              <a href="#tools" onClick={() => setMobileMenuOpen(false)} className="py-2 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70">
                {t.navTools}
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPage('pricing');
                }}
                className="text-start py-2 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
              >
                {t.navPricing}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPage('about');
                }}
                className="text-start py-2 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
              >
                {t.navAbout}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPage(user ? 'dashboard' : 'auth');
                }}
                className="text-start py-2 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
              >
                {user ? t.dashboard : t.signIn}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Secondary Utility Bar (below header per Top Bar Contract) */}
      <div className="border-b border-slate-200/60 dark:border-slate-800/60 bg-slate-100/70 dark:bg-[#090E23]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-medium tracking-wide">{t.tagline}</span>
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <PWAInstallButton language={language} compact />
            <button
              type="button"
              onClick={onToggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/60 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-500" />
              <span>{language === 'en' ? 'English / اردو' : 'اردو / English'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/60 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => onOpenPage('dashboard')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-medium hover:bg-indigo-600/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="tabular-nums">{user.credits} {t.creditsLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenPage('auth')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/60 text-slate-800 dark:text-slate-100 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.signIn}
              </button>
            )}
          </div>
        </div>
      </div>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70">
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,_rgba(79,70,229,0.16),_transparent_62%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.22),_transparent_62%)]" />
          <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-16 pb-20 sm:pt-24 sm:pb-24 relative">
            <div className="text-center max-w-3xl mx-auto space-y-5">
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400 tracking-wide">
                {t.tagline}
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4.5vw, 3.75rem)', textWrap: 'balance' }}
              >
                {t.heroTitle}
              </h1>
              <p className="text-xl sm:text-2xl font-medium text-slate-600 dark:text-slate-300">
                {t.heroSubtitle}
              </p>
              <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
                {isUr
                  ? 'ایک ہی جدید ڈیش بورڈ میں 16 اے آئی اسسٹنٹس: اردو اور انگریزی چیٹ، کوڈنگ، تحریر، ترجمہ، بزنس، تعلیم اور میڈیا اسکرپٹنگ۔'
                  : 'Access 16 specialized AI assistants from a single unified workspace—built for writing, coding, Urdu-English translation, study, business strategy, and media scripting.'}
              </p>
            </div>

            {/* Large AI Search / Chat Input */}
            <form
              onSubmit={handleHeroSubmit}
              className="mt-10 max-w-3xl mx-auto bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-2 shadow-xl shadow-indigo-950/5 dark:shadow-black/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 focus-within:border-indigo-500 transition-colors"
            >
              <div className="flex items-center flex-1 gap-3 px-3 py-2">
                <Search className="w-5 h-5 text-indigo-500 shrink-0" />
                <input
                  type="text"
                  value={heroPrompt}
                  onChange={(e) => setHeroPrompt(e.target.value)}
                  placeholder={t.heroPlaceholder}
                  className="w-full bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none text-sm sm:text-base"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{t.heroAskBtn}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Primary CTA & Quick Actions */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => (user ? onOpenWorkspace('chat') : onOpenPage('auth'))}
                className="px-6 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                {user ? t.launchStudio : t.getStarted}
              </button>
              <a
                href="#tools"
                className="px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium text-sm hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0"
              >
                {t.exploreTools}
              </a>
            </div>

            {/* Direct Studio Shortcuts (Video Editor 10-Min, Image Editor, Video Voice, Refer +30c) */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => onOpenWorkspace('video', heroPrompt.trim() || undefined)}
                className="px-3.5 py-2 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {isUr ? 'AI ویڈیو بنائیں (1 منٹ=1c · 5 منٹ=50c)' : 'Create AI Video (1m=1c · 5m=50c · 10m=100c)'}
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspace('image')}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] hover:border-indigo-500 text-slate-700 dark:text-slate-200 font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {isUr ? 'تصویر بنائیں و ایڈیٹر' : 'AI Image & Photo Editor'}
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspace('voice')}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] hover:border-indigo-500 text-slate-700 dark:text-slate-200 font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {isUr ? 'لائیو AI کال و آواز' : 'Live AI Call & Voice'}
              </button>
              <button
                type="button"
                onClick={() => onOpenPage(user ? 'dashboard' : 'auth')}
                className="px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {isUr ? 'ریفر کریں (+30 کریڈٹس)' : 'Refer & Earn +30 Credits'}
              </button>
            </div>

            {/* Quick Prompt Starters */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{isUr ? 'آزمائیں:' : 'Try asking:'}</span>
              {[
                isUr ? 'اردو میں ایک کاروباری ای میل لکھیں' : 'Draft a client proposal email',
                isUr ? 'پائتھن میں فاسٹ اے پی آئی مثال دیں' : 'Write a responsive React navbar',
                isUr ? 'مصنوعی ذہانت کا تعارف اردو میں' : 'Explain quantum computing simply',
              ].map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onOpenWorkspace('chat', sample)}
                  className="underline decoration-slate-300 dark:decoration-slate-700 underline-offset-4 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Featured Visual Bento + All 16 AI Tools */}
        <section id="tools" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.popularToolsTitle}
              </h2>
              <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base">{t.popularToolsDesc}</p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={toolSearch}
                  onChange={(e) => setToolSearch(e.target.value)}
                  placeholder={t.searchToolsPlaceholder}
                  className="w-full sm:w-64 ps-9 pe-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Asymmetric Bento Spotlight Cards using generated images */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10 items-stretch">
            <div className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] overflow-hidden grid grid-cols-1 sm:grid-cols-5 items-stretch">
              <div className="sm:col-span-2 relative min-h-[190px] bg-gradient-to-br from-indigo-950 via-slate-900 to-violet-950">
                {!imgFallback1 ? (
                  <img
                    src="/src/assets/images/tool_creative_studio_1797473569431.jpg"
                    alt="HASSAN AI Creative Studio Prism"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFallback1(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-indigo-300 text-xs font-mono">
                    Creative Suite
                  </div>
                )}
              </div>
              <div className="sm:col-span-3 p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Creative Studio</span>
                    <span aria-hidden="true">·</span>
                    <span>Writer, Video, Image &amp; Logo</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {isUr ? 'مواد، اسکرپٹ اور برانڈنگ اسٹوڈیو' : 'Content, Storyboard & Visual Suite'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {isUr
                      ? 'بلاگ مضامین، یوٹیوب اسکرپٹ، سین بہ سین ویڈیو اسٹوری بورڈ اور لوگو آئیڈیاز ایک ساتھ تیار کریں۔'
                      : 'Draft articles, full YouTube packages, scene-by-scene video storyboards, and studio image prompts from a structured workspace.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('writer')}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isUr ? 'اے آئی رائٹر کھولیں' : 'Open AI Writer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('video')}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isUr ? 'ویڈیو اسٹوڈیو' : 'Open Video Studio'}
                  </button>
                </div>
              </div>
            </div>

            <div className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] overflow-hidden grid grid-cols-1 sm:grid-cols-5 items-stretch">
              <div className="sm:col-span-2 relative min-h-[190px] bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950">
                {!imgFallback2 ? (
                  <img
                    src="/src/assets/images/tool_code_architecture_1797473570175.jpg"
                    alt="HASSAN AI Technical & Bilingual Intelligence"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFallback2(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-blue-300 text-xs font-mono">
                    Technical Engine
                  </div>
                )}
              </div>
              <div className="sm:col-span-3 p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Engineering &amp; Learning</span>
                    <span aria-hidden="true">·</span>
                    <span>Code, Math, Study &amp; Urdu</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {isUr ? 'کوڈنگ، ریاضی اور اردو ترجمہ انجن' : 'Code, Math & Bilingual Workspace'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {isUr
                      ? 'پروگرامنگ کوڈ، مرحلہ وار ریاضی کا حل، تعلیمی کوئز اور اردو انگریزی ترجمہ فوری حاصل کریں۔'
                      : 'Debug Python and TypeScript, solve math step-by-step, generate study MCQs, and translate fluently between English and Urdu.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('coding')}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isUr ? 'کوڈنگ اسسٹنٹ' : 'Open Coding Assistant'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('translator')}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isUr ? 'اردو مترجم' : 'Open Translator'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 dark:bg-[#0D132D] rounded-xl w-fit mb-8 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'all', labelEn: 'All 16 Tools', labelUr: 'تمام 16 ٹولز' },
                { id: 'conversation', labelEn: 'Chat & Voice', labelUr: 'چیٹ اور وائس' },
                { id: 'creative', labelEn: 'Creative & Media', labelUr: 'تخلیقی اور میڈیا' },
                { id: 'productivity', labelEn: 'Business & Career', labelUr: 'بزنس اور کیریئر' },
                { id: 'technical', labelEn: 'Coding', labelUr: 'کوڈنگ' },
                { id: 'education', labelEn: 'Study & Math', labelUr: 'تعلیم اور ریاضی' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeCategory === cat.id
                    ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isUr ? cat.labelUr : cat.labelEn}
              </button>
            ))}
          </div>

          {/* 16 Tools Directory Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredTools.map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onOpenWorkspace(tool.id)}
                className="text-start p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] hover:border-indigo-500/70 dark:hover:border-indigo-500/70 transition-all group flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-900/50">
                      <ToolIcon name={tool.iconName} className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {tool.creditCost} {tool.creditCost === 1 ? 'credit' : 'credits'}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {isUr ? tool.nameUr : tool.nameEn}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {isUr ? tool.shortDescUr : tool.shortDescEn}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <span>{tool.guestAllowed ? (isUr ? 'مہمان ٹرائل دستیاب' : 'Guest trial enabled') : isUr ? 'اکاؤنٹ درکار' : 'Free account'}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Features & Benefits */}
        <section className="border-y border-slate-200/70 dark:border-slate-800/70 bg-white dark:bg-[#090E23]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
            <div className="max-w-2xl space-y-2 mb-12">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.featuresTitle}
              </h2>
              <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base">{t.featuresDesc}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {[
                {
                  num: '01.',
                  title: isUr ? 'سرور پر محفوظ اے آئی انضمام' : 'Server-Side Gemini API Architecture',
                  desc: isUr
                    ? 'تمام اے آئی درخواستیں محفوظ سرور کے ذریعے عمل میں آتی ہیں، اور API کیز کبھی براؤزر میں ظاہر نہیں ہوتیں۔'
                    : 'All model calls execute through protected Node.js endpoints with input validation, rate limiting, and zero client-exposed API secrets.',
                },
                {
                  num: '02.',
                  title: isUr ? 'منصفانہ اور شفاف کریڈٹ سسٹم' : 'Atomic Credit Enforcement',
                  desc: isUr
                    ? 'ہر نئے صارف کو 100 مفت کریڈٹس اور یوٹیوب سبسکرائب پر +50 بونس کریڈٹس ملتے ہیں (1 کریڈٹ = 1 روپیہ)۔ کریڈٹ صرف کامیاب جواب کے بعد منہا ہوتا ہے۔'
                    : 'Every registered user receives 100 free starter credits plus +50 YouTube bonus credits (1 Credit = Rs. 1). Deductions happen atomically only after successful generation.',
                },
                {
                  num: '03.',
                  title: isUr ? 'مکمل اردو اور انگریزی سپورٹ' : 'Native Bilingual English & Urdu',
                  desc: isUr
                    ? 'صرف ایک کلک سے انٹرفیس اور اے آئی جوابات کو اردو یا انگریزی میں تبدیل کریں، بشمول درست RTL لے آؤٹ۔'
                    : 'Switch the interface and AI response language between English and Urdu instantly, with proper right-to-left typography and LTR code blocks.',
                },
                {
                  num: '04.',
                  title: isUr ? 'محفوظ ہسٹری اور ریئلٹائم ڈیش بورڈ' : 'Persistent History & Saved Library',
                  desc: isUr
                    ? 'اپنی تمام چیٹس، تیار کردہ مواد اور کریڈٹ استعمال کی مکمل تاریخ ایک جگہ محفوظ رکھیں۔'
                    : 'Save outputs from any tool to your library, revisit multi-turn chat sessions, and inspect every request in your tabular usage ledger.',
                },
              ].map((feat) => (
                <div key={feat.num} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1026]">
                  <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">{feat.num}</span>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-2">{feat.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Free Plan Information */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950 via-[#0B1026] to-violet-950 text-white p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center gap-2 text-xs text-indigo-300">
                <ShieldCheck className="w-4 h-4" />
                <span>{isUr ? 'مفت اسٹارٹر پلان' : 'Starter Free Plan'}</span>
                <span aria-hidden="true">·</span>
                <span>{isUr ? 'کوئی کارڈ درکار نہیں' : 'No Payment Info Required'}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight" style={{ textWrap: 'balance' }}>
                {t.freePlanTitle}
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">{t.freePlanDesc}</p>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onOpenPage(user ? 'dashboard' : 'auth')}
                  className="px-6 py-3 rounded-xl bg-white text-slate-950 font-semibold text-sm hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {user ? t.dashboard : t.signUp}
                </button>
                <a
                  href="https://youtube.com/@tlpmedia-786?feature=shared"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  {isUr ? 'یوٹیوب سبسکرائب (+50 کریڈٹ)' : 'YouTube (+50 Credits)'}
                </a>
                <button
                  type="button"
                  onClick={() => onOpenPage('pricing')}
                  className="px-6 py-3 rounded-xl border border-indigo-400/40 text-white font-medium text-sm hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {t.pricingPreview}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              {[
                { label: isUr ? 'رجسٹریشن بونس' : 'Sign-Up Bonus', value: '100 Credits' },
                { label: isUr ? 'یوٹیوب سبسکرائب' : 'YouTube Bonus', value: '+50 Credits' },
                { label: isUr ? 'کریڈٹ ریٹ' : 'Credit Rate', value: '1 Credit = Rs. 1' },
                { label: isUr ? 'ویڈیو نرخ (1m / 3m / 5m)' : 'Video (1m / 3m / 5m)', value: '1c / 30c / 50c' },
              ].map((item) => (
                <div key={item.label} className="p-4 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-xs text-indigo-200">{item.label}</div>
                  <div className="mt-1 font-display text-lg font-bold tabular-nums">{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-slate-200/70 dark:border-slate-800/70 bg-white dark:bg-[#090E23]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-center mb-10">
              {t.faqTitle}
            </h2>
            <div className="space-y-3">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1026] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start font-medium text-slate-900 dark:text-white cursor-pointer"
                    >
                      <span>{isUr ? faq.qUr : faq.qEn}</span>
                      <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-200/60 dark:border-slate-800/60 pt-3">
                        {isUr ? faq.aUr : faq.aEn}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <HassanLogo />
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600 dark:text-slate-400">
            <button type="button" onClick={() => onOpenPage('about')} className="hover:text-indigo-600 dark:hover:text-white cursor-pointer">
              {t.about}
            </button>
            <button type="button" onClick={() => onOpenPage('contact')} className="hover:text-indigo-600 dark:hover:text-white cursor-pointer">
              {t.contact}
            </button>
            <button type="button" onClick={() => onOpenPage('privacy')} className="hover:text-indigo-600 dark:hover:text-white cursor-pointer">
              {t.privacy}
            </button>
            <button type="button" onClick={() => onOpenPage('terms')} className="hover:text-indigo-600 dark:hover:text-white cursor-pointer">
              {t.terms}
            </button>
            <button type="button" onClick={() => onOpenPage('admin')} className="hover:text-indigo-600 dark:hover:text-white cursor-pointer">
              {t.adminPanel}
            </button>
            <a
              href="https://wa.me/923427863892"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-600 dark:hover:text-emerald-400 font-mono tabular-nums"
            >
              WhatsApp: 03427863892
            </a>
            <a
              href="https://youtube.com/@tlpmedia-786?feature=shared"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-rose-600 dark:hover:text-rose-400"
            >
              YouTube
            </a>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-500">
            © {new Date().getFullYear()} HASSAN AI. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};
