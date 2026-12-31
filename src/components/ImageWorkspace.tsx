import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { COPY } from '../lib/i18n';
import type { Language, UserProfile } from '../types/hassan';

interface ImageWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
}

interface ImagePromptSuggestion {
  title: string;
  prompt: string;
  negativePrompt: string;
  lighting: string;
}

function getCanvasSize(ratio: string): { w: number; h: number } {
  switch (ratio) {
    case '16:9':
      return { w: 1280, h: 720 };
    case '9:16':
      return { w: 720, h: 1280 };
    case '4:3':
      return { w: 1200, h: 900 };
    case '3:4':
      return { w: 900, h: 1200 };
    default:
      return { w: 1024, h: 1024 };
  }
}

export const ImageWorkspace: React.FC<ImageWorkspaceProps> = ({
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';

  const [mode, setMode] = useState<'generate' | 'editor'>('generate');

  // Generator state
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('Photorealistic Studio');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [svgDataUrl, setSvgDataUrl] = useState<string | null>(null);
  const [limitationReason, setLimitationReason] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<ImagePromptSuggestion[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  // Canvas Photo Editor state
  const [editorSourceUrl, setEditorSourceUrl] = useState<string | null>(null);
  const [editorRatio, setEditorRatio] = useState('16:9');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(105);
  const [blurPx, setBlurPx] = useState(0);
  const [grayscale, setGrayscale] = useState(false);
  const [headlineText, setHeadlineText] = useState('');
  const [subText, setSubText] = useState('');
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [textPos, setTextPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [fontSize, setFontSize] = useState(54);
  const [scrimOpacity, setScrimOpacity] = useState(45);
  const [aiEditInstruction, setAiEditInstruction] = useState('');
  const [aiEditLoading, setAiEditLoading] = useState(false);
  const [aiEditNotice, setAiEditNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setError(null);
    setImageDataUrl(null);
    setSvgDataUrl(null);
    setLimitationReason(null);
    setSuggestions([]);
    setSaved(false);

    try {
      const res = await apiRequest<{
        imageGenerated: boolean;
        imageDataUrl: string | null;
        svgDataUrl: string | null;
        limitationReason: string | null;
        promptSuggestions: ImagePromptSuggestion[];
        creditsRemaining: number;
      }>('/api/ai/image', {
        method: 'POST',
        body: JSON.stringify({ prompt, style, aspectRatio, language }),
      });

      setImageDataUrl(res.imageDataUrl);
      setSvgDataUrl(res.svgDataUrl);
      setLimitationReason(res.limitationReason);
      setSuggestions(res.promptSuggestions || []);
      onCreditsUpdated(res.creditsRemaining);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image request failed.');
    } finally {
      setLoading(false);
    }
  };

  const downloadRasterPngFromUrl = (sourceUrl: string, ratio: string, filename: string) => {
    const { w, h } = getCanvasSize(ratio);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = filename;
      link.click();
    };
    img.src = sourceUrl;
  };

  const drawEditorCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = getCanvasSize(editorRatio);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);

    const img = loadedImageRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) blur(${blurPx}px) grayscale(${grayscale ? 100 : 0}%)`;
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (w - drawW) / 2;
      const dy = (h - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    } else {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0B1026');
      grad.addColorStop(0.5, '#1E1B4B');
      grad.addColorStop(1, '#312E81');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    if (scrimOpacity > 0 && (headlineText.trim() || subText.trim())) {
      const alpha = Math.min(0.85, Math.max(0, scrimOpacity / 100));
      const scrimGrad =
        textPos === 'top'
          ? ctx.createLinearGradient(0, 0, 0, h * 0.55)
          : ctx.createLinearGradient(0, h * 0.4, 0, h);
      if (textPos === 'top') {
        scrimGrad.addColorStop(0, `rgba(0,0,0,${alpha})`);
        scrimGrad.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        scrimGrad.addColorStop(0, 'rgba(0,0,0,0)');
        scrimGrad.addColorStop(1, `rgba(0,0,0,${alpha})`);
      }
      ctx.fillStyle = scrimGrad;
      ctx.fillRect(0, 0, w, h);
    }

    if (headlineText.trim() || subText.trim()) {
      const isUrduText = /[\u0600-\u06FF]/.test(headlineText + subText);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.direction = isUrduText ? 'rtl' : 'ltr';
      ctx.fillStyle = textColor;
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 12;
      ctx.font = `700 ${fontSize}px ${isUrduText ? "'Noto Nastaliq Urdu', sans-serif" : "'Plus Jakarta Sans', sans-serif"}`;

      const yBase =
        textPos === 'top' ? h * 0.16 : textPos === 'center' ? h * 0.5 : h * 0.82;

      if (headlineText.trim()) {
        ctx.fillText(headlineText.trim(), w / 2, yBase, w - 80);
      }
      if (subText.trim()) {
        ctx.font = `500 ${Math.max(20, Math.round(fontSize * 0.5))}px ${isUrduText ? "'Noto Nastaliq Urdu', sans-serif" : "'DM Sans', sans-serif"}`;
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(subText.trim(), w / 2, yBase + Math.round(fontSize * 0.9), w - 96);
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    if (!editorSourceUrl) {
      loadedImageRef.current = null;
      drawEditorCanvas();
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImageRef.current = img;
      drawEditorCanvas();
    };
    img.src = editorSourceUrl;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorSourceUrl]);

  useEffect(() => {
    if (mode === 'editor') {
      drawEditorCanvas();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, editorRatio, brightness, contrast, saturation, blurPx, grayscale, headlineText, subText, textColor, textPos, fontSize, scrimOpacity]);

  const handleUploadToEditor = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setEditorSourceUrl(String(reader.result || ''));
      setAiEditNotice(null);
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadEditedPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `hassan-ai-edited-${Date.now()}.png`;
    link.click();
  };

  const handleAiCloudEdit = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!canvasRef.current || !aiEditInstruction.trim() || aiEditLoading) return;

    setAiEditLoading(true);
    setAiEditNotice(null);
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const base64Image = dataUrl.split(',')[1] || '';
      const res = await apiRequest<{
        edited: boolean;
        editedImageDataUrl: string | null;
        reason?: string;
        creditsRemaining: number;
      }>('/api/ai/image/edit', {
        method: 'POST',
        body: JSON.stringify({
          base64Image,
          mimeType: 'image/png',
          instruction: aiEditInstruction,
          language,
        }),
      });
      if (res.edited && res.editedImageDataUrl) {
        setEditorSourceUrl(res.editedImageDataUrl);
      } else if (res.reason) {
        setAiEditNotice(res.reason);
      }
      onCreditsUpdated(res.creditsRemaining);
    } catch (err) {
      setAiEditNotice(err instanceof Error ? err.message : 'AI Image Edit failed.');
    } finally {
      setAiEditLoading(false);
    }
  };

  const handleCopyPrompt = async (idx: number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  const handleSavePrompts = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const content = suggestions
      .map(
        (s, i) =>
          `### ${i + 1}. ${s.title}\n**Prompt:** ${s.prompt}\n**Negative:** ${s.negativePrompt}\n**Lighting:** ${s.lighting}`
      )
      .join('\n\n');
    await apiRequest('/api/saved', {
      method: 'POST',
      body: JSON.stringify({
        toolId: 'image',
        toolName: 'AI Image & Editor',
        title: prompt.slice(0, 60),
        prompt,
        content: content || `Image prompt: ${prompt} (${style}, ${aspectRatio})`,
      }),
    });
    setSaved(true);
  };

  const activeGeneratedPreview = imageDataUrl || svgDataUrl;

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setMode('generate')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'generate'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>{isUr ? 'تصویر بنائیں (AI Generator)' : 'AI Image Generator'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('editor')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'editor'
                ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>{isUr ? 'فوٹو اور تھمب نیل ایڈیٹر' : 'Photo & Thumbnail Editor'}</span>
          </button>
        </div>

        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {mode === 'generate' ? '5c (Pixel) · 1c (AI Vector + Prompts)' : isUr ? 'بلٹ ان ایڈیٹر مفت ہے' : 'Built-in Editor Ready'}
        </span>
      </div>

      {mode === 'generate' ? (
        <>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6">
            <div className="mb-5">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {isUr ? 'اے آئی امیج اسٹوڈیو' : 'AI Image Studio'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {isUr
                  ? 'تصویر کی تفصیل لکھیں — AI ویکٹر آرٹ ورک (PNG/SVG) اور پروفیشنل امیج پرامپٹس فوری تیار ہوں گے، اور Paid Key پر براہِ راست HD تصویر بھی بنے گی۔'
                  : 'Generate HD pixel images (with a Paid Gemini key) or instant downloadable AI Vector Artwork (PNG/SVG) plus 3 studio prompts.'}
              </p>
            </div>

            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {isUr ? 'تصویر کی تفصیل (Prompt)' : 'Image Description'}
                </label>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    isUr
                      ? 'مثلاً: ایک جدید آرکیٹیکچرل مسجد یا اسٹوڈیو جس میں شام کی سنہری روشنی ہو...'
                      : 'Describe the subject, environment, mood, and composition...'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    {isUr ? 'انداز (Style)' : 'Visual Style'}
                  </label>
                  <select
                    value={style}
                    onChange={(e) => setStyle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="Photorealistic Studio">Photorealistic Studio</option>
                    <option value="Cinematic Architectural">Cinematic Architectural</option>
                    <option value="Minimalist 3D Isometric">Minimalist 3D Isometric</option>
                    <option value="Editorial Illustration">Editorial Illustration</option>
                    <option value="YouTube Thumbnail Graphic">YouTube Thumbnail Graphic</option>
                    <option value="Product Commercial Photography">Product Commercial Photography</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    {isUr ? 'تناسب (Aspect Ratio)' : 'Aspect Ratio'}
                  </label>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="1:1">1:1 (Square)</option>
                    <option value="16:9">16:9 (YouTube / Widescreen)</option>
                    <option value="9:16">9:16 (Reels / TikTok Vertical)</option>
                    <option value="4:3">4:3 (Standard)</option>
                    <option value="3:4">3:4 (Portrait)</option>
                  </select>
                </div>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !prompt.trim()}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                <span>
                  {loading
                    ? t.generatingBtn
                    : user
                      ? isUr
                        ? 'تصویر اور ڈیزائن بنائیں'
                        : 'Generate Image & Artwork'
                      : isUr
                        ? 'سائن ان کریں اور بنائیں'
                        : 'Sign In to Generate'}
                </span>
              </button>
            </form>
          </div>

          {activeGeneratedPreview && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display font-bold text-slate-900 dark:text-white">
                  {imageDataUrl
                    ? isUr
                      ? 'تیار شدہ AI تصویر'
                      : 'Generated HD Image'
                    : isUr
                      ? 'تیار شدہ AI ویکٹر آرٹ ورک'
                      : 'Generated AI Vector Artwork'}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadRasterPngFromUrl(activeGeneratedPreview, aspectRatio, `hassan-ai-${Date.now()}.png`)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isUr ? 'PNG ڈاؤن لوڈ کریں' : 'Download PNG'}</span>
                  </button>
                  {svgDataUrl && (
                    <a
                      href={svgDataUrl}
                      download={`hassan-ai-${Date.now()}.svg`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>SVG</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditorSourceUrl(activeGeneratedPreview);
                      setEditorRatio(aspectRatio);
                      setMode('editor');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-500/40 text-indigo-600 dark:text-indigo-300 text-xs font-medium hover:bg-indigo-500/10 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>{isUr ? 'فوٹو ایڈیٹر میں کھولیں' : 'Edit in Photo Studio'}</span>
                  </button>
                </div>
              </div>
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 flex justify-center">
                <img
                  src={activeGeneratedPreview}
                  alt={prompt}
                  className="max-h-[520px] w-auto object-contain"
                />
              </div>
            </div>
          )}

          {limitationReason && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{isUr ? 'امیج ماڈل اسٹیٹس' : 'Image Model Tier Notice'}</span>
              </div>
              <p className="text-xs sm:text-sm text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                {limitationReason}
              </p>
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display font-bold text-slate-900 dark:text-white">
                  {isUr ? 'تیار کردہ اسٹوڈیو امیج پرامپٹس' : 'AI-Engineered Production Image Prompts'}
                </h3>
                <button
                  type="button"
                  onClick={handleSavePrompts}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{saved ? t.savedBtn : t.saveBtn}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4">
                {suggestions.map((s, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white">{s.title}</h4>
                      <button
                        type="button"
                        onClick={() => handleCopyPrompt(idx, s.prompt)}
                        className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        {copiedIdx === idx ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedIdx === idx ? t.copiedBtn : t.copyBtn}</span>
                      </button>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{s.prompt}</p>
                    <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 pt-1">
                      <div>
                        <strong>Lighting &amp; Lens:</strong> {s.lighting}
                      </div>
                      <div>
                        <strong>Negative Prompt:</strong> {s.negativePrompt}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        /* Photo & Thumbnail Canvas Editor */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {isUr ? 'فوٹو اور تھمب نیل ایڈیٹر' : 'Photo & Thumbnail Editor'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {isUr
                  ? 'اپنی تصویر اپلوڈ کریں، رنگ اور روشنی ایڈٹ کریں، اردو/انگریزی ٹیکسٹ لگائیں اور PNG ڈاؤن لوڈ کریں۔'
                  : 'Upload any photo or generated artwork, adjust color filters, add Urdu/English overlays, and export PNG.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-indigo-500" />
                <span>{isUr ? 'تصویر اپلوڈ کریں' : 'Upload Image'}</span>
                <input type="file" accept="image/*" onChange={handleUploadToEditor} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => {
                  setBrightness(100);
                  setContrast(100);
                  setSaturation(105);
                  setBlurPx(0);
                  setGrayscale(false);
                  setHeadlineText('');
                  setSubText('');
                }}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isUr ? 'ری سیٹ' : 'Reset'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadEditedPng}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isUr ? 'PNG ڈاؤن لوڈ کریں' : 'Download PNG'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-3 flex items-center justify-center">
              <canvas ref={canvasRef} className="max-w-full max-h-[460px] rounded-lg object-contain" />
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'تناسب (Aspect Ratio)' : 'Canvas Aspect Ratio'}
                </label>
                <select
                  value={editorRatio}
                  onChange={(e) => setEditorRatio(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="16:9">16:9 (YouTube Thumbnail)</option>
                  <option value="9:16">9:16 (TikTok / Reels Cover)</option>
                  <option value="1:1">1:1 (Instagram Square)</option>
                  <option value="4:3">4:3 (Standard)</option>
                  <option value="3:4">3:4 (Poster)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isUr ? 'روشنی' : 'Brightness'}</span>
                    <span className="font-mono tabular-nums">{brightness}%</span>
                  </span>
                  <input type="range" min={50} max={160} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isUr ? 'کنٹراسٹ' : 'Contrast'}</span>
                    <span className="font-mono tabular-nums">{contrast}%</span>
                  </span>
                  <input type="range" min={50} max={160} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isUr ? 'رنگ (Saturation)' : 'Saturation'}</span>
                    <span className="font-mono tabular-nums">{saturation}%</span>
                  </span>
                  <input type="range" min={0} max={200} value={saturation} onChange={(e) => setSaturation(Number(e.target.value))} className="w-full" />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isUr ? 'دھندلا پن (Blur)' : 'Blur'}</span>
                    <span className="font-mono tabular-nums">{blurPx}px</span>
                  </span>
                  <input type="range" min={0} max={12} value={blurPx} onChange={(e) => setBlurPx(Number(e.target.value))} className="w-full" />
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input type="checkbox" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} />
                <span>{isUr ? 'بلیک اینڈ وائٹ (B&W)' : 'Black & White Filter'}</span>
              </label>

              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input
                  type="text"
                  value={headlineText}
                  onChange={(e) => setHeadlineText(e.target.value)}
                  placeholder={isUr ? 'تصویر پر ہیڈلائن لکھیں (اردو یا انگریزی)...' : 'Headline overlay (English or Urdu)...'}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={subText}
                  onChange={(e) => setSubText(e.target.value)}
                  placeholder={isUr ? 'ذیلی تحریر (اختیاری)...' : 'Subtitle text (optional)...'}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={textPos}
                    onChange={(e) => setTextPos(e.target.value as 'top' | 'center' | 'bottom')}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs"
                  >
                    <option value="bottom">{isUr ? 'نیچے' : 'Bottom'}</option>
                    <option value="center">{isUr ? 'درمیان' : 'Center'}</option>
                    <option value="top">{isUr ? 'اوپر' : 'Top'}</option>
                  </select>
                  <input
                    type="number"
                    min={24}
                    max={110}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value) || 48)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1.5 text-xs font-mono tabular-nums"
                    title="Font Size"
                  />
                  <input
                    type="color"
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value)}
                    className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer"
                    title="Text Color"
                  />
                </div>
                <label className="block text-xs space-y-1">
                  <span className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{isUr ? 'ٹیکسٹ بیک گراؤنڈ شیڈ' : 'Caption Backdrop Scrim'}</span>
                    <span className="font-mono tabular-nums">{scrimOpacity}%</span>
                  </span>
                  <input type="range" min={0} max={85} value={scrimOpacity} onChange={(e) => setScrimOpacity(Number(e.target.value))} className="w-full" />
                </label>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiEditInstruction}
                    onChange={(e) => setAiEditInstruction(e.target.value)}
                    placeholder={isUr ? 'AI امیج ایڈٹ کمانڈ (مثلاً: پس منظر سنہرا کر دیں)...' : 'AI cloud edit prompt (Paid Key)...'}
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={aiEditLoading || !aiEditInstruction.trim()}
                    onClick={handleAiCloudEdit}
                    className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {aiEditLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{isUr ? 'AI ایڈٹ (5c)' : 'AI Edit (5c)'}</span>
                  </button>
                </div>
                {aiEditNotice && <p className="text-xs text-amber-700 dark:text-amber-300">{aiEditNotice}</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
