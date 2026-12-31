import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Bookmark, Check, Copy, Download, Loader2, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { COPY } from '../lib/i18n';
import { MarkdownRenderer } from './MarkdownRenderer';
import { TOOLS_CATALOG, type Language, type ToolId, type UserProfile } from '../types/hassan';

interface StandardToolWorkspaceProps {
  toolId: Exclude<ToolId, 'chat' | 'image' | 'video' | 'voice' | 'calculator' | 'connect' | 'website-builder' | 'app-builder' | 'public-showcase' | 'vpn-store' | 'saved-vault' | 'games-arcade' | 'live-studio' | 'auto-publisher' | 'whatsapp-bot' | 'study' | 'camera-studio' | 'social-services' | 'marketplace' | 'device-guard' | 'creator-hub' | 'watch-earn'>;
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
}

interface FieldSpec {
  key: string;
  labelEn: string;
  labelUr: string;
  type: 'text' | 'textarea' | 'select';
  placeholder?: string;
  options?: string[];
  defaultValue?: string;
}

const TOOL_FIELDS: Record<StandardToolWorkspaceProps['toolId'], { fields: FieldSpec[]; sample: Record<string, string> }> = {
  writer: {
    fields: [
      { key: 'contentType', labelEn: 'Content Type', labelUr: 'مواد کی قسم', type: 'select', options: ['Blog Post', 'Article', 'Short Story', 'Academic Essay', 'Newsletter'], defaultValue: 'Blog Post' },
      { key: 'tone', labelEn: 'Tone', labelUr: 'انداز', type: 'select', options: ['Professional', 'Conversational', 'Storytelling', 'Persuasive', 'Academic'], defaultValue: 'Professional' },
      { key: 'length', labelEn: 'Length', labelUr: 'طوالت', type: 'select', options: ['Short (300 words)', 'Medium (600 words)', 'Long (1000+ words)'], defaultValue: 'Medium (600 words)' },
      { key: 'audience', labelEn: 'Target Audience', labelUr: 'ہدف سامعین', type: 'text', placeholder: 'e.g., Small business founders, university students' },
      { key: 'topic', labelEn: 'Topic or Prompt', labelUr: 'موضوع', type: 'textarea', placeholder: 'Describe what you want to write about...' },
    ],
    sample: {
      contentType: 'Blog Post',
      tone: 'Professional',
      length: 'Medium (600 words)',
      audience: 'Remote software teams',
      topic: 'How small engineering teams use async documentation to ship faster without endless meetings.',
    },
  },
  coding: {
    fields: [
      { key: 'programmingLanguage', labelEn: 'Language / Stack', labelUr: 'پروگرامنگ زبان', type: 'select', options: ['JavaScript / TypeScript', 'React + Tailwind', 'Python', 'HTML & CSS', 'SQL (PostgreSQL)', 'Node.js / Express'], defaultValue: 'JavaScript / TypeScript' },
      { key: 'taskType', labelEn: 'Task', labelUr: 'کام کی قسم', type: 'select', options: ['Generate Code', 'Debug & Fix', 'Refactor & Optimize', 'Explain Step-by-Step'], defaultValue: 'Generate Code' },
      { key: 'prompt', labelEn: 'Code or Requirement', labelUr: 'کوڈ یا تفصیل', type: 'textarea', placeholder: 'Paste your code or describe the function/component you need...' },
    ],
    sample: {
      programmingLanguage: 'Python',
      taskType: 'Generate Code',
      prompt: 'Write a clean Python function that validates CSV rows for missing emails and exports clean vs rejected rows.',
    },
  },
  translator: {
    fields: [
      { key: 'sourceLanguage', labelEn: 'From Language', labelUr: 'اصل زبان', type: 'select', options: ['Auto-Detect', 'English', 'Urdu', 'Arabic', 'Spanish', 'French', 'German', 'Hindi'], defaultValue: 'English' },
      { key: 'targetLanguage', labelEn: 'To Language', labelUr: 'ہدف زبان', type: 'select', options: ['Urdu', 'English', 'Arabic', 'Spanish', 'French', 'German', 'Chinese', 'Hindi'], defaultValue: 'Urdu' },
      { key: 'tone', labelEn: 'Style', labelUr: 'اسلوب', type: 'select', options: ['Natural & Fluent', 'Formal / Business', 'Literary', 'Simple Everyday'], defaultValue: 'Natural & Fluent' },
      { key: 'text', labelEn: 'Text to Translate', labelUr: 'ترجمہ کے لیے متن', type: 'textarea', placeholder: 'Paste English, Urdu, or other text here...' },
    ],
    sample: {
      sourceLanguage: 'English',
      targetLanguage: 'Urdu',
      tone: 'Natural & Fluent',
      text: 'Technology works best when it simplifies daily life and creates opportunities for everyone.',
    },
  },
  business: {
    fields: [
      { key: 'mode', labelEn: 'Deliverable', labelUr: 'مواد کی قسم', type: 'select', options: ['Executive Business Plan', 'Startup Idea Validation', 'Go-To-Market Marketing Strategy', 'SWOT & Competitor Analysis', '10-Slide Pitch Deck Outline'], defaultValue: 'Executive Business Plan' },
      { key: 'industry', labelEn: 'Industry', labelUr: 'انڈسٹری', type: 'text', placeholder: 'e.g., E-commerce, EdTech, Local Food Delivery' },
      { key: 'budget', labelEn: 'Stage & Budget', labelUr: 'مرحلہ اور بجٹ', type: 'text', placeholder: 'e.g., Bootstrapped MVP, Seed stage' },
      { key: 'idea', labelEn: 'Business Idea & Goals', labelUr: 'کاروباری آئیڈیا', type: 'textarea', placeholder: 'Describe your product, target customers, and pricing model...' },
    ],
    sample: {
      mode: 'Go-To-Market Marketing Strategy',
      industry: 'EdTech',
      budget: 'Bootstrapped ($1,500 launch budget)',
      idea: 'An online tutoring platform connecting university math mentors with high school students across South Asia.',
    },
  },
  social: {
    fields: [
      { key: 'platform', labelEn: 'Platform', labelUr: 'پلیٹ فارم', type: 'select', options: ['Instagram', 'LinkedIn', 'X (Twitter)', 'Facebook', 'TikTok'], defaultValue: 'Instagram' },
      { key: 'outputType', labelEn: 'Output Type', labelUr: 'آؤٹ پٹ کی قسم', type: 'select', options: ['5 Captions + Hashtags', '7-Day Content Calendar', 'Viral Hook Ideas', 'Carousel Slide Copy'], defaultValue: '5 Captions + Hashtags' },
      { key: 'tone', labelEn: 'Brand Voice', labelUr: 'برانڈ انداز', type: 'select', options: ['Authentic & Modern', 'Bold & Direct', 'Educational', 'Luxury Minimalist'], defaultValue: 'Authentic & Modern' },
      { key: 'topic', labelEn: 'Product / Campaign Topic', labelUr: 'موضوع', type: 'textarea', placeholder: 'Describe your post topic, offer, or brand...' },
    ],
    sample: {
      platform: 'LinkedIn',
      outputType: '5 Captions + Hashtags',
      tone: 'Authentic & Modern',
      topic: 'Launching our free productivity toolkit for freelance web developers.',
    },
  },
  youtube: {
    fields: [
      { key: 'outputType', labelEn: 'Deliverable', labelUr: 'مواد کی قسم', type: 'select', options: ['Complete Video Package (Titles, SEO Description, Script, Thumbnail Ideas)', '10 High-CTR Titles & Thumbnail Concepts', 'Full Retention-Focused Script', 'YouTube Shorts 45s Script'], defaultValue: 'Complete Video Package (Titles, SEO Description, Script, Thumbnail Ideas)' },
      { key: 'audience', labelEn: 'Target Audience', labelUr: 'ناظرین', type: 'text', placeholder: 'e.g., Beginner programmers, tech enthusiasts' },
      { key: 'topic', labelEn: 'Video Topic', labelUr: 'ویڈیو کا موضوع', type: 'textarea', placeholder: 'What is your YouTube video about?' },
    ],
    sample: {
      outputType: 'Complete Video Package (Titles, SEO Description, Script, Thumbnail Ideas)',
      audience: 'Students and young developers',
      topic: '5 Practical Ways to Build Your First Full-Stack Portfolio Project in 2026',
    },
  },
  logo: {
    fields: [
      { key: 'brandName', labelEn: 'Brand Name', labelUr: 'برانڈ کا نام', type: 'text', placeholder: 'e.g., Noor Studio, Apex Robotics' },
      { key: 'industry', labelEn: 'Industry', labelUr: 'شعبہ', type: 'text', placeholder: 'e.g., Architecture, Coffee Roastery, Fintech' },
      { key: 'style', labelEn: 'Logo Style', labelUr: 'لوگو کا انداز', type: 'select', options: ['Minimalist Geometric', 'Futuristic Monogram', 'Luxury Serif Wordmark', 'Bold Emblem / Badge'], defaultValue: 'Minimalist Geometric' },
      { key: 'colors', labelEn: 'Color Direction', labelUr: 'رنگوں کا انتخاب', type: 'text', placeholder: 'e.g., Deep navy and slate silver' },
      { key: 'notes', labelEn: 'Brand Personality', labelUr: 'برانڈ کی پہچان', type: 'textarea', placeholder: 'Describe the values or symbols you want reflected...' },
    ],
    sample: {
      brandName: 'Qalam Digital',
      industry: 'Publishing & Software',
      style: 'Minimalist Geometric',
      colors: 'Midnight navy, indigo, crisp white',
      notes: 'Combine a classic calligraphy nib silhouette with a clean digital grid.',
    },
  },
  resume: {
    fields: [
      { key: 'fullName', labelEn: 'Full Name', labelUr: 'مکمل نام', type: 'text', placeholder: 'Your full name' },
      { key: 'targetRole', labelEn: 'Target Job Title', labelUr: 'مطلوبہ عہدہ', type: 'text', placeholder: 'e.g., Full-Stack Software Engineer' },
      { key: 'skills', labelEn: 'Core Skills', labelUr: 'اہم مہارتیں', type: 'text', placeholder: 'React, TypeScript, Node.js, SQL, Project Management' },
      { key: 'education', labelEn: 'Education', labelUr: 'تعلیم', type: 'text', placeholder: 'e.g., BS Computer Science, 2024' },
      { key: 'experience', labelEn: 'Experience & Achievements', labelUr: 'تجربہ اور کامیابیاں', type: 'textarea', placeholder: 'List your previous roles, internships, or projects with metrics...' },
    ],
    sample: {
      fullName: 'Hassan Ali',
      targetRole: 'Frontend Software Developer',
      skills: 'React, TypeScript, Tailwind CSS, REST APIs, Git',
      education: 'BS Software Engineering',
      experience: 'Built 4 responsive client web apps, improved Lighthouse performance from 68 to 96, collaborated in agile sprints.',
    },
  },
  email: {
    fields: [
      { key: 'purpose', labelEn: 'Email Purpose', labelUr: 'ای میل کا مقصد', type: 'select', options: ['Client Proposal / Pitch', 'Job Application', 'Polite Follow-Up', 'Meeting Request', 'Apology / Resolution', 'Announcement'], defaultValue: 'Client Proposal / Pitch' },
      { key: 'tone', labelEn: 'Tone', labelUr: 'لہجہ', type: 'select', options: ['Polite & Professional', 'Warm & Friendly', 'Direct & Executive', 'Persuasive'], defaultValue: 'Polite & Professional' },
      { key: 'recipient', labelEn: 'Recipient', labelUr: 'وصول کنندہ', type: 'text', placeholder: 'e.g., Hiring Manager, Sarah at Acme Corp' },
      { key: 'keyPoints', labelEn: 'Key Points to Include', labelUr: 'اہم نکات', type: 'textarea', placeholder: 'Write the main facts, dates, or requests you want in the email...' },
    ],
    sample: {
      purpose: 'Client Proposal / Pitch',
      tone: 'Polite & Professional',
      recipient: 'Marketing Director at Horizon Retail',
      keyPoints: 'Offer a 2-week website speed and conversion audit, highlight past 32% checkout lift, propose a 15-minute call Thursday.',
    },
  },
  summarizer: {
    fields: [
      { key: 'format', labelEn: 'Summary Format', labelUr: 'خلاصے کی شکل', type: 'select', options: ['Executive Summary + Bullet Points', 'Key Takeaways Only', 'Action Items & Decisions', 'One-Paragraph Abstract'], defaultValue: 'Executive Summary + Bullet Points' },
      { key: 'length', labelEn: 'Detail Level', labelUr: 'تفصیل کی سطح', type: 'select', options: ['Ultra-Concise', 'Balanced', 'Comprehensive'], defaultValue: 'Balanced' },
      { key: 'text', labelEn: 'Source Text / Document', labelUr: 'اصل متن پیسٹ کریں', type: 'textarea', placeholder: 'Paste the article, meeting notes, or document you want summarized...' },
    ],
    sample: {
      format: 'Executive Summary + Bullet Points',
      length: 'Balanced',
      text: 'Artificial intelligence adoption across small businesses accelerated significantly over the past two years. Teams report saving an average of 5 hours per week on drafting emails, summarizing meetings, and translating customer support requests. However, governance remains essential: businesses need clear privacy policies, human review for client communications, and predictable usage limits to control costs.',
    },
  },
  math: {
    fields: [
      { key: 'level', labelEn: 'Math Level', labelUr: 'ریاضی کی سطح', type: 'select', options: ['Arithmetic / Middle School', 'Algebra & Geometry', 'Calculus & Linear Algebra', 'Probability & Statistics'], defaultValue: 'Algebra & Geometry' },
      { key: 'problem', labelEn: 'Math Problem', labelUr: 'ریاضی کا سوال', type: 'textarea', placeholder: 'Enter an equation, word problem, or proof to solve step-by-step...' },
    ],
    sample: {
      level: 'Algebra & Geometry',
      problem: 'Solve the quadratic equation 2x^2 - 7x + 3 = 0 step by step and verify both roots.',
    },
  },
};

