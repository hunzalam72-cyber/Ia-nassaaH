import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  LayoutGrid,
  Loader2,
  Plus,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Language, PublishedSiteSummary, UserProfile } from '../types/hassan';

interface PublicShowcaseWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onCreateWebsite: () => void;
  onCreateApp: () => void;
}

export const PublicShowcaseWorkspace: React.FC<PublicShowcaseWorkspaceProps> = ({
  language,
  user,
  onCreateWebsite,
  onCreateApp,
}) => {
  const isUr = language === 'ur';
  const [sites, setSites] = useState<PublishedSiteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'website' | 'app'>('all');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [previewSite, setPreviewSite] = useState<{
    slug: string;
    title: string;
    kind: 'website' | 'app';
    html: string;
  } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const loadSites = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (kindFilter !== 'all') qs.set('kind', kindFilter);
      if (search.trim()) qs.set('q', search.trim());
      const res = await apiRequest<{ sites: PublishedSiteSummary[] }>(`/api/sites/public?${qs.toString()}`);
      setSites(res.sites || []);
    } catch {
      setSites([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadSites();
    }, 150);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kindFilter, search]);

  const handleCopyLink = async (slug: string) => {
    const url = `${window.location.origin}/site/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug((cur) => (cur === slug ? null : cur)), 1800);
    } catch {
      // ignore
    }
  };

  const handleOpenPreview = async (site: PublishedSiteSummary) => {
    setLoadingPreview(true);
    try {
      const raw = await apiRequest<{ slug: string; title: string; kind: 'website' | 'app'; html: string }>(
        `/api/sites/public/${encodeURIComponent(site.slug)}/raw`
      );
      setPreviewSite(raw);
      setSites((prev) => prev.map((s) => (s.id === site.id ? { ...s, views: s.views + 1 } : s)));
    } catch {
      // ignore
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDelete = async (siteId: string) => {
    try {
      await apiRequest(`/api/sites/${encodeURIComponent(siteId)}`, { method: 'DELETE' });
      setSites((prev) => prev.filter((s) => s.id !== siteId));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <LayoutGrid className="w-5 h-5 text-indigo-500" />
            <span>{isUr ? 'پبلک ویب سائٹس اور ایپس گیلری' : 'Public Websites & Apps'}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isUr
              ? 'صارفین کی بنائی اور پبلک کی ہوئی تمام ویب سائٹس اور ایپس لائیو دیکھیں، شیئر کریں اور کھولیں۔'
              : 'Browse live websites and apps published publicly by creators. Every link opens safely in a sandbox.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onCreateWebsite}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isUr ? 'نئی ویب سائٹ بنائیں' : 'Create Website'}</span>
          </button>
          <button
            type="button"
            onClick={onCreateApp}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{isUr ? 'نئی ایپ بنائیں' : 'Create App'}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800/70 p-1 w-fit">
          {(
            [
              { id: 'all', label: isUr ? 'سب' : 'All' },
              { id: 'website', label: isUr ? 'ویب سائٹس' : 'Websites' },
              { id: 'app', label: isUr ? 'ایپس' : 'Apps' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                kindFilter === tab.id
                  ? 'bg-white dark:bg-[#0D132D] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isUr ? 'پبلک سائٹ یا ایپ تلاش کریں...' : 'Search published sites or apps...'}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] text-xs"
          />
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="py-12 flex items-center justify-center text-slate-400 text-xs gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
          <span>{isUr ? 'پبلک سائٹس لوڈ ہو رہی ہیں...' : 'Loading public creations...'}</span>
        </div>
      ) : sites.length === 0 ? (
        <div className="bg-white dark:bg-[#0D132D] border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-3">
          <Globe className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
            {isUr
              ? 'ابھی کوئی پبلک ویب سائٹ یا ایپ موجود نہیں ہے۔ پہلی ویب سائٹ یا ایپ بنا کر "پبلک کریں" بٹن دبائیں!'
              : 'No public sites or apps published yet. Create your first website or app and click Publish Public!'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sites.map((site) => {
            const canDelete = Boolean(user && (user.role === 'admin' || user.id === site.userId));
            return (
              <div
                key={site.id}
                className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-md ${
                        site.kind === 'app'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {site.kind === 'app' ? <Smartphone className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                      <span>{site.kind === 'app' ? (isUr ? 'ایپ' : 'App') : isUr ? 'ویب سائٹ' : 'Website'}</span>
                    </span>
                    <span className="text-slate-400 tabular-nums inline-flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      {site.views}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                    {site.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 min-h-[2.25rem]">
                    {site.summary || site.category}
                  </p>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2">
                    <span className="truncate">{site.category}</span>
                    <span className="truncate">{isUr ? `بنایا: ${site.authorName}` : `By ${site.authorName}`}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <a
                    href={`/site/${site.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isUr ? 'لائیو کھولیں' : 'Open Live'}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleOpenPreview(site)}
                    className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    title={isUr ? 'یہیں دیکھیں' : 'Quick Preview'}
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink(site.slug)}
                    className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    title={isUr ? 'لنک کاپی کریں' : 'Copy Public Link'}
                  >
                    {copiedSlug === site.slug ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(site.id)}
                      className="px-2.5 py-2 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      title={isUr ? 'پبلک سے ہٹائیں' : 'Remove Public Site'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sandboxed Quick Preview Modal */}
      {(previewSite || loadingPreview) && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0B1026] border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                {previewSite?.title || (isUr ? 'لوڈ ہو رہا ہے...' : 'Loading preview...')}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewSite && (
                  <a
                    href={`/site/${previewSite.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isUr ? 'نئی ٹیب میں کھولیں' : 'Open Full Page'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewSite(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-[#050814] flex items-center justify-center p-3">
              {loadingPreview || !previewSite ? (
                <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
              ) : (
                <iframe
                  title={previewSite.title}
                  sandbox="allow-scripts allow-forms"
                  srcDoc={previewSite.html}
                  className={`bg-white border-0 shadow-lg ${
                    previewSite.kind === 'app'
                      ? 'w-[390px] max-w-full h-full rounded-[24px] border-[6px] border-slate-900'
                      : 'w-full h-full rounded-xl'
                  }`}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
