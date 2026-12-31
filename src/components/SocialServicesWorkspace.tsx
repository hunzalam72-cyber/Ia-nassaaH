import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Heart,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PAYMENT_ACCOUNTS,
  SOCIAL_SERVICES_CATALOG,
  type Language,
  type PaymentMethod,
  type SocialOrder,
  type SocialPlatformId,
  type SocialServiceDef,
  type UserProfile,
} from '../types/hassan';

interface SocialServicesWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

const PLATFORMS: Array<{ id: 'all' | SocialPlatformId; en: string; ur: string; color: string }> = [
  { id: 'all', en: 'All Platforms', ur: 'تمام پلیٹ فارمز', color: 'from-indigo-500 to-cyan-500' },
  { id: 'youtube', en: 'YouTube', ur: 'یوٹیوب', color: 'from-red-600 to-rose-500' },
  { id: 'tiktok', en: 'TikTok', ur: 'ٹک ٹاک', color: 'from-slate-800 to-pink-600' },
  { id: 'instagram', en: 'Instagram', ur: 'انسٹاگرام', color: 'from-fuchsia-600 to-amber-500' },
  { id: 'facebook', en: 'Facebook', ur: 'فیس بک', color: 'from-blue-600 to-indigo-600' },
  { id: 'twitter', en: 'X (Twitter)', ur: 'X (ٹویٹر)', color: 'from-slate-700 to-slate-900' },
  { id: 'telegram', en: 'TG / WhatsApp', ur: 'ٹیلیگرام / واٹس ایپ', color: 'from-emerald-600 to-sky-500' },
];

const QTY_PRESETS = [100, 500, 1000, 2500, 5000, 10000];

function getCategoryIcon(category: SocialServiceDef['category']) {
  switch (category) {
    case 'subscribers':
    case 'followers':
      return <UserPlus className="w-4 h-4" />;
    case 'views':
      return <Eye className="w-4 h-4" />;
    case 'likes':
      return <Heart className="w-4 h-4" />;
    case 'comments':
      return <MessageSquare className="w-4 h-4" />;
    case 'shares':
      return <Share2 className="w-4 h-4" />;
    case 'watchtime':
      return <Play className="w-4 h-4" />;
  }
}

