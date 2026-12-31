import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Gift, Loader2, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { COPY } from '../lib/i18n';
import { HassanLogo } from './Logo';
import type { Language, UserProfile } from '../types/hassan';

interface AuthViewProps {
  language: Language;
  initialEmail?: string;
  initialMode?: 'login' | 'signup';
  initialReferralCode?: string;
  onSuccess: (user: UserProfile) => void;
  onBack: () => void;
  onContinueGuest: () => void;
}

const ADMIN_GMAIL = 'hunzalam72@gmail.com';
const DESIGNATED_ADMIN_GMAILS = ['hunzalam72@gmail.com', 'hunzalam230@gmail.com'];

export const AuthView: React.FC<AuthViewProps> = ({
  language,
  initialEmail,
  initialMode,
  initialReferralCode,
  onSuccess,
  onBack,
  onContinueGuest,
}) => {
  const t = COPY[language];
  const isUr = language === 'ur';

  const [mode, setMode] = useState<'login' | 'signup'>(initialMode || 'signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [referralCode, setReferralCode] = useState(initialReferralCode || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminHint, setAdminHint] = useState(false);

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
      if (DESIGNATED_ADMIN_GMAILS.includes(initialEmail.toLowerCase().trim())) {
        setAdminHint(true);
      }
    }
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialEmail, initialMode]);

  useEffect(() => {
    if (initialReferralCode) {
      setReferralCode(initialReferralCode);
    }
  }, [initialReferralCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);

    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload =
        mode === 'signup'
          ? { name, email, password, referralCode: referralCode.trim() }
          : { email, password };
      const res = await apiRequest<{ token: string; user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('hassan_pending_ref');
      }
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAdminGmail = () => {
    setEmail(ADMIN_GMAIL);
    setMode('login');
    setError(null);
    setAdminHint(true);
  };

  return (
    <div dir={isUr ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50 dark:bg-[#060918] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isUr ? 'واپس' : 'Back to Home'}</span>
          </button>
          <HassanLogo />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {mode === 'signup'
                ? isUr
                  ? 'مفت اکاؤنٹ بنائیں (سائن اپ)'
                  : 'Create Your Free Account'
                : isUr
                  ? 'اپنے اکاؤنٹ میں سائن ان کریں'
                  : 'Sign In to HASSAN AI'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {mode === 'signup'
                ? isUr
                  ? 'اپنے ای میل / جی میل اور پاس ورڈ سے سائن اپ کر کے فوری 100 مفت کریڈٹس حاصل کریں۔'
                  : 'Sign up with your email and password to start with 100 free credits.'
                : isUr
                  ? 'اپنے ای میل / جی میل اور پاس ورڈ سے سائن ان کریں۔'
                  : 'Sign in with your email and password.'}
            </p>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.signUp}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.signIn}
            </button>
          </div>

          {adminHint && (
            <div className="p-3 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-xs text-slate-700 dark:text-slate-200 space-y-1">
              <div className="font-semibold flex items-center gap-1.5 text-indigo-600 dark:text-indigo-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{isUr ? 'ایڈمن جی میل لاگ ان' : 'Admin Gmail Recognized'}</span>
              </div>
              <p className="leading-relaxed">
                {isUr
                  ? `ایڈمن جی میل (${email || ADMIN_GMAIL}) سے سائن ان کرنے پر ایڈمن کنسول خودکار کھل جائے گا اور آپ کسی کو بھی جتنے چاہیں کریڈٹس دے سکتے ہیں۔ اگر یہ پہلی بار ہے تو اوپر "${t.signUp}" منتخب کر کے پاس ورڈ سیٹ کریں۔`
                  : `Signing in with ${email || ADMIN_GMAIL} automatically unlocks the Admin Console where you can grant any credit amount to any user.`}
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {isUr ? 'پورا نام' : 'Full Name'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Hassan Ahmed"
                    className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isUr ? 'جی میل / ای میل ایڈریس' : 'Gmail / Email Address'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setAdminHint(DESIGNATED_ADMIN_GMAILS.includes(e.target.value.trim().toLowerCase()));
                  }}
                  placeholder="name@gmail.com"
                  className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isUr ? 'پاس ورڈ (کم از کم 8 حروف)' : 'Password (min 8 characters)'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isUr ? 'اپنا پاس ورڈ لکھیں' : 'Enter your password'}
                  className="w-full ps-10 pe-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? (isUr ? 'پاس ورڈ چھپائیں' : 'Hide password') : isUr ? 'پاس ورڈ دکھائیں' : 'Show password'}
                  title={showPassword ? (isUr ? 'پاس ورڈ چھپائیں' : 'Hide password') : isUr ? 'پاس ورڈ دکھائیں' : 'Show password'}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {isUr ? 'ریفرل کوڈ (اختیاری — دوست کو +30 کریڈٹس ملیں گے)' : 'Referral Code (Optional — Friend gets +30 credits)'}
                </label>
                <div className="relative">
                  <Gift className="w-4 h-4 text-indigo-500 absolute start-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="HSN-XXXXXX"
                    className="w-full ps-10 pe-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{mode === 'signup' ? (isUr ? 'اکاؤنٹ بنائیں (100 مفت کریڈٹس)' : 'Create Account (100 Free Credits)') : t.signIn}</span>
            </button>
          </form>

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleSelectAdminGmail}
              className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>{isUr ? `ایڈمن جی میل لاگ ان (${ADMIN_GMAIL})` : `Admin Gmail Login (${ADMIN_GMAIL})`}</span>
            </button>

            <button
              type="button"
              onClick={onContinueGuest}
              className="w-full py-2 text-xs text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 underline underline-offset-4 cursor-pointer"
            >
              {isUr ? 'بطور مہمان بنیادی ٹولز آزمائیں' : 'Continue as Guest (try basic tools without signing up)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
