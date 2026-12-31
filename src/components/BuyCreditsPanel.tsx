import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  MessageCircle,
  Send,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PAYMENT_ACCOUNTS,
  type Language,
  type PaymentMethod,
  type PaymentRequest,
  type UserProfile,
} from '../types/hassan';

interface BuyCreditsPanelProps {
  user: UserProfile;
  language: Language;
  onUserUpdated?: (user: UserProfile) => void;
}

export const BuyCreditsPanel: React.FC<BuyCreditsPanelProps> = ({
  user,
  language,
  onUserUpdated,
}) => {
  const isUr = language === 'ur';
  const [hasPurchased, setHasPurchased] = useState(user.hasPurchasedCredits);
  const minCredits = hasPurchased ? 1 : 500;

  const [method, setMethod] = useState<PaymentMethod>('jazzcash');
  const [creditsInput, setCreditsInput] = useState<string>(hasPurchased ? '250' : '500');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');

  const [requests, setRequests] = useState<PaymentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);

  const loadMyPayments = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ requests: PaymentRequest[]; hasPurchasedCredits: boolean }>('/api/payments/my');
      setRequests(res.requests);
      setHasPurchased(res.hasPurchasedCredits);
      if (res.hasPurchasedCredits !== user.hasPurchasedCredits && onUserUpdated) {
        onUserUpdated({ ...user, hasPurchasedCredits: res.hasPurchasedCredits });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payment history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMyPayments();
  }, [user.id]);

  const parsedCredits = Number(creditsInput);
  const validAmount = Number.isInteger(parsedCredits) && parsedCredits >= minCredits && parsedCredits <= 500000;
  const amountPkr = Number.isFinite(parsedCredits) && parsedCredits > 0 ? Math.floor(parsedCredits) : 0;

  const quickPresets = hasPurchased ? [100, 250, 500, 1000, 2000] : [500, 1000, 2000, 5000];
  const selectedAccount = PAYMENT_ACCOUNTS.find((a) => a.id === method)!;

  const handleCopyNumber = async (num: string) => {
    await navigator.clipboard.writeText(num);
    setCopiedAccount(num);
    setTimeout(() => setCopiedAccount(null), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!Number.isInteger(parsedCredits) || parsedCredits < 1) {
      setError(isUr ? 'براہ کرم کریڈٹس کی درست تعداد درج کریں۔' : 'Please enter a valid whole number of credits.');
      return;
    }
    if (!hasPurchased && parsedCredits < 500) {
      setError(
        isUr
          ? 'پہلی خریداری پر کم از کم 500 کریڈٹس (500 روپے) لینا ضروری ہے۔ اس کے بعد آپ جتنے مرضی کریڈٹس لے سکتے ہیں۔'
          : 'Your first purchase requires at least 500 credits (Rs. 500). After your first approved purchase, you can buy any amount.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ request: PaymentRequest }>('/api/payments/request', {
        method: 'POST',
        body: JSON.stringify({
          method,
          creditsRequested: parsedCredits,
          senderNumber,
          transactionId,
        }),
      });
      setRequests((prev) => [res.request, ...prev]);
      setSenderNumber('');
      setTransactionId('');
      setSuccessMsg(
        isUr
          ? `درخواست موصول ہو گئی (TID: ${res.request.transactionId})۔ تصدیق کے بعد ${res.request.creditsRequested} کریڈٹس آپ کے اکاؤنٹ میں شامل ہو جائیں گے۔`
          : `Payment submitted (TID: ${res.request.transactionId}). Once verified by admin, ${res.request.creditsRequested} credits will be added to your balance.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappText = encodeURIComponent(
    `Assalam-o-Alaikum, I sent Rs. ${amountPkr} via ${selectedAccount.providerName} (${selectedAccount.accountTitle} - ${selectedAccount.accountNumber}) for HASSAN AI credits (${user.email}).`
  );

  return (
    <div className="space-y-6">
      {/* Header Summary + Accounts */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
              <CreditCard className="w-5 h-5 text-indigo-500" />
              <span>{isUr ? 'کریڈٹس خریدیں (JazzCash / Easypaisa)' : 'Buy Credits via JazzCash & Easypaisa'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {isUr
                ? '1 کریڈٹ = 1 روپیہ (Rs. 1)۔ نیچے دیے گئے اکاؤنٹ پر رقم بھیج کر ٹرانزیکشن آئی ڈی (TID) جمع کرائیں۔'
                : 'Rate: 1 Credit = Rs. 1 (PKR). Send payment to either official account below and submit your Transaction ID (TID) for verification.'}
            </p>
          </div>
          <div className="text-end">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isUr ? 'موجودہ بیلنس' : 'Current Balance'}
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {user.credits} {isUr ? 'کریڈٹس' : 'Credits'}
            </div>
          </div>
        </div>

        {/* Rule Banner */}
        <div className="py-3 px-4 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
          {hasPurchased ? (
            <span>
              {isUr
                ? 'آپ کی پہلی خریداری مکمل ہو چکی ہے — اب آپ جتنے مرضی کریڈٹس (کم از کم 1 کریڈٹ = 1 روپیہ) خرید سکتے ہیں۔'
                : 'Repeat Buyer Unlocked: You have completed your first purchase and can now buy any amount of credits (1+ Credits at Rs. 1 each).'}
            </span>
          ) : (
            <span>
              {isUr
                ? 'پہلی بار کم از کم 500 کریڈٹس (500 روپے) خریدنا لازمی ہے۔ اس کے بعد آپ جتنے مرضی کریڈٹس لے سکیں گے۔'
                : 'First Purchase Rule: Minimum 500 Credits (Rs. 500) on your first order. After your first approved purchase, you can top up any amount you want.'}
            </span>
          )}
        </div>

        {/* Official Receiver Accounts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PAYMENT_ACCOUNTS.map((acc) => {
            const isSelected = method === acc.id;
            return (
              <div
                key={acc.id}
                onClick={() => setMethod(acc.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setMethod(acc.id);
                  }
                }}
                className={`p-5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-4 ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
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
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopyNumber(acc.accountNumber);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1026] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {copiedAccount === acc.accountNumber ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{isUr ? 'کاپی ہو گیا' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isUr ? 'نمبر کاپی' : 'Copy'}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Payment Submission Form */}
        <form onSubmit={handleSubmit} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {isUr
                ? `کریڈٹس کی تعداد منتخب کریں (کم از کم ${minCredits} کریڈٹس · 1 کریڈٹ = 1 روپیہ)`
                : `Select Credits Amount (Min ${minCredits} · 1 Credit = Rs. 1)`}
            </label>
            <div className="flex flex-wrap gap-2">
              {quickPresets.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCreditsInput(String(amt))}
                  className={`px-3.5 py-2 rounded-lg text-xs font-mono font-medium tabular-nums border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    parsedCredits === amt
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-500'
                  }`}
                >
                  {amt.toLocaleString()} cr (Rs. {amt.toLocaleString()})
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isUr ? 'پیمنٹ اکاؤنٹ' : 'Payment Method'}
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value === 'easypaisa' ? 'easypaisa' : 'jazzcash')}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3 py-2.5 text-sm"
              >
                <option value="jazzcash">JazzCash — Ahmad yar (03041200163)</option>
                <option value="easypaisa">Easypaisa — Muhammad Hasnain (03401166948)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isUr ? `کریڈٹس (کل رقم: Rs. ${amountPkr})` : `Credits (Total: Rs. ${amountPkr.toLocaleString()})`}
              </label>
              <input
                type="number"
                required
                min={minCredits}
                max={500000}
                step={1}
                value={creditsInput}
                onChange={(e) => setCreditsInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isUr ? 'آپ کا اکاؤنٹ نمبر (جس سے پیسے بھیجے)' : 'Your Sender Mobile Number'}
              </label>
              <input
                type="text"
                required
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value)}
                placeholder="03XXXXXXXXX"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {isUr ? 'ٹرانزیکشن آئی ڈی (TID / Trx ID)' : 'Transaction ID (TID)'}
              </label>
              <input
                type="text"
                required
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g. 0123456789"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={submitting || !validAmount}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {isUr
                  ? `درخواست جمع کرائیں (Rs. ${amountPkr})`
                  : `Submit Payment Proof (Rs. ${amountPkr.toLocaleString()})`}
              </span>
            </button>

            <a
              href={`https://wa.me/923427863892?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isUr ? 'واٹس ایپ پر اسکرین شاٹ بھیجیں (03427863892)' : 'Send Receipt on WhatsApp (03427863892)'}</span>
            </a>
          </div>
        </form>
      </div>

      {/* User's Payment Requests Ledger */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {isUr ? 'آپ کی پیمنٹ درخواستیں' : 'Your Credit Purchase Requests'}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {requests.length} {isUr ? 'درخواستیں' : 'total'}
          </span>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
          </div>
        ) : requests.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            {isUr
              ? 'ابھی تک کوئی پیمنٹ درخواست جمع نہیں کرائی گئی۔'
              : 'No payment requests submitted yet. Transfer Rs. 500 or more to JazzCash or Easypaisa above and submit your TID.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pe-4 font-medium">Method / Receiver</th>
                  <th className="py-2.5 px-4 font-medium">TID</th>
                  <th className="py-2.5 px-4 font-medium text-right">Credits (Rs.)</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 ps-4 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="py-3 pe-4">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {req.method === 'easypaisa' ? 'Easypaisa' : 'JazzCash'} · {req.accountTitle}
                      </div>
                      <div className="text-xs font-mono text-slate-500 tabular-nums">
                        From: {req.senderNumber}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {req.transactionId}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {req.creditsRequested.toLocaleString()} (Rs. {req.amountPkr.toLocaleString()})
                    </td>
                    <td className="py-3 px-4">
                      {req.status === 'approved' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approved</span>
                        </span>
                      ) : req.status === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 text-rose-500 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Rejected{req.adminNote ? `: ${req.adminNote}` : ''}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending Verification</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 ps-4 text-right font-mono tabular-nums text-xs text-slate-500">
                      {new Date(req.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
