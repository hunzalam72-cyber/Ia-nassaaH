import React, { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, CreditCard, ExternalLink, Eye, EyeOff, Gift, History, Loader2, Settings, Share2, Trash2, Youtube } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { COPY } from '../lib/i18n';
import { BuyCreditsPanel } from './BuyCreditsPanel';
import { ToolIcon } from './ToolIcon';
import {
  TOOLS_CATALOG,
  type ChatSession,
  type Language,
  type SavedItem,
  type ThemeMode,
  type ToolId,
  type UsageLog,
  type UserProfile,
} from '../types/hassan';

interface AccountPagesProps {
  section: 'dashboard' | 'topup' | 'saved' | 'usage' | 'settings';
  user: UserProfile;
  language: Language;
  theme: ThemeMode;
  onUpdateUser: (user: UserProfile) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onOpenTool: (toolId: ToolId, sessionId?: string) => void;
  onOpenTopUp: () => void;
}

export const AccountPages: React.FC<AccountPagesProps> = ({
  section,
  user,
  language,
  theme,
  onUpdateUser,
  onChangeLanguage,
  onChangeTheme,
  onOpenTool,
  onOpenTopUp,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';

  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLog[]>([]);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Settings form state
  const [nameInput, setNameInput] = useState(user.name);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  // YouTube bonus claim state
  const [claimingYt, setClaimingYt] = useState(false);
  const [ytMsg, setYtMsg] = useState<string | null>(null);
  const [ytErr, setYtErr] = useState<string | null>(null);

  // Referral program state
  const [referralInfo, setReferralInfo] = useState<{
    referralCode: string;
    referralsCount: number;
    referralCreditsEarned: number;
    rewardPerReferral: number;
    referredUsers: Array<{ id: string; name: string; createdAt: string; creditsAwarded: number }>;
  } | null>(null);
  const [copiedRef, setCopiedRef] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    setNameInput(user.name);
  }, [user.name]);

  useEffect(() => {
    setLoading(true);
    if (section === 'dashboard') {
      Promise.all([
        apiRequest<{ sessions: ChatSession[] }>('/api/chats'),
        apiRequest<{ items: SavedItem[] }>('/api/saved'),
        apiRequest<{ logs: UsageLog[] }>('/api/usage'),
        apiRequest<{
          referralCode: string;
          referralsCount: number;
          referralCreditsEarned: number;
          rewardPerReferral: number;
          referredUsers: Array<{ id: string; name: string; createdAt: string; creditsAwarded: number }>;
        }>('/api/user/referrals'),
      ])
        .then(([c, s, u, r]) => {
          setChatSessions(c.sessions);
          setSavedItems(s.items);
          setUsageLogs(u.logs);
          setReferralInfo(r);
        })
        .finally(() => setLoading(false));
    } else if (section === 'saved') {
      apiRequest<{ items: SavedItem[] }>('/api/saved')
        .then((s) => setSavedItems(s.items))
        .finally(() => setLoading(false));
    } else if (section === 'usage') {
      apiRequest<{ logs: UsageLog[] }>('/api/usage')
        .then((u) => setUsageLogs(u.logs))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [section]);

  const handleDeleteSaved = async (id: string) => {
    await apiRequest(`/api/saved/${id}`, { method: 'DELETE' });
    setSavedItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: nameInput, language, theme }),
      });
      onUpdateUser(res.user);
      setProfileMsg(isUr ? 'پروفائل محفوظ ہو گئی۔' : 'Profile settings updated.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    try {
      await apiRequest('/api/user/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password updated successfully.');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  const handleClaimYouTubeBonus = async () => {
    setClaimingYt(true);
    setYtMsg(null);
    setYtErr(null);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>('/api/user/claim-youtube-bonus', {
        method: 'POST',
      });
      onUpdateUser(res.user);
      setYtMsg(
        isUr
          ? 'مبارک ہو! آپ کے اکاؤنٹ میں +50 مفت کریڈٹس شامل کر دیے گئے ہیں۔'
          : res.message || '+50 bonus credits added to your account!',
      );
      const updatedLogs = await apiRequest<{ logs: UsageLog[] }>('/api/usage');
      setUsageLogs(updatedLogs.logs);
    } catch (err) {
      setYtErr(err instanceof Error ? err.message : 'Could not claim YouTube bonus.');
    } finally {
      setClaimingYt(false);
    }
  };

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (section === 'topup') {
    return <BuyCreditsPanel user={user} language={language} onUserUpdated={onUpdateUser} />;
  }

  if (section === 'dashboard') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {isUr ? `خوش آمدید، ${user.name}` : `Welcome back, ${user.name}`}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {user.email} · {user.plan.toUpperCase()} Plan
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="px-5 py-3 rounded-xl bg-indigo-600/10 dark:bg-indigo-500/15 border border-indigo-500/30">
              <div className="text-xs text-indigo-600 dark:text-indigo-300">{t.creditsLabel}</div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {user.credits}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenTopUp}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4" />
              <span>{isUr ? 'کریڈٹس خریدیں' : 'Buy Credits'}</span>
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026]">
            <div className="text-xs text-slate-500 dark:text-slate-400">Chat Sessions</div>
            <div className="font-display text-2xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
              {chatSessions.length}
            </div>
          </div>
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026]">
            <div className="text-xs text-slate-500 dark:text-slate-400">Saved Outputs</div>
            <div className="font-display text-2xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
              {savedItems.length}
            </div>
          </div>
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026]">
            <div className="text-xs text-slate-500 dark:text-slate-400">Total AI Requests</div>
            <div className="font-display text-2xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
              {usageLogs.length}
            </div>
          </div>
        </div>

        {/* YouTube Subscribe Bonus (+50 Credits) */}
        <div className="rounded-2xl border border-rose-500/30 bg-gradient-to-r from-rose-500/10 via-white to-indigo-500/10 dark:from-rose-950/30 dark:via-[#0B1026] dark:to-indigo-950/30 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold text-sm">
              <Youtube className="w-5 h-5 shrink-0" />
              <span>
                {isUr
                  ? 'یوٹیوب چینل سبسکرائب بونس (+50 مفت کریڈٹس)'
                  : 'YouTube Subscribe Bonus (+50 Free Credits)'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {isUr
                ? 'ہمارا آفیشل یوٹیوب چینل (@tlpmedia-786) سبسکرائب کریں اور فوری 50 اضافی کریڈٹس حاصل کریں (1 کریڈٹ = 1 روپیہ)۔'
                : 'Subscribe to our official YouTube channel (@tlpmedia-786) and claim +50 bonus credits once per account (1 Credit = Rs. 1).'}
            </p>
            {ytMsg && (
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{ytMsg}</span>
              </p>
            )}
            {ytErr && <p className="text-xs font-medium text-rose-500">{ytErr}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="https://youtube.com/@tlpmedia-786?feature=shared"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <span>{isUr ? 'چینل سبسکرائب کریں' : 'Subscribe Channel'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {user.youtubeBonusClaimed ? (
              <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-medium whitespace-nowrap">
                <CheckCircle2 className="w-4 h-4" />
                <span>{isUr ? '+50 کریڈٹس وصول ہو چکے' : 'Claimed (+50 Credits)'}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleClaimYouTubeBonus}
                disabled={claimingYt}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {claimingYt && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isUr ? '+50 کریڈٹس حاصل کریں' : 'Claim +50 Bonus Credits'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Refer & Earn (+30 Credits per Referral) */}
        {(() => {
          const code = referralInfo?.referralCode || user.referralCode || '';
          const count = referralInfo?.referralsCount ?? user.referralsCount ?? 0;
          const earned = referralInfo?.referralCreditsEarned ?? user.referralCreditsEarned ?? 0;
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          const shareUrl = code ? `${origin}/?ref=${encodeURIComponent(code)}` : origin;
          const waShareUrl = `https://wa.me/?text=${encodeURIComponent(
            isUr
              ? `HASSAN AI جوائن کریں اور مفت 100 کریڈٹس حاصل کریں! میرا ریفرل کوڈ: ${code} — لنک: ${shareUrl}`
              : `Join HASSAN AI and get 100 free credits! Use my referral code ${code}: ${shareUrl}`
          )}`;

          return (
            <div className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#0B1026] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
                    <Gift className="w-5 h-5 shrink-0" />
                    <span>
                      {isUr
                        ? 'دوستوں کو ریفر کریں — فی ریفر +30 مفت کریڈٹس'
                        : 'Refer Friends & Earn +30 Free Credits Per Referral'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {isUr
                      ? 'اپنا ریفرل لنک یا کوڈ شیئر کریں۔ جب کوئی دوست آپ کے کوڈ سے اکاؤنٹ بنائے گا تو آپ کو فوری +30 کریڈٹس ملیں گے۔'
                      : 'Share your invite link or referral code. Every time a friend signs up with your code, you receive +30 credits automatically.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0 text-xs sm:text-sm">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 text-xs">{isUr ? 'کل ریفرلز' : 'Referrals'}</div>
                    <div className="font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">{count}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 text-xs">{isUr ? 'حاصل کردہ کریڈٹس' : 'Credits Earned'}</div>
                    <div className="font-display text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">+{earned}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                <div className="md:col-span-4 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D]">
                  <div>
                    <div className="text-[11px] text-slate-500">{isUr ? 'ریفرل کوڈ' : 'Referral Code'}</div>
                    <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">{code || '—'}</div>
                  </div>
                  <button
                    type="button"
                    disabled={!code}
                    onClick={async () => {
                      await navigator.clipboard.writeText(code);
                      setCopiedRef('code');
                      setTimeout(() => setCopiedRef(null), 1600);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B1026] border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                  >
                    {copiedRef === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedRef === 'code' ? t.copiedBtn : t.copyBtn}</span>
                  </button>
                </div>

                <div className="md:col-span-8 flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] text-xs font-mono text-slate-700 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    disabled={!code}
                    onClick={async () => {
                      await navigator.clipboard.writeText(shareUrl);
                      setCopiedRef('link');
                      setTimeout(() => setCopiedRef(null), 1600);
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedRef === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedRef === 'link' ? t.copiedBtn : isUr ? 'لنک کاپی کریں' : 'Copy Link'}</span>
                  </button>
                  <a
                    href={waShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </div>

              {referralInfo && referralInfo.referredUsers.length > 0 && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                  <div className="text-xs font-medium text-slate-500">
                    {isUr ? 'حالیہ ریفرلز' : 'Recent Referred Friends'}
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {referralInfo.referredUsers.slice(0, 6).map((refUser) => (
                      <span key={refUser.id} className="inline-flex items-center gap-1.5">
                        <span>{refUser.name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{refUser.creditsAwarded}c
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Buy Credits Info Strip (JazzCash & Easypaisa) */}
        <div className="rounded-2xl border border-indigo-500/30 bg-white dark:bg-[#0B1026] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>
                {isUr
                  ? 'کریڈٹ ٹاپ اپ — 1 کریڈٹ = 1 روپیہ (Rs. 1)'
                  : 'Buy Credits — JazzCash & Easypaisa (1 Credit = Rs. 1)'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {isUr
                ? 'JazzCash: Ahmad yar (03041200163) · Easypaisa: Muhammad Hasnain (03401166948) · پہلی بار کم از کم 500 کریڈٹس، اس کے بعد جتنے مرضی لیں۔'
                : 'JazzCash: Ahmad yar (03041200163) · Easypaisa: Muhammad Hasnain (03401166948) · First purchase min 500 credits, then any amount.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTopUp}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isUr ? 'پیمنٹ جمع کرائیں' : 'Add Credits Now'}
          </button>
        </div>

        {/* Recent Chats & Quick Launch */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
            <h3 className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-500" />
              <span>{t.chatHistory}</span>
            </h3>
            {chatSessions.length === 0 ? (
              <p className="text-sm text-slate-500">No chat sessions recorded yet. Start a conversation in AI Chat Assistant.</p>
            ) : (
              <div className="space-y-2">
                {chatSessions.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onOpenTool('chat', s.id)}
                    className="w-full text-start px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 flex items-center justify-between gap-3 text-sm cursor-pointer"
                  >
                    <span className="truncate text-slate-800 dark:text-slate-200">{s.title}</span>
                    <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                      {new Date(s.updatedAt).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
            <h3 className="font-display font-bold text-slate-900 dark:text-white">Quick Launch Popular Tools</h3>
            <div className="grid grid-cols-2 gap-3">
              {TOOLS_CATALOG.slice(0, 6).map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onOpenTool(tool.id)}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-500/60 text-start flex items-center gap-2.5 cursor-pointer"
                >
                  <ToolIcon name={tool.iconName} className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {isUr ? tool.nameUr : tool.nameEn}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'saved') {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{t.savedContent}</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            All outputs you saved across HASSAN AI tools.
          </p>
        </div>

        {savedItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            You have no saved items yet. Click “Save” on any generated response to keep it here.
          </div>
        ) : (
          <div className="space-y-4">
            {savedItems.map((item) => (
              <div key={item.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">{item.toolName}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{new Date(item.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(item.content);
                        setCopiedId(item.id);
                        setTimeout(() => setCopiedId(null), 1600);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:text-indigo-500 cursor-pointer"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === item.id ? t.copiedBtn : t.copyBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(item.id)}
                      className="inline-flex items-center gap-1 text-xs text-rose-500 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white">{item.title}</h4>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap line-clamp-6">
                  {item.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'usage') {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{t.usageHistory}</h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Complete server-verified ledger of your AI requests and credit deductions.
            </p>
          </div>
          <div className="text-sm font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-400">
            Remaining: {user.credits} credits
          </div>
        </div>

        {usageLogs.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">No AI operations recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pe-4 font-medium">Tool</th>
                  <th className="py-2.5 px-4 font-medium">Model</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Credits</th>
                  <th className="py-2.5 ps-4 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {usageLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="py-3 pe-4 font-medium text-slate-900 dark:text-white">{log.toolName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">{log.modelUsed}</td>
                    <td className="py-3 px-4">
                      <span className={log.status === 'success' ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-rose-500 font-medium'}>
                        {log.status === 'success' ? 'Success' : 'Failed (0 charged)'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {log.creditsCost < 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          +{Math.abs(log.creditsCost)}
                        </span>
                      ) : (
                        <span className="text-slate-700 dark:text-slate-200">-{log.creditsCost}</span>
                      )}
                    </td>
                    <td className="py-3 ps-4 text-right font-mono tabular-nums text-xs text-slate-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // Settings
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4"
      >
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-indigo-500" />
          <span>{t.accountSettings}</span>
        </h2>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Display Name</label>
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Interface Language</label>
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value === 'ur' ? 'ur' : 'en')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2.5 text-sm"
            >
              <option value="en">English</option>
              <option value="ur">Urdu (اردو)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Theme Mode</label>
            <select
              value={theme}
              onChange={(e) => onChangeTheme(e.target.value === 'light' ? 'light' : 'dark')}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2.5 text-sm"
            >
              <option value="dark">Dark Mode</option>
              <option value="light">Light Mode</option>
            </select>
          </div>
        </div>

        {profileMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{profileMsg}</p>}

        <button
          type="submit"
          disabled={savingProfile}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
        >
          {savingProfile ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4"
      >
        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Security &amp; Password</h3>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Current Password</label>
          <div className="relative">
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 pe-11 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              aria-label={showPasswords ? 'Hide password' : 'Show password'}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
            >
              {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">New Password (min 8 characters)</label>
          <div className="relative">
            <input
              type={showPasswords ? 'text' : 'password'}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 pe-11 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              aria-label={showPasswords ? 'Hide password' : 'Show password'}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
            >
              {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
        {pwErr && <p className="text-xs text-rose-500">{pwErr}</p>}
        {pwMsg && <p className="text-xs text-emerald-500">{pwMsg}</p>}
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          Update Password
        </button>
      </form>
    </div>
  );
};