export const SocialServicesWorkspace: React.FC<SocialServicesWorkspaceProps> = ({
  language,
  user,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';

  const [view, setView] = useState<'services' | 'orders'>('services');
  const [platform, setPlatform] = useState<'all' | SocialPlatformId>('all');
  const [search, setSearch] = useState('');
  const [selectedService, setSelectedService] = useState<SocialServiceDef>(SOCIAL_SERVICES_CATALOG[0]);

  // Order form state
  const [targetLink, setTargetLink] = useState('');
  const [quantity, setQuantity] = useState<number>(1000);
  const [method, setMethod] = useState<PaymentMethod>('jazzcash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // User orders
  const [orders, setOrders] = useState<SocialOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    setLoadingOrders(true);
    try {
      const res = await apiRequest<{ orders: SocialOrder[] }>('/api/social-services/orders/mine');
      setOrders(res.orders || []);
    } catch {
      // silent
    } finally {
      setLoadingOrders(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadOrders();
    }
  }, [user, loadOrders]);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SOCIAL_SERVICES_CATALOG.filter((s) => {
      if (platform !== 'all' && s.platform !== platform) return false;
      if (!q) return true;
      return (
        s.nameEn.toLowerCase().includes(q) ||
        s.nameUr.toLowerCase().includes(q) ||
        s.platform.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [platform, search]);

  const handleSelectService = (svc: SocialServiceDef) => {
    setSelectedService(svc);
    setQuantity((curr) => Math.max(svc.minQty, Math.min(svc.maxQty, curr || svc.minQty)));
    setError(null);
    setSuccess(null);
  };

  const estimatedPricePkr = useMemo(() => {
    const clampedQty = Math.max(0, Number(quantity) || 0);
    return Math.max(50, Math.round((selectedService.pricePer1kPkr * clampedQty) / 1000));
  }, [quantity, selectedService.pricePer1kPkr]);

  const activeAccount = PAYMENT_ACCOUNTS.find((a) => a.id === method) || PAYMENT_ACCOUNTS[0];

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSuccess(null);

    if (!targetLink.trim().startsWith('http://') && !targetLink.trim().startsWith('https://')) {
      setError(
        isUr
          ? 'براہِ کرم مکمل لنک لکھیں جو https:// سے شروع ہو۔'
          : 'Please enter a valid link starting with https:// or http://'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ order: SocialOrder }>('/api/social-services/orders', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: selectedService.id,
          targetLink: targetLink.trim(),
          quantity,
          method,
          senderNumber: senderNumber.trim(),
          transactionId: transactionId.trim(),
        }),
      });
      setOrders((prev) => [res.order, ...prev]);
      setTargetLink('');
      setSenderNumber('');
      setTransactionId('');
      setSuccess(
        isUr
          ? 'آپ کا آرڈر کامیابی سے جمع ہو گیا! ایڈمن کی تصدیق کے بعد کام شروع ہو جائے گا۔'
          : 'Order submitted successfully! Admin will verify your payment and start the campaign.'
      );
      setView('orders');
    } catch (err) {
      setError(err instanceof Error ? err.message : isUr ? 'آرڈر جمع نہ ہو سکا۔' : 'Could not submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'pending' || o.status === 'in_progress').length;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#050816] text-slate-900 dark:text-white">
      <div className="max-w-6xl mx-auto p-3 sm:p-6 space-y-5">
        {/* Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-purple-600 to-rose-600 p-5 sm:p-6 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>
                  {isUr ? 'ایڈمن سے تصدیق شدہ سوشل میڈیا سروسز' : 'Admin-Verified Social Growth Panel'}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {isUr
                  ? 'یوٹیوب، ٹک ٹاک، انسٹاگرام، فیس بک اور ہر پلیٹ فارم کی گروتھ سروسز'
                  : 'YouTube, TikTok, Instagram, Facebook, X & Telegram Growth Orders'}
              </h1>
              <p className="text-xs sm:text-sm text-white/90">
                {isUr
                  ? 'سبسکرائبرز، فالوورز، ویوز، لائکس، کمنٹس، شیئرز اور واچ ٹائم کے پیکجز منتخب کریں اور جاز کیش / ایزی پیسہ سے آرڈر کریں۔'
                  : 'Pick any service package below, enter your channel/video link & quantity, and submit your order via JazzCash or Easypaisa.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setView('services')}
                className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition ${
                  view === 'services'
                    ? 'bg-white text-indigo-700 shadow'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 inline mr-1" />
                {isUr ? `سروسز (${SOCIAL_SERVICES_CATALOG.length})` : `Services (${SOCIAL_SERVICES_CATALOG.length})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('orders');
                  if (user) void loadOrders();
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition ${
                  view === 'orders'
                    ? 'bg-white text-indigo-700 shadow'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 inline mr-1" />
                {isUr ? `میرے آرڈرز (${orders.length})` : `My Orders (${orders.length})`}
                {pendingCount > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px]">
                    {pendingCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Status alerts */}
        {success && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {view === 'services' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: Platform Filter + Services Grid */}
            <div className="lg:col-span-7 space-y-4">
              {/* Platform Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {PLATFORMS.map((p) => {
                  const active = platform === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlatform(p.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
                        active
                          ? `bg-gradient-to-r ${p.color} text-white shadow`
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isUr ? p.ur : p.en}
                    </button>
                  );
                })}
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    isUr
                      ? 'سروس تلاش کریں (YouTube, TikTok, سبسکرائبرز، ویوز، لائک...)'
                      : 'Search services (YouTube, TikTok, likes, views, followers...)'
                  }
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] pl-10 pr-4 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              {/* Service Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredServices.map((svc) => {
                  const isSel = selectedService.id === svc.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => handleSelectService(svc)}
                      className={`text-left rounded-2xl p-3.5 border transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                        isSel
                          ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/30 shadow-md'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] hover:border-indigo-400/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {getCategoryIcon(svc.category)}
                          <span>{svc.platform}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                          Rs. {svc.pricePer1kPkr.toLocaleString()} / 1K
                        </span>
                      </div>

                      <div>
                        <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                          {isUr ? svc.nameUr : svc.nameEn}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {isUr ? svc.speedUr : svc.speedEn} • {isUr ? svc.qualityUr : svc.qualityEn}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-500 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                        <span>
                          Min {svc.minQty.toLocaleString()} • Max {svc.maxQty.toLocaleString()}
                        </span>
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          {isSel ? (isUr ? 'منتخب شدہ ✓' : 'Selected ✓') : isUr ? 'منتخب کریں' : 'Select'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: Sticky Order Form */}
            <form
              onSubmit={(e) => void handleSubmitOrder(e)}
              className="lg:col-span-5 lg:sticky lg:top-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-5 shadow-xl space-y-4"
            >
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {selectedService.platform} • {isUr ? 'نیا آرڈر فارم' : 'Place Order'}
                </span>
                <h2 className="font-extrabold text-base text-slate-900 dark:text-white">
                  {isUr ? selectedService.nameUr : selectedService.nameEn}
                </h2>
                <p className="text-xs text-slate-500">
                  Rs. {selectedService.pricePer1kPkr.toLocaleString()} per 1,000 •{' '}
                  {isUr ? selectedService.speedUr : selectedService.speedEn}
                </p>
              </div>

              {/* Target Link */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isUr ? 'چینل / ویڈیو / پروفائل لنک' : 'Target Channel / Video / Profile Link'}
                </label>
                <input
                  type="url"
                  required
                  value={targetLink}
                  onChange={(e) => setTargetLink(e.target.value)}
                  placeholder={selectedService.linkHint}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060918] px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              {/* Quantity */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isUr
                    ? `تعداد (${selectedService.minQty.toLocaleString()} – ${selectedService.maxQty.toLocaleString()})`
                    : `Quantity (${selectedService.minQty.toLocaleString()} – ${selectedService.maxQty.toLocaleString()})`}
                </label>
                <input
                  type="number"
                  required
                  min={selectedService.minQty}
                  max={selectedService.maxQty}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-sm font-mono outline-none focus:border-indigo-500"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QTY_PRESETS.filter(
                    (q) => q >= selectedService.minQty && q <= selectedService.maxQty
                  ).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuantity(q)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                        quantity === q
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {q.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Total Price */}
              <div className="rounded-2xl bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-500/30 p-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isUr ? 'کل ادائیگی (PKR)' : 'Total Payable (PKR)'}
                </span>
                <span className="text-xl font-extrabold font-mono text-indigo-600 dark:text-indigo-400">
                  Rs. {estimatedPricePkr.toLocaleString()}
                </span>
              </div>

              {/* JazzCash / Easypaisa */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isUr ? 'ادائیگی کا طریقہ (جاز کیش / ایزی پیسہ)' : 'Payment Method'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setMethod(acc.id)}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        method === acc.id
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900'
                      }`}
                    >
                      {isUr ? acc.providerNameUr : acc.providerName}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl bg-slate-100 dark:bg-[#060918] border border-slate-200 dark:border-slate-800 p-3 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {activeAccount.accountTitle}
                    </div>
                    <div className="font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                      {activeAccount.accountNumber}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeAccount.accountNumber, activeAccount.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === activeAccount.id ? (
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder={isUr ? 'بھیجنے والا نمبر (0300...)' : 'Sender No (0300...)'}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-xs font-mono outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  required
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder={isUr ? 'ٹرانزیکشن آئی ڈی (TID)' : 'Transaction ID (TID)'}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-xs font-mono outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-extrabold text-sm shadow-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>
                  {!user
                    ? isUr
                      ? 'آرڈر کے لیے سائن ان کریں'
                      : 'Sign In to Place Order'
                    : isUr
                      ? `آرڈر جمع کریں • Rs. ${estimatedPricePkr.toLocaleString()}`
                      : `Submit Order • Rs. ${estimatedPricePkr.toLocaleString()}`}
                </span>
              </button>

              <p className="text-[11px] text-slate-500 text-center">
                {isUr
                  ? 'تمام آرڈرز ایڈمن کی ادائیگی تصدیق کے بعد حقیقی پروموشن کیمپین سے چلائے جاتے ہیں۔'
                  : 'All orders are manually verified by admin before campaign delivery begins.'}
              </p>
            </form>
          </div>
        ) : (
          /* MY ORDERS VIEW */
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base">
                {isUr ? 'میرے سوشل میڈیا آرڈرز' : 'My Social Service Orders'}
              </h2>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
                <span>{isUr ? 'ریفریش' : 'Refresh'}</span>
              </button>
            </div>

            {!user ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-slate-500">
                  {isUr ? 'اپنے آرڈرز دیکھنے کے لیے پہلے سائن ان کریں۔' : 'Sign in to view your order history.'}
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  {isUr ? 'سائن ان' : 'Sign In'}
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {isUr ? 'ابھی تک کوئی آرڈر نہیں دیا گیا۔' : 'No social service orders submitted yet.'}
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => {
                  const pct =
                    ord.quantity > 0 ? Math.min(100, Math.round((ord.deliveredCount / ord.quantity) * 100)) : 0;
                  return (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D132D] p-4 space-y-2.5 text-xs sm:text-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {ord.serviceName} ({ord.platform.toUpperCase()})
                          </div>
                          <div className="text-xs text-slate-500 break-all mt-0.5">{ord.targetLink}</div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                            ord.status === 'completed'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : ord.status === 'in_progress'
                                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                : ord.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {ord.status === 'completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : ord.status === 'rejected' ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {ord.status === 'completed'
                              ? isUr
                                ? 'مکمل'
                                : 'Completed'
                              : ord.status === 'in_progress'
                                ? isUr
                                  ? 'جاری ہے'
                                  : 'In Progress'
                                : ord.status === 'rejected'
                                  ? isUr
                                    ? 'مسترد'
                                    : 'Rejected'
                                  : isUr
                                    ? 'زیرِ تصدیق'
                                    : 'Pending'}
                          </span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <div>
                          <span className="text-slate-400">{isUr ? 'تعداد:' : 'Qty:'}</span>{' '}
                          <strong className="font-mono">{ord.quantity.toLocaleString()}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">{isUr ? 'رقم:' : 'Price:'}</span>{' '}
                          <strong className="font-mono">Rs. {ord.amountPkr.toLocaleString()}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">{isUr ? 'مکمل:' : 'Delivered:'}</span>{' '}
                          <strong className="font-mono">{ord.deliveredCount.toLocaleString()}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400">TID:</span>{' '}
                          <strong className="font-mono">{ord.transactionId}</strong>
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            ord.status === 'completed'
                              ? 'bg-emerald-500'
                              : ord.status === 'rejected'
                                ? 'bg-rose-500'
                                : 'bg-indigo-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {ord.adminNote && (
                        <div className="text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 rounded-xl px-3 py-1.5">
                          <strong>{isUr ? 'ایڈمن نوٹ:' : 'Admin Note:'}</strong> {ord.adminNote}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