export const StandardToolWorkspace: React.FC<StandardToolWorkspaceProps> = ({
  toolId,
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';
  const toolMeta = TOOLS_CATALOG.find((item) => item.id === toolId)!;
  const spec = TOOL_FIELDS[toolId];

  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const defaults: Record<string, string> = {};
    for (const f of spec.fields) {
      defaults[f.key] = f.defaultValue || '';
    }
    setInputs(defaults);
    setOutput('');
    setError(null);
    setSaved(false);
  }, [toolId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);
    setSaved(false);

    try {
      const res = await apiRequest<{ output: string; creditsRemaining?: number }>('/api/ai/tool', {
        method: 'POST',
        body: JSON.stringify({ toolId, inputs, language }),
      });
      setOutput(res.output);
      if (typeof res.creditsRemaining === 'number') {
        onCreditsUpdated(res.creditsRemaining);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!output) return;
    const firstVal = Object.values(inputs).find((v) => v.trim().length > 0) || toolMeta.nameEn;
    await apiRequest('/api/saved', {
      method: 'POST',
      body: JSON.stringify({
        toolId: toolMeta.id,
        toolName: toolMeta.nameEn,
        title: firstVal.slice(0, 70),
        prompt: firstVal.slice(0, 500),
        content: output,
      }),
    });
    setSaved(true);
  };

  const handleDownload = () => {
    if (!output) return;
    const blob = new Blob([output], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hassan-ai-${toolId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const swapLanguages = () => {
    if (toolId !== 'translator') return;
    const src = inputs.sourceLanguage || 'English';
    const tgt = inputs.targetLanguage || 'Urdu';
    if (src === 'Auto-Detect') {
      setInputs((prev) => ({ ...prev, sourceLanguage: tgt, targetLanguage: 'English' }));
    } else {
      setInputs((prev) => ({ ...prev, sourceLanguage: tgt, targetLanguage: src }));
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Input Form */}
      <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {isUr ? toolMeta.nameUr : toolMeta.nameEn}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isUr ? toolMeta.shortDescUr : toolMeta.shortDescEn}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            {toolMeta.creditCost} {toolMeta.creditCost === 1 ? 'credit' : 'credits'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {spec.fields.map((field) => (
            <div key={field.key}>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isUr ? field.labelUr : field.labelEn}
              </label>
              {field.type === 'select' ? (
                <select
                  value={inputs[field.key] ?? field.defaultValue ?? ''}
                  onChange={(e) => setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                >
                  {(field.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea
                  rows={5}
                  value={inputs[field.key] || ''}
                  onChange={(e) => setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  placeholder={field.placeholder}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              ) : (
                <input
                  type="text"
                  value={inputs[field.key] || ''}
                  onChange={(e) => setInputs((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  placeholder={field.placeholder}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              )}
            </div>
          ))}

          {toolId === 'translator' && (
            <button
              type="button"
              onClick={swapLanguages}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isUr ? 'زبانیں تبدیل کریں' : 'Swap Source & Target Languages'}</span>
            </button>
          )}

          {error && (
            <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm flex items-center justify-between gap-2">
              <span>{error}</span>
              {!user && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium shrink-0 cursor-pointer"
                >
                  {t.signUp}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{loading ? t.generatingBtn : t.generateBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setInputs((prev) => ({ ...prev, ...spec.sample }))}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isUr ? 'مثال بھریں' : 'Load Example'}
            </button>
          </div>
        </form>
      </div>

      {/* Results Area */}
      <div className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 min-h-[420px] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="font-display font-semibold text-slate-900 dark:text-white">
            {isUr ? 'نتیجہ' : 'Generated Result'}
          </h3>
          {output && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? t.copiedBtn : t.copyBtn}</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{saved ? t.savedBtn : t.saveBtn}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.MD</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 pt-5">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
              <p className="text-sm">{isUr ? 'اے آئی مواد تیار کر رہا ہے...' : 'Generating your result...'}</p>
            </div>
          ) : output ? (
            <MarkdownRenderer content={output} isRtl={isUr || (toolId === 'translator' && inputs.targetLanguage === 'Urdu')} />
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center max-w-md mx-auto text-slate-500 dark:text-slate-400 space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {isUr ? 'تیار شدہ مواد یہاں ظاہر ہوگا' : 'Your generated output will appear here'}
              </p>
              <p className="text-xs">
                {isUr
                  ? 'بائیں طرف تفصیلات درج کریں یا مثال لوڈ کریں اور تیار کریں بٹن دبائیں۔'
                  : 'Fill in the workspace fields or click "Load Example", then press Generate.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
