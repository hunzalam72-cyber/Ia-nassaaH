import React, { useState } from 'react';
import { ArrowLeft, Check, Copy, CreditCard, MessageCircle } from 'lucide-react';
import { HassanLogo } from './Logo';
import { PAYMENT_ACCOUNTS, type Language } from '../types/hassan';

interface PricingPreviewProps {
  language: Language;
  onBack: () => void;
  onGetStarted: () => void;
  onBuyCredits: () => void;
}

const PLANS = [
  {
    name: 'Free Starter',
    audience: 'Active now for all registered users',
    price: 'Rs. 0',
    cadence: '100 free credits on sign-up + 50 YT bonus',
    active: true,
    limits: [
      '100 starter credits included immediately',
      '+50 bonus credits on YouTube subscribe',
      '1 Credit = Rs. 1 standard rate',
      'Access to all 16 AI tools & bilingual UI',
    ],
  },
  {
    name: 'First Purchase Starter',
    audience: 'Minimum required for 1st credit purchase',
    price: 'Rs. 500',
    cadence: '500 credits · JazzCash / Easypaisa',
    active: false,
    limits: [
      '500 AI credits (1 Credit = Rs. 1)',
      '1m=1c · 3m=30c · 5m=50c · 10m=100c AI videos',
      'Unlocks custom top-ups of any amount afterward',
      'JazzCash: 03041200163 · Easypaisa: 03401166948',
    ],
  },
  {
    name: 'Pro Top-Up',
    audience: 'For freelancers & video creators',
    price: 'Rs. 2,000',
    cadence: '2,000 credits · JazzCash / Easypaisa',
    active: false,
    limits: [
      '2,000 AI credits (1 Credit = Rs. 1)',
      'Up to 40 five-min videos or 20 ten-min videos',
      'Priority WhatsApp support: 03427863892',
      'No expiry on purchased credits',
    ],
  },
  {
    name: 'Custom Amount (Repeat)',
    audience: 'Available after your 1st 500-credit order',
    price: 'Rs. 1+',
    cadence: 'Buy any amount after first purchase',
    active: false,
    limits: [
      'Any custom number of credits (Rs. 1 = 1 Credit)',
      'Instant submission via JazzCash or Easypaisa TID',
      'Same-rate Rs. 1/credit across all quantities',
      'Verified by admin directly in your dashboard',
    ],
  },
];

const CREDIT_PACKS = [
  { pack: 'First-Time Minimum Pack', credits: '500 Credits', price: 'Rs. 500' },
  { pack: 'Creator Pack', credits: '1,000 Credits', price: 'Rs. 1,000' },
  { pack: 'Studio Pack', credits: '3,500 Credits', price: 'Rs. 3,500' },
];

export const PricingPreview: React.FC<PricingPreviewProps> = ({
  language,
  onBack,
  onGetStarted,
  onBuyCredits,
}) => {
  const isUr = language === 'ur';
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  const handleCopy = async (num: string) => {
    await navigator.clipboard.writeText(num);
    setCopiedNum(num);
    setTimeout(() => setCopiedNum(null), 1600);
  };

  return (
    <div dir={isUr ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50 dark:bg-[#060918] text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <HassanLogo />
        </div>

        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400">
            1 CREDIT = RS. 1 (PKR) · JAZZCASH &amp; EASYPAISA
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isUr ? 'کریڈٹ پلانز اور پیمنٹ اکاؤنٹس (1 کریڈٹ = 1 روپیہ)' : 'Credit Pricing & Payment Accounts (1 Credit = Rs. 1)'}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            {isUr
              ? 'پہلی بار کم از کم 500 کریڈٹس (500 روپے) لینا لازمی ہے، اس کے بعد آپ جتنے مرضی کریڈٹس (1 کریڈٹ = 1 روپیہ) لے سکتے ہیں۔ رقم نیچے دیے گئے JazzCash یا Easypaisa اکاؤنٹ میں بھیجیں۔'
              : 'New accounts receive 100 free credits (+50 YouTube bonus). When purchasing credits at Rs. 1 per credit, your first order minimum is 500 Credits (Rs. 500); afterward you can purchase any amount.'}
          </p>
        </div>

        {/* Official JazzCash & Easypaisa Receiver Accounts */}
        <div className="rounded-2xl border border-indigo-500/30 bg-white dark:bg-[#0B1026] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {isUr ? 'آفیشل JazzCash اور Easypaisa اکاؤنٹس' : 'Official Payment Accounts'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isUr
                  ? 'کریڈٹ لینے کے لیے رقم ان اکاؤنٹس میں بھیجیں اور ڈیش بورڈ میں TID جمع کرائیں۔'
                  : 'Transfer payment to either account below, then submit your Transaction ID (TID) in Buy Credits.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onBuyCredits}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-4 h-4" />
              <span>{isUr ? 'کریڈٹس خریدیں' : 'Buy Credits Now'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PAYMENT_ACCOUNTS.map((acc) => (
              <div
                key={acc.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {isUr ? acc.providerNameUr : acc.providerName}
                  </div>
                  <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {acc.accountTitle}
                  </div>
                  <div className="font-mono text-base font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {acc.accountNumber}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(acc.accountNumber)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1026] text-xs font-medium hover:border-indigo-500 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {copiedNum === acc.accountNumber ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedNum === acc.accountNumber ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-600 dark:text-slate-400">
            <span>
              {isUr
                ? 'پہلی خریداری کم از کم 500 کریڈٹس (Rs. 500) · اس کے بعد جتنے مرضی کریڈٹس'
                : 'First purchase minimum: 500 Credits (Rs. 500) · Repeat purchases: Any amount (1+ Credits)'}
            </span>
            <a
              href="https://wa.me/923427863892"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium hover:underline"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Support: 03427863892</span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 ${
                plan.active
                  ? 'border-indigo-500 bg-white dark:bg-[#0D132D]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026]'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{plan.name}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{plan.audience}</p>
                </div>
                <div>
                  <span className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">{plan.price}</span>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{plan.cadence}</div>
                </div>
                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {plan.limits.map((lim) => (
                    <li key={lim} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{lim}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {plan.active ? (
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  Start Free (100 Credits)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onBuyCredits}
                  className="w-full py-2.5 rounded-xl border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 text-sm font-medium transition-colors cursor-pointer"
                >
                  {isUr ? 'کریڈٹس آرڈر کریں' : 'Order via JazzCash / Easypaisa'}
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Credit Top-Up Packages */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Credit Top-Up Packages (1 Credit = Rs. 1)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {CREDIT_PACKS.map((p) => (
              <div
                key={p.pack}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-sm text-slate-900 dark:text-white">{p.pack}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{p.credits}</div>
                </div>
                <button
                  type="button"
                  onClick={onBuyCredits}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap tabular-nums"
                >
                  {p.price}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};


