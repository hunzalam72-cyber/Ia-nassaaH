import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Loader2,
  LogIn,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  apiRequest,
  getSavedAccounts,
  removeSavedAccount,
  saveCachedUser,
  setAuthToken,
  upsertSavedAccount,
  type SavedAccountEntry,
} from '../lib/api';
import type { Language, UserProfile } from '../types/hassan';

interface SwitchAccountModalProps {
  open: boolean;
  language: Language;
  currentUser: UserProfile | null;
  onClose: () => void;
  onAccountSwitched: (token: string, user: UserProfile) => void;
}

type ModalTab = 'accounts' | 'create' | 'login';

function avatarBg(name: string): string {
  const palette = [
    'bg-indigo-600',
    'bg-red-600',
    'bg-emerald-600',
    'bg-amber-600',
    'bg-sky-600',
    'bg-rose-600',
  ];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return palette[Math.abs(h) % palette.length];
}

export const SwitchAccountModal: React.FC<SwitchAccountModalProps> = ({
  open,
  language,
  currentUser,
  onClose,
  onAccountSwitched,
}) => {
  const isUr = language === 'ur';
  const [tab, setTab] = useState<ModalTab>('accounts');
  const [accounts, setAccounts] = useState<SavedAccountEntry<UserProfile>[]>([]);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Create Account form
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    const list = getSavedAccounts<UserProfile>();
    setAccounts(list);
    setTab(list.length > 0 ? 'accounts' : 'create');
  }, [open]);

  if (!open) return null;

  const finishSwitch = (token: string, user: UserProfile) => {
    setAuthToken(token);
    saveCachedUser(user);
    upsertSavedAccount(token, user);
    setAccounts(getSavedAccounts<UserProfile>());
    onAccountSwitched(token, user);
    onClose();
  };

  const handleSelectSaved = async (entry: SavedAccountEntry<UserProfile>) => {
    setErrorMsg('');
    if (currentUser && entry.user.id === currentUser.id) {
      onClose();
      return;
    }
    setSwitchingId(entry.user.id);
    try {
      const resp = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${entry.token}` },
      });
      if (!resp.ok) {
        removeSavedAccount(entry.user.id);
        setAccounts(getSavedAccounts<UserProfile>());
        setErrorMsg(
          isUr
            ? 'اس اکاؤنٹ کا سیشن ختم ہو گیا ہے۔ براہِ کرم دوبارہ لاگ ان کریں۔'
            : 'This saved session expired. Please sign in again.'
        );
        setLoginEmail(entry.user.email || '');
        setTab('login');
        return;
      }
      const data = (await resp.json()) as { user: UserProfile };
      finishSwitch(entry.token, data.user);
    } catch {
      setErrorMsg(isUr ? 'اکاؤنٹ سوئچ نہیں ہو سکا۔' : 'Could not switch account right now.');
    } finally {
      setSwitchingId(null);
    }
  };

  const handleRemoveSaved = (e: React.MouseEvent, userId: string) => {
    e.stopPropagation();
    removeSavedAccount(userId);
    setAccounts(getSavedAccounts<UserProfile>());
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (newName.trim().length < 2) {
      setErrorMsg(isUr ? 'براہِ کرم اپنا نام لکھیں۔' : 'Please enter your name.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg(
        isUr ? 'پاس ورڈ کم از کم 6 حروف کا ہونا چاہیے۔' : 'Password must be at least 6 characters.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          referralCode: referralCode.trim() || undefined,
        }),
      });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setReferralCode('');
      finishSwitch(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isUr ? 'اکاؤنٹ نہیں بن سکا۔' : 'Signup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      setLoginEmail('');
      setLoginPassword('');
      finishSwitch(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isUr ? 'لاگ ان نہیں ہو سکا۔' : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
      dir={isUr ? 'rtl' : 'ltr'}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-indigo-500" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isUr ? 'اکاؤنٹ بدلیں یا نیا بنائیں' : 'Switch or Create Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 p-2 bg-slate-50 dark:bg-[#070B1C] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setTab('accounts');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg transition-colors ${
              tab === 'accounts'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{isUr ? `اکاؤنٹس (${accounts.length})` : `Accounts (${accounts.length})`}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setTab('create');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg transition-colors ${
              tab === 'create'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{isUr ? 'نیا بنائیں' : 'Create'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setTab('login');
            }}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg transition-colors ${
              tab === 'login'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{isUr ? 'لاگ ان' : 'Sign In'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {tab === 'accounts' && (
            <div className="space-y-2.5">
              {accounts.length === 0 ? (
                <div className="text-center py-6 space-y-3">
                  <Users className="w-9 h-9 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500">
                    {isUr
                      ? 'ابھی کوئی محفوظ اکاؤنٹ نہیں۔ نیا اکاؤنٹ بنائیں یا لاگ ان کریں۔'
                      : 'No saved accounts yet. Create a new account or sign in.'}
                  </p>
                </div>
              ) : (
                accounts.map((entry) => {
                  const isActive = currentUser?.id === entry.user.id;
                  const busy = switchingId === entry.user.id;
                  return (
                    <div
                      key={entry.user.id}
                      onClick={() => void handleSelectSaved(entry)}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/35'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full shrink-0 text-white font-bold flex items-center justify-center ${avatarBg(
                            entry.user.name || 'U'
                          )}`}
                        >
                          {(entry.user.name || 'U').trim().slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{entry.user.name}</span>
                            {isActive && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                <Check className="w-3 h-3" />
                                {isUr ? 'فعال' : 'Active'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {entry.user.email}
                          </div>
                          <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">
                            {entry.user.credits} Cr
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {busy && <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />}
                        {!isActive && (
                          <button
                            type="button"
                            onClick={(e) => handleRemoveSaved(e, entry.user.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title={isUr ? 'فہرست سے ہٹائیں' : 'Remove from device'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTab('create')}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isUr ? 'نیا اکاؤنٹ' : 'New Account'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('login')}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isUr ? 'دوسرا لاگ ان' : 'Add Existing'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'create' && (
            <form onSubmit={(e) => void handleCreateAccount(e)} className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isUr
                  ? 'نیا اکاؤنٹ بنائیں — فوراً 100 مفت کریڈٹس ملیں گے اور آپ آسانی سے اکاؤنٹس بدل سکتے ہیں۔'
                  : 'Create a new account — get 100 free credits and switch between accounts anytime.'}
              </p>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={isUr ? 'پورا نام *' : 'Full name *'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder={isUr ? 'ای میل ایڈریس *' : 'Email address *'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={isUr ? 'پاس ورڈ (کم از کم 6 حروف) *' : 'Password (min 6 characters) *'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                placeholder={isUr ? 'ریفرل کوڈ (اختیاری)' : 'Referral code (optional)'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>{isUr ? 'اکاؤنٹ بنائیں اور کھولیں' : 'Create & Switch'}</span>
              </button>
            </form>
          )}

          {tab === 'login' && (
            <form onSubmit={(e) => void handleLogin(e)} className="space-y-3">
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder={isUr ? 'ای میل ایڈریس *' : 'Email address *'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder={isUr ? 'پاس ورڈ *' : 'Password *'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>{isUr ? 'لاگ ان کریں اور سوئچ کریں' : 'Sign In & Switch'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
