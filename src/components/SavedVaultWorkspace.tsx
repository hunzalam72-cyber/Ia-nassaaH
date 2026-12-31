import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderHeart,
  Image as ImageIcon,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Language, SavedItem, UserProfile } from '../types/hassan';

interface SavedVaultWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

type VaultKind = 'vault-note' | 'vault-link' | 'vault-code' | 'vault-image' | 'vault-file';
type FilterKind = 'all' | 'notes' | 'links' | 'code' | 'images' | 'files' | 'ai';

const MAX_FILE_BYTES = 1.5 * 1024 * 1024; // 1.5 MB raw (~2.0 MB base64 data URL)

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeImageDataUrl(raw: string): boolean {
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(raw.trim());
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getKindMeta(toolId: string, isUr: boolean) {
  switch (toolId) {
    case 'vault-note':
      return {
        label: isUr ? 'نوٹ' : 'Note',
        icon: FileText,
        tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
      };
    case 'vault-link':
      return {
        label: isUr ? 'لنک' : 'Link',
        icon: Link2,
        tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      };
    case 'vault-code':
      return {
        label: isUr ? 'کوڈ / پرامپٹ' : 'Code',
        icon: Code2,
        tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
      };
    case 'vault-image':
      return {
        label: isUr ? 'تصویر' : 'Image',
        icon: ImageIcon,
        tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      };
    case 'vault-file':
      return {
        label: isUr ? 'فائل' : 'File',
        icon: Paperclip,
        tone: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      };
    default:
      return {
        label: isUr ? 'AI محفوظ شدہ' : 'AI Output',
        icon: Sparkles,
        tone: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
      };
  }
}

export const SavedVaultWorkspace: React.FC<SavedVaultWorkspaceProps> = ({
  language,
  user,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';
  const [items, setItems] = useState<SavedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeKind, setActiveKind] = useState<VaultKind>('vault-note');
  const [filter, setFilter] = useState<FilterKind>('all');
  const [search, setSearch] = useState('');

  const [title, setTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkNotes, setLinkNotes] = useState('');
  const [uploadedName, setUploadedName] = useState('');
  const [uploadedDataUrl, setUploadedDataUrl] = useState('');
  const [uploadedSize, setUploadedSize] = useState(0);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadItems = async () => {
    if (!user) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ items: SavedItem[] }>('/api/saved');
      setItems(res.items || []);
    } catch {
      // ignore initial error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const resetComposer = () => {
    setTitle('');
    setTextContent('');
    setLinkUrl('');
    setLinkNotes('');
    setUploadedName('');
    setUploadedDataUrl('');
    setUploadedSize(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError(
        isUr
          ? 'فائل کا سائز زیادہ سے زیادہ 1.5 MB ہونا چاہیے۔'
          : 'Maximum allowed file size is 1.5 MB.'
      );
      e.target.value = '';
      return;
    }
    if (activeKind === 'vault-image') {
      if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
        setError(
          isUr
            ? 'صرف PNG, JPG, WEBP یا GIF تصویر منتخب کریں۔'
            : 'Please select a PNG, JPG, WEBP, or GIF image.'
        );
        e.target.value = '';
        return;
      }
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setError(isUr ? 'فائل پڑھی نہیں جا سکی۔' : 'Could not read the selected file.');
        return;
      }
      setUploadedName(file.name);
      setUploadedDataUrl(dataUrl);
      setUploadedSize(file.size);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^/.]+$/, '').slice(0, 100));
      }
    };
    reader.onerror = () => {
      setError(isUr ? 'فائل لوڈ کرنے میں مسئلہ آیا۔' : 'Failed to load file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!user) {
      onRequireAuth();
      return;
    }

    let toolName = 'Saved Note';
    let promptField = '';
    let contentField = '';

    if (activeKind === 'vault-note') {
      toolName = isUr ? 'محفوظ نوٹ' : 'Saved Note';
      contentField = textContent.trim();
      if (!contentField) {
        setError(isUr ? 'براہ کرم کوئی تحریر یا نوٹ لکھیں۔' : 'Please enter some note text to save.');
        return;
      }
    } else if (activeKind === 'vault-code') {
      toolName = isUr ? 'کوڈ / پرامپٹ' : 'Code / Prompt';
      contentField = textContent.trim();
      if (!contentField) {
        setError(isUr ? 'براہ کرم کوڈ یا پرامپٹ درج کریں۔' : 'Please enter code or a prompt to save.');
        return;
      }
    } else if (activeKind === 'vault-link') {
      toolName = isUr ? 'محفوظ لنک' : 'Saved Link';
      const normalizedUrl = linkUrl.trim();
      if (!isSafeHttpUrl(normalizedUrl)) {
        setError(
          isUr
            ? 'براہ کرم درست لنک درج کریں جو https:// یا http:// سے شروع ہو۔'
            : 'Please enter a valid URL starting with https:// or http://.'
        );
        return;
      }
      contentField = normalizedUrl;
      promptField = linkNotes.trim();
    } else if (activeKind === 'vault-image') {
      toolName = isUr ? 'محفوظ تصویر' : 'Saved Image';
      if (!uploadedDataUrl || !isSafeImageDataUrl(uploadedDataUrl)) {
        setError(isUr ? 'براہ کرم پہلے تصویر منتخب کریں۔' : 'Please select an image first.');
        return;
      }
      promptField = `${uploadedName} (${formatBytes(uploadedSize)})`;
      contentField = uploadedDataUrl;
    } else if (activeKind === 'vault-file') {
      toolName = isUr ? 'محفوظ فائل' : 'Saved File';
      if (!uploadedDataUrl) {
        setError(isUr ? 'براہ کرم پہلے فائل منتخب کریں۔' : 'Please select a file first.');
        return;
      }
      promptField = `${uploadedName} (${formatBytes(uploadedSize)})`;
      contentField = uploadedDataUrl;
    }

    const finalTitle =
      title.trim() ||
      (activeKind === 'vault-link'
        ? linkUrl.trim().slice(0, 80)
        : activeKind === 'vault-image' || activeKind === 'vault-file'
          ? uploadedName.slice(0, 100)
          : isUr
            ? 'میرا محفوظ مواد'
            : 'Saved Item');

    setSaving(true);
    try {
      const res = await apiRequest<{ item: SavedItem }>('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          toolId: activeKind,
          toolName,
          title: finalTitle.slice(0, 120),
          prompt: promptField.slice(0, 4000),
          content: contentField,
        }),
      });
      setItems((prev) => [res.item, ...prev]);
      resetComposer();
      setSuccessMsg(
        isUr ? 'آپ کی چیز محفوظ طریقے سے آپ کے والٹ میں سیو ہو گئی!' : 'Saved securely to your personal vault!'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isUr ? 'سیو نہیں ہو سکا۔' : 'Could not save item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await apiRequest(`/api/saved/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : isUr ? 'ڈیلیٹ نہیں ہو سکا۔' : 'Could not delete item.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // ignore clipboard failures
    }
  };

  const handleDownload = (item: SavedItem) => {
    const a = document.createElement('a');
    if (item.toolId === 'vault-image' || item.toolId === 'vault-file') {
      if (!item.content.startsWith('data:')) return;
      a.href = item.content;
      const filenameMatch = item.prompt.split(' (')[0]?.trim();
      a.download = filenameMatch || `${item.title.replace(/[^\w.-]+/g, '_') || 'file'}`;
    } else {
      const ext = item.toolId === 'vault-code' ? 'txt' : 'txt';
      const blob = new Blob([item.content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      a.href = url;
      a.download = `${item.title.replace(/[^\w.-]+/g, '_') || 'saved-note'}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'notes' && item.toolId !== 'vault-note') return false;
      if (filter === 'links' && item.toolId !== 'vault-link') return false;
      if (filter === 'code' && item.toolId !== 'vault-code') return false;
      if (filter === 'images' && item.toolId !== 'vault-image') return false;
      if (filter === 'files' && item.toolId !== 'vault-file') return false;
      if (filter === 'ai' && item.toolId.startsWith('vault-')) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.toolName} ${item.prompt} ${
        item.toolId === 'vault-image' || item.toolId === 'vault-file' ? '' : item.content
      }`.toLowerCase();
      return haystack.includes(q);
    });
  }, [items, filter, search]);

  const kindTabs: Array<{ id: VaultKind; labelEn: string; labelUr: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'vault-note', labelEn: 'Note / Text', labelUr: 'نوٹ / تحریر', icon: FileText },
    { id: 'vault-link', labelEn: 'Link / URL', labelUr: 'لنک / ویب', icon: Link2 },
    { id: 'vault-code', labelEn: 'Code / Prompt', labelUr: 'کوڈ / پرامپٹ', icon: Code2 },
    { id: 'vault-image', labelEn: 'Image', labelUr: 'تصویر', icon: ImageIcon },
    { id: 'vault-file', labelEn: 'File', labelUr: 'فائل', icon: Paperclip },
  ];

  const filterTabs: Array<{ id: FilterKind; labelEn: string; labelUr: string }> = [
    { id: 'all', labelEn: 'All', labelUr: 'سب' },
    { id: 'notes', labelEn: 'Notes', labelUr: 'نوٹس' },
    { id: 'links', labelEn: 'Links', labelUr: 'لنکس' },
    { id: 'code', labelEn: 'Code', labelUr: 'کوڈ' },
    { id: 'images', labelEn: 'Images', labelUr: 'تصاویر' },
    { id: 'files', labelEn: 'Files', labelUr: 'فائلیں' },
    { id: 'ai', labelEn: 'AI Outputs', labelUr: 'AI مواد' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <FolderHeart className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {isUr ? 'میرا محفوظ والٹ (کچھ بھی سیو کریں)' : 'My Saved Vault'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isUr
              ? 'اپنے نوٹس، اہم لنکس، کوڈ، پرامپٹس، تصاویر اور فائلیں (1.5 MB تک) ہمیشہ کے لیے اپنے اکاؤنٹ میں محفوظ رکھیں۔'
              : 'Save your notes, links, code snippets, prompts, images, and files (up to 1.5 MB) permanently in your personal account.'}
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
          {items.length} {isUr ? 'محفوظ آئٹمز' : 'saved items'}
        </div>
      </div>

      {/* Add New Item Form */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap gap-2">
          {kindTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveKind(tab.id);
                  setError(null);
                  setSuccessMsg(null);
                  setUploadedDataUrl('');
                  setUploadedName('');
                  setUploadedSize(0);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{isUr ? tab.labelUr : tab.labelEn}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {isUr ? 'عنوان (Title)' : 'Title'}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder={
              isUr ? 'مثلاً: میرا اہم نوٹ، تصویر یا لنک...' : 'e.g. Important idea, invoice photo, favorite link...'
            }
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm"
          />
        </div>

        {(activeKind === 'vault-note' || activeKind === 'vault-code') && (
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {activeKind === 'vault-code'
                ? isUr
                  ? 'کوڈ یا پرامپٹ'
                  : 'Code or Prompt'
                : isUr
                  ? 'تحریر / تفصیل'
                  : 'Note Text'}
            </label>
            <textarea
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              rows={5}
              placeholder={
                activeKind === 'vault-code'
                  ? isUr
                    ? 'اپنا کوڈ یا AI پرامپٹ یہاں پیسٹ کریں...'
                    : 'Paste your code snippet or prompt here...'
                  : isUr
                    ? 'جو کچھ بھی محفوظ کرنا ہو یہاں لکھیں...'
                    : 'Write anything you want to save safely here...'
              }
              className={`w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm ${
                activeKind === 'vault-code' ? 'font-mono' : ''
              }`}
            />
          </div>
        )}

        {activeKind === 'vault-link' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isUr ? 'لنک (URL)' : 'Website URL'}
              </label>
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isUr ? 'مختصر نوٹ (اختیاری)' : 'Short Note (Optional)'}
              </label>
              <input
                type="text"
                value={linkNotes}
                onChange={(e) => setLinkNotes(e.target.value)}
                placeholder={isUr ? 'یہ لنک کس چیز کا ہے؟' : 'What is this link for?'}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm"
              />
            </div>
          </div>
        )}

        {(activeKind === 'vault-image' || activeKind === 'vault-file') && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23]">
              <input
                ref={fileInputRef}
                type="file"
                accept={activeKind === 'vault-image' ? 'image/png,image/jpeg,image/webp,image/gif' : undefined}
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {activeKind === 'vault-image'
                    ? isUr
                      ? 'تصویر منتخب کریں'
                      : 'Choose Image'
                    : isUr
                      ? 'فائل منتخب کریں'
                      : 'Choose File'}
                </span>
              </button>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {uploadedName
                  ? `${uploadedName} (${formatBytes(uploadedSize)})`
                  : isUr
                    ? 'زیادہ سے زیادہ سائز: 1.5 MB'
                    : 'Maximum file size: 1.5 MB'}
              </div>
            </div>
            {activeKind === 'vault-image' && uploadedDataUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 max-w-xs bg-slate-100 dark:bg-[#060918]">
                <img src={uploadedDataUrl} alt={uploadedName || 'Preview'} className="w-full max-h-48 object-contain" />
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{user ? (isUr ? 'والٹ میں محفوظ کریں' : 'Save to Vault') : isUr ? 'لاگ ان کر کے محفوظ کریں' : 'Sign In to Save'}</span>
          </button>
        </div>
      </form>

      {/* Search & Filter */}
      {user && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isUr ? 'اپنا محفوظ مواد تلاش کریں...' : 'Search your saved vault...'}
              className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] text-xs sm:text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((ft) => (
              <button
                key={ft.id}
                type="button"
                onClick={() => setFilter(ft.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                  filter === ft.id
                    ? 'border-indigo-600 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                }`}
              >
                {isUr ? ft.labelUr : ft.labelEn}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Saved Items List */}
      {!user ? (
        <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isUr
              ? 'اپنے محفوظ نوٹس، لنکس، تصاویر اور فائلیں دیکھنے کے لیے لاگ ان کریں۔'
              : 'Sign in to access and manage your personal saved vault.'}
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
          >
            {isUr ? 'لاگ ان کریں' : 'Sign In'}
          </button>
        </div>
      ) : loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{isUr ? 'لوڈ ہو رہا ہے...' : 'Loading saved items...'}</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-[#0D132D] border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center text-xs sm:text-sm text-slate-500">
          {items.length === 0
            ? isUr
              ? 'ابھی آپ کے والٹ میں کوئی چیز محفوظ نہیں ہے — اوپر سے کچھ بھی سیو کریں!'
              : 'Your vault is empty. Save your first note, link, code, image, or file above.'
            : isUr
              ? 'اس تلاش کے مطابق کوئی چیز نہیں ملی۔'
              : 'No saved items match your current filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const meta = getKindMeta(item.toolId, isUr);
            const Icon = meta.icon;
            const isImg = item.toolId === 'vault-image' && isSafeImageDataUrl(item.content);
            const isFile = item.toolId === 'vault-file';
            const isLink = item.toolId === 'vault-link' && isSafeHttpUrl(item.content);
            return (
              <div
                key={item.id}
                className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${meta.tone}`}>
                          <Icon className="w-3 h-3" />
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white break-words">{item.title}</h3>
                    </div>
                  </div>

                  {isImg ? (
                    <div className="space-y-1.5">
                      <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918]">
                        <img src={item.content} alt={item.title} className="w-full max-h-56 object-contain" />
                      </div>
                      {item.prompt && <div className="text-[11px] text-slate-500 font-mono truncate">{item.prompt}</div>}
                    </div>
                  ) : isFile ? (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#090E23] border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                      <Paperclip className="w-4 h-4 text-rose-500 shrink-0" />
                      <span className="font-mono truncate">{item.prompt || item.title}</span>
                    </div>
                  ) : isLink ? (
                    <div className="space-y-1.5">
                      <a
                        href={item.content}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-mono text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.content}</span>
                      </a>
                      {item.prompt && <p className="text-xs text-slate-600 dark:text-slate-300">{item.prompt}</p>}
                    </div>
                  ) : (
                    <pre
                      className={`text-xs bg-slate-50 dark:bg-[#090E23] border border-slate-200 dark:border-slate-800 rounded-xl p-3 max-h-48 overflow-auto whitespace-pre-wrap break-words text-slate-700 dark:text-slate-200 ${
                        item.toolId === 'vault-code' ? 'font-mono' : 'font-sans'
                      }`}
                    >
                      {item.content}
                    </pre>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {!isImg && !isFile && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.content, item.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === item.id ? (isUr ? 'کاپی' : 'Copied') : isUr ? 'کاپی' : 'Copy'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isUr ? 'ڈاؤن لوڈ' : 'Download'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer"
                  >
                    {deletingId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    <span>{isUr ? 'حذف' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
