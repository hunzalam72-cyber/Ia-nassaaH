import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  MapPin,
  Package,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_CITIES,
  MARKETPLACE_CONDITIONS,
  type Language,
  type MarketplaceCategory,
  type MarketplaceCondition,
  type MarketplaceListing,
  type MarketplaceOrder,
  type MarketplacePaymentMethod,
  type UserProfile,
} from '../types/hassan';

interface MarketplaceWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

type ActiveTab = 'browse' | 'sell' | 'manage';

function categoryLabel(id: MarketplaceCategory, isUr: boolean): string {
  const found = MARKETPLACE_CATEGORIES.find((c) => c.id === id);
  return found ? (isUr ? found.ur : found.en) : id;
}

function conditionLabel(id: MarketplaceCondition, isUr: boolean): string {
  const found = MARKETPLACE_CONDITIONS.find((c) => c.id === id);
  return found ? (isUr ? found.ur : found.en) : id;
}

function paymentLabel(method: MarketplacePaymentMethod, isUr: boolean): string {
  if (method === 'jazzcash') return isUr ? 'جاز کیش' : 'JazzCash';
  if (method === 'easypaisa') return isUr ? 'ایزی پیسہ' : 'Easypaisa';
  return isUr ? 'کیش آن ڈیلیوری (COD)' : 'Cash on Delivery (COD)';
}

function orderStatusLabel(status: MarketplaceOrder['status'], isUr: boolean): string {
  switch (status) {
    case 'confirmed':
      return isUr ? 'تصدیق شدہ' : 'Confirmed';
    case 'shipped':
      return isUr ? 'بھیج دیا گیا' : 'Shipped';
    case 'delivered':
      return isUr ? 'مکمل / پہنچ گیا' : 'Delivered';
    case 'cancelled':
      return isUr ? 'منسوخ' : 'Cancelled';
    default:
      return isUr ? 'نیا / زیرِ تصدیق' : 'Pending';
  }
}

function orderProgressPct(status: MarketplaceOrder['status']): number {
  switch (status) {
    case 'pending':
      return 25;
    case 'confirmed':
      return 50;
    case 'shipped':
      return 80;
    case 'delivered':
      return 100;
    case 'cancelled':
      return 100;
  }
}

function buildSafeWhatsAppUrl(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const intl = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = dataUrl;
  });

  const maxSide = 900;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxSide || height > maxSide) {
    const scale = maxSide / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing unavailable');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.78);
}

const ProductPhoto: React.FC<{
  src?: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-full object-cover' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-600 p-4 text-center">
        <Package className="w-8 h-8 mb-1.5 stroke-[1.5]" />
        <span className="text-[11px] font-medium line-clamp-1 max-w-full">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const MarketplaceWorkspace: React.FC<MarketplaceWorkspaceProps> = ({
  language,
  user,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';

  const [tab, setTab] = useState<ActiveTab>('browse');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Browse state
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [loadingBrowse, setLoadingBrowse] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | MarketplaceCategory>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');
  const [searchQuery, setSearchQuery] = useState('');

  // Detail & Checkout modal state
  const [selectedItem, setSelectedItem] = useState<MarketplaceListing | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [buyQty, setBuyQty] = useState(1);
  const [buyMethod, setBuyMethod] = useState<MarketplacePaymentMethod>('cod');
  const [buyerName, setBuyerName] = useState(user?.name || '');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('Lahore');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [buyTid, setBuyTid] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<MarketplaceOrder | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sell form state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sellTitle, setSellTitle] = useState('');
  const [sellDesc, setSellDesc] = useState('');
  const [sellCategory, setSellCategory] = useState<MarketplaceCategory>('mobiles');
  const [sellCondition, setSellCondition] = useState<MarketplaceCondition>('new');
  const [sellPrice, setSellPrice] = useState('');
  const [sellStock, setSellStock] = useState('1');
  const [sellCity, setSellCity] = useState('Lahore');
  const [sellPhone, setSellPhone] = useState('');
  const [sellMethods, setSellMethods] = useState<MarketplacePaymentMethod[]>(['cod', 'jazzcash']);
  const [sellAccTitle, setSellAccTitle] = useState('');
  const [sellAccNumber, setSellAccNumber] = useState('');
  const [sellImages, setSellImages] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // My Shop & Orders state
  const [myListings, setMyListings] = useState<MarketplaceListing[]>([]);
  const [myPurchases, setMyPurchases] = useState<MarketplaceOrder[]>([]);
  const [mySales, setMySales] = useState<MarketplaceOrder[]>([]);
  const [loadingMine, setLoadingMine] = useState(false);
  const [manageSection, setManageSection] = useState<'sales' | 'listings' | 'purchases'>('sales');
  const [editPriceMap, setEditPriceMap] = useState<Record<string, string>>({});
  const [editStockMap, setEditStockMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user?.name && !buyerName) {
      setBuyerName(user.name);
    }
  }, [user?.name, buyerName]);

  const loadListings = useCallback(async () => {
    setLoadingBrowse(true);
    try {
      const params = new URLSearchParams();
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (cityFilter !== 'all') params.set('city', cityFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (sortBy !== 'newest') params.set('sort', sortBy);
      const res = await apiRequest<{ listings: MarketplaceListing[] }>(
        `/api/marketplace/listings?${params.toString()}`
      );
      setListings(res.listings || []);
    } catch {
      setListings([]);
    } finally {
      setLoadingBrowse(false);
    }
  }, [categoryFilter, cityFilter, searchQuery, sortBy]);

  const loadMine = useCallback(async () => {
    if (!user) return;
    setLoadingMine(true);
    try {
      const res = await apiRequest<{
        listings: MarketplaceListing[];
        purchases: MarketplaceOrder[];
        sales: MarketplaceOrder[];
      }>('/api/marketplace/mine');
      setMyListings(res.listings || []);
      setMyPurchases(res.purchases || []);
      setMySales(res.sales || []);
      const pMap: Record<string, string> = {};
      const sMap: Record<string, string> = {};
      for (const l of res.listings || []) {
        pMap[l.id] = String(l.pricePkr);
        sMap[l.id] = String(l.stock);
      }
      setEditPriceMap(pMap);
      setEditStockMap(sMap);
    } catch {
      // ignore
    } finally {
      setLoadingMine(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadListings();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadListings]);

  useEffect(() => {
    if (user) {
      void loadMine();
    } else {
      setMyListings([]);
      setMyPurchases([]);
      setMySales([]);
    }
  }, [user, loadMine]);

  const openListingDetail = (item: MarketplaceListing) => {
    setSelectedItem(item);
    setActiveImageIdx(0);
    setBuyQty(1);
    setBuyMethod(item.acceptedMethods[0] || 'cod');
    setBuyTid('');
    setBuyerNote('');
    setConfirmedOrder(null);
    setNotice(null);
    apiRequest<{ listing: MarketplaceListing }>(`/api/marketplace/listings/${item.id}`)
      .then((res) => {
        if (res.listing) {
          setSelectedItem(res.listing);
          setListings((prev) => prev.map((x) => (x.id === res.listing.id ? res.listing : x)));
        }
      })
      .catch(() => {});
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  };

  const handlePickPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 4 - sellImages.length));
    e.target.value = '';
    if (files.length === 0) return;
    setUploadingImages(true);
    setNotice(null);
    try {
      const next: string[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressImageToDataUrl(file);
        next.push(compressed);
      }
      setSellImages((prev) => [...prev, ...next].slice(0, 4));
    } catch {
      setNotice({
        kind: 'error',
        text: isUr ? 'تصویر لوڈ کرنے میں مسئلہ آیا۔ کوئی دوسری JPG یا PNG تصویر منتخب کریں۔' : 'Could not load image. Please pick a JPG, PNG, or WebP photo.',
      });
    } finally {
      setUploadingImages(false);
    }
  };

  const toggleSellMethod = (method: MarketplacePaymentMethod) => {
    setSellMethods((prev) => {
      if (prev.includes(method)) {
        const filtered = prev.filter((m) => m !== method);
        return filtered.length > 0 ? filtered : ['cod'];
      }
      return [...prev, method];
    });
  };

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setNotice(null);
    setPublishing(true);
    try {
      const res = await apiRequest<{ listing: MarketplaceListing }>('/api/marketplace/listings', {
        method: 'POST',
        body: JSON.stringify({
          title: sellTitle.trim(),
          description: sellDesc.trim(),
          category: sellCategory,
          condition: sellCondition,
          pricePkr: Number(sellPrice),
          stock: Number(sellStock),
          city: sellCity,
          sellerPhone: sellPhone.trim(),
          acceptedMethods: sellMethods,
          paymentAccountTitle: sellAccTitle.trim(),
          paymentAccountNumber: sellAccNumber.trim(),
          images: sellImages,
        }),
      });
      setListings((prev) => [res.listing, ...prev]);
      setMyListings((prev) => [res.listing, ...prev]);
      setSellTitle('');
      setSellDesc('');
      setSellPrice('');
      setSellStock('1');
      setSellPhone('');
      setSellAccTitle('');
      setSellAccNumber('');
      setSellImages([]);
      setNotice({
        kind: 'success',
        text: isUr ? 'آپ کی چیز کامیابی سے مارکیٹ پلیس پر لگ گئی ہے!' : 'Your item is now live on the Marketplace.',
      });
      setTab('browse');
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : isUr ? 'چیز پوسٹ نہ ہو سکی۔' : 'Could not publish item.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setNotice(null);
    setPlacingOrder(true);
    try {
      const res = await apiRequest<{ order: MarketplaceOrder }>('/api/marketplace/orders', {
        method: 'POST',
        body: JSON.stringify({
          listingId: selectedItem.id,
          quantity: buyQty,
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
          deliveryCity: deliveryCity.trim(),
          deliveryAddress: deliveryAddress.trim(),
          paymentMethod: buyMethod,
          transactionId: buyMethod === 'cod' ? null : buyTid.trim(),
          buyerNote: buyerNote.trim() || null,
        }),
      });
      setConfirmedOrder(res.order);
      setMyPurchases((prev) => [res.order, ...prev]);
      void loadListings();
      void loadMine();
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : isUr ? 'آرڈر مکمل نہ ہو سکا۔' : 'Could not place order.',
      });
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleUpdateListingQuick = async (
    id: string,
    updates: { status?: MarketplaceListing['status']; pricePkr?: number; stock?: number }
  ) => {
    setNotice(null);
    try {
      const res = await apiRequest<{ listing: MarketplaceListing }>(`/api/marketplace/listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setMyListings((prev) => prev.map((l) => (l.id === id ? res.listing : l)));
      void loadListings();
      setNotice({ kind: 'success', text: isUr ? 'تفصیل اپڈیٹ ہو گئی۔' : 'Listing updated.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleDeleteListing = async (id: string) => {
    setNotice(null);
    try {
      await apiRequest(`/api/marketplace/listings/${id}`, { method: 'DELETE' });
      setMyListings((prev) => prev.filter((l) => l.id !== id));
      setListings((prev) => prev.filter((l) => l.id !== id));
      setNotice({ kind: 'success', text: isUr ? 'چیز ہٹا دی گئی۔' : 'Listing deleted.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: MarketplaceOrder['status']) => {
    setNotice(null);
    try {
      const res = await apiRequest<{ order: MarketplaceOrder }>(`/api/marketplace/orders/${orderId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setMySales((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setMyPurchases((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      void loadListings();
      setNotice({
        kind: 'success',
        text: isUr ? `آرڈر اسٹیٹس اپڈیٹ ہو گیا: ${orderStatusLabel(status, true)}` : `Order marked as ${orderStatusLabel(status, false)}.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Could not update order.' });
    }
  };

  const pendingSalesCount = useMemo(
    () => mySales.filter((o) => o.status === 'pending' || o.status === 'confirmed').length,
    [mySales]
  );

  const previewPrice = Number(sellPrice) > 0 ? Number(sellPrice) : 0;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#050816] text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Clean Editorial Header & Primary Navigation */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{isUr ? 'کمیونٹی مارکیٹ پلیس' : 'Community Marketplace'}</span>
              <span aria-hidden="true">·</span>
              <span>{isUr ? 'کیش آن ڈیلیوری، جاز کیش اور ایزی پیسہ' : 'COD, JazzCash & Easypaisa'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {isUr ? 'چیزیں خریدیں اور بیچیں' : 'Buy & Sell Marketplace'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isUr
                ? 'اپنی نئی یا استعمال شدہ چیزیں تصویروں اور قیمت کے ساتھ بیچیں، یا دوسرے سیلرز سے سیدھا آرڈر کریں۔'
                : 'List new or used products with photos and PKR pricing, or order directly from verified account holders.'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 shrink-0 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setTab('browse');
                setNotice(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                tab === 'browse'
                  ? 'bg-white dark:bg-[#0B1026] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{isUr ? `خریدیں (${listings.length})` : `Buy (${listings.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('sell');
                setNotice(null);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                tab === 'sell'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isUr ? 'چیز بیچیں' : 'Sell Item'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('manage');
                setNotice(null);
                if (user) void loadMine();
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                tab === 'manage'
                  ? 'bg-white dark:bg-[#0B1026] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>
                {isUr ? 'میری دکان' : 'My Shop'}
                {pendingSalesCount > 0 ? ` (${pendingSalesCount})` : ''}
              </span>
            </button>
          </div>
        </header>

        {/* Inline Notice */}
        {notice && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              notice.kind === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {notice.kind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="p-1 text-current opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ==================== TAB 1: BROWSE & BUY ==================== */}
        {tab === 'browse' && (
          <div className="space-y-6">
            {/* Search & Filters */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      isUr ? 'موبائل، لیپ ٹاپ، بائیک، کپڑے یا شہر تلاش کریں...' : 'Search mobiles, laptops, bikes, fashion, or city...'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] pl-10 pr-4 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="md:col-span-3">
                  <select
                    value={cityFilter}
                    onChange={(e) => setCityFilter(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="all">{isUr ? 'تمام شہر' : 'All Cities'}</option>
                    {MARKETPLACE_CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as 'newest' | 'price_asc' | 'price_desc')}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="newest">{isUr ? 'تازہ ترین' : 'Newest First'}</option>
                    <option value="price_asc">{isUr ? 'کم قیمت پہلے' : 'Price: Low to High'}</option>
                    <option value="price_desc">{isUr ? 'زیادہ قیمت پہلے' : 'Price: High to Low'}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadListings()}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    title={isUr ? 'ریفریش' : 'Refresh'}
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingBrowse ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Interactive Category Filter Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    categoryFilter === 'all'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-white dark:bg-[#0B1026] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isUr ? 'سب' : 'All'}
                </button>
                {MARKETPLACE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      categoryFilter === cat.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'bg-white dark:bg-[#0B1026] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isUr ? cat.ur : cat.en}
                  </button>
                ))}
              </div>
            </div>

            {/* Product Grid */}
            {loadingBrowse ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] overflow-hidden animate-pulse"
                  >
                    <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-5 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                    </div>
                  </div>
                ))}
              </div>
            ) : listings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-10 text-center space-y-4">
                <Store className="w-10 h-10 mx-auto text-slate-400 stroke-[1.5]" />
                <div className="space-y-1 max-w-md mx-auto">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {isUr ? 'ابھی کوئی چیز موجود نہیں' : 'No listings found yet'}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {searchQuery || categoryFilter !== 'all' || cityFilter !== 'all'
                      ? isUr
                        ? 'دوسرے فلٹرز آزمائیں یا اپنی چیز بیچنے کے لیے لگائیں۔'
                        : 'Try clearing your filters or be the first to post an item in this category.'
                      : isUr
                        ? 'پہلے سیلر بنیں! اپنی چیز تصویر اور قیمت کے ساتھ ابھی مارکیٹ پلیس پر لگائیں۔'
                        : 'Be the first seller. Post your first item with photos, price, and delivery options.'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3">
                  {(searchQuery || categoryFilter !== 'all' || cityFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('all');
                        setCityFilter('all');
                      }}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
                    >
                      {isUr ? 'فلٹر صاف کریں' : 'Clear Filters'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab('sell')}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isUr ? 'پہلی چیز بیچنے کے لیے لگائیں' : 'Post First Item'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {listings.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openListingDetail(item)}
                    className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 flex flex-col cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-900 overflow-hidden">
                      <ProductPhoto
                        src={item.images[0]}
                        alt={item.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          <span>{categoryLabel(item.category, isUr)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{conditionLabel(item.condition, isUr)}</span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                          {item.title}
                        </h3>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-end justify-between gap-2">
                        <div>
                          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                            Rs. {item.pricePkr.toLocaleString()}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            <span className="truncate">{item.city}</span>
                          </div>
                        </div>
                        <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap shrink-0">
                          {item.stock > 0
                            ? isUr
                              ? `${item.stock} دستیاب`
                              : `${item.stock} in stock`
                            : isUr
                              ? 'فروخت ہو گیا'
                              : 'Sold out'}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: SELL ITEM ==================== */}
        {tab === 'sell' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handlePublishListing(e)}
              className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-5 sm:p-6 space-y-5"
            >
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {isUr ? 'بیچنے کے لیے نئی چیز لگائیں' : 'List an Item for Sale'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  {isUr
                    ? 'صاف تصویریں اور درست قیمت شامل کریں تاکہ خریدار آسانی سے آرڈر کر سکیں۔'
                    : 'Add clear photos, honest condition, and PKR pricing so buyers can order with confidence.'}
                </p>
              </div>

              {/* Photo Upload */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isUr ? 'تصویریں (زیادہ سے زیادہ 4)' : 'Product Photos (Up to 4)'}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => void handlePickPhotos(e)}
                  className="hidden"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {sellImages.map((img, idx) => (
                    <div
                      key={`${idx}-${img.slice(-12)}`}
                      className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
                    >
                      <img src={img} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setSellImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {sellImages.length < 4 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImages}
                      className="aspect-[4/3] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 flex flex-col items-center justify-center gap-1 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-colors"
                    >
                      {uploadingImages ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-5 h-5" />
                      )}
                      <span className="text-xs font-medium">
                        {isUr ? 'تصویر شامل کریں' : 'Add Photo'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isUr ? 'چیز کا نام / عنوان' : 'Item Title'}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={100}
                  value={sellTitle}
                  onChange={(e) => setSellTitle(e.target.value)}
                  placeholder={isUr ? 'مثلاً: iPhone 13 Pro 256GB صاف حالت' : 'e.g. iPhone 13 Pro 256GB PTA Approved'}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUr ? 'کیٹیگری' : 'Category'}
                  </label>
                  <select
                    value={sellCategory}
                    onChange={(e) => setSellCategory(e.target.value as MarketplaceCategory)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    {MARKETPLACE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isUr ? c.ur : c.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUr ? 'حالت' : 'Condition'}
                  </label>
                  <select
                    value={sellCondition}
                    onChange={(e) => setSellCondition(e.target.value as MarketplaceCondition)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    {MARKETPLACE_CONDITIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isUr ? c.ur : c.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUr ? 'قیمت (PKR روپے)' : 'Price (PKR)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100000000}
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    placeholder="5000"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm font-mono tabular-nums outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUr ? 'موجود تعداد (اسٹاک)' : 'Quantity in Stock'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={10000}
                    value={sellStock}
                    onChange={(e) => setSellStock(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm font-mono tabular-nums outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUr ? 'شہر' : 'City / Location'}
                  </label>
                  <select
                    value={sellCity}
                    onChange={(e) => setSellCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    {MARKETPLACE_CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isUr ? 'رابطہ / واٹس ایپ نمبر (اختیاری)' : 'Phone / WhatsApp (Optional)'}
                  </label>
                  <input
                    type="tel"
                    value={sellPhone}
                    onChange={(e) => setSellPhone(e.target.value)}
                    placeholder="03001234567"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm font-mono outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Payment Options Accepted */}
              <div className="space-y-3 pt-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isUr ? 'آپ کون سی ادائیگی قبول کرتے ہیں؟' : 'Accepted Payment Methods'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['cod', 'jazzcash', 'easypaisa'] as MarketplacePaymentMethod[]).map((m) => {
                    const checked = sellMethods.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleSellMethod(m)}
                        className={`px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          checked
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {paymentLabel(m, isUr)}
                      </button>
                    );
                  })}
                </div>

                {(sellMethods.includes('jazzcash') || sellMethods.includes('easypaisa')) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <input
                      type="text"
                      value={sellAccTitle}
                      onChange={(e) => setSellAccTitle(e.target.value)}
                      placeholder={isUr ? 'اکاؤنٹ ہولڈر کا نام' : 'Account Title (e.g. Ali Hassan)'}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      required
                      value={sellAccNumber}
                      onChange={(e) => setSellAccNumber(e.target.value)}
                      placeholder={isUr ? 'جاز کیش / ایزی پیسہ نمبر' : 'JazzCash / Easypaisa Number'}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2 text-sm font-mono outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isUr ? 'مکمل تفصیل' : 'Description'}
                </label>
                <textarea
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  value={sellDesc}
                  onChange={(e) => setSellDesc(e.target.value)}
                  placeholder={
                    isUr
                      ? 'چیز کی حالت، وارنٹی، ڈلیوری اور دیگر اہم باتیں لکھیں...'
                      : 'Describe condition, warranty, included accessories, and delivery terms...'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={publishing}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Store className="w-4 h-4" />}
                <span>
                  {!user
                    ? isUr
                      ? 'چیز پوسٹ کرنے کے لیے سائن ان کریں'
                      : 'Sign In to Publish Item'
                    : isUr
                      ? 'مارکیٹ پلیس پر پوسٹ کریں'
                      : 'Publish Listing'}
                </span>
              </button>
            </form>

            {/* Live Card Preview */}
            <aside className="lg:col-span-4 space-y-3 lg:sticky lg:top-6">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {isUr ? 'خریدار کو یوں نظر آئے گا' : 'Buyer Card Preview'}
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] overflow-hidden">
                <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-900 overflow-hidden">
                  <ProductPhoto
                    src={sellImages[0]}
                    alt={sellTitle || (isUr ? 'آپ کی چیز کی تصویر' : 'Your Item Photo')}
                  />
                </div>
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span>{categoryLabel(sellCategory, isUr)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{conditionLabel(sellCondition, isUr)}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white line-clamp-2">
                    {sellTitle.trim() || (isUr ? 'آپ کی چیز کا عنوان یہاں آئے گا' : 'Your item title appears here')}
                  </h3>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between">
                    <div>
                      <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        Rs. {previewPrice.toLocaleString()}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        <span>{sellCity}</span>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      {Math.max(1, Number(sellStock) || 1)} {isUr ? 'دستیاب' : 'in stock'}
                    </span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* ==================== TAB 3: MY SHOP & ORDERS ==================== */}
        {tab === 'manage' && (
          <div className="space-y-5">
            {!user ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-10 text-center space-y-3">
                <Store className="w-9 h-9 mx-auto text-slate-400 stroke-[1.5]" />
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {isUr
                    ? 'اپنی پوسٹ کی ہوئی چیزیں اور آرڈرز دیکھنے کے لیے سائن ان کریں۔'
                    : 'Sign in to manage your listings, incoming sales orders, and purchases.'}
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer"
                >
                  {isUr ? 'سائن ان' : 'Sign In'}
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setManageSection('sales')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                        manageSection === 'sales'
                          ? 'bg-white dark:bg-[#0B1026] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {isUr ? `آنے والے آرڈرز (${mySales.length})` : `Orders Received (${mySales.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setManageSection('listings')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                        manageSection === 'listings'
                          ? 'bg-white dark:bg-[#0B1026] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {isUr ? `میری چیزیں (${myListings.length})` : `My Listings (${myListings.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setManageSection('purchases')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                        manageSection === 'purchases'
                          ? 'bg-white dark:bg-[#0B1026] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {isUr ? `میری خریداری (${myPurchases.length})` : `My Purchases (${myPurchases.length})`}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadMine()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingMine ? 'animate-spin' : ''}`} />
                    <span>{isUr ? 'ریفریش' : 'Refresh'}</span>
                  </button>
                </div>

                {/* Incoming Sales (Seller View) */}
                {manageSection === 'sales' && (
                  <div className="space-y-3">
                    {mySales.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-8 text-center text-sm text-slate-500">
                        {isUr ? 'ابھی تک آپ کی کسی چیز پر آرڈر نہیں آیا۔' : 'No buyer orders received yet.'}
                      </div>
                    ) : (
                      mySales.map((ord) => (
                        <div
                          key={ord.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-4 sm:p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              <h3 className="font-semibold text-base text-slate-900 dark:text-white">
                                {ord.listingTitle}
                              </h3>
                              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span>{isUr ? `تعداد: ${ord.quantity}` : `Qty: ${ord.quantity}`}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                  Rs. {ord.totalPkr.toLocaleString()}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{paymentLabel(ord.paymentMethod, isUr)}</span>
                                {ord.transactionId && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">TID: {ord.transactionId}</span>
                                  </>
                                )}
                              </div>
                            </div>
                            <span
                              className={`text-xs font-semibold ${
                                ord.status === 'delivered'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : ord.status === 'cancelled'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-indigo-600 dark:text-indigo-400'
                              }`}
                            >
                              {orderStatusLabel(ord.status, isUr)}
                            </span>
                          </div>

                          <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-0.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <div>
                              <strong>{ord.buyerName}</strong> · <span className="font-mono">{ord.buyerPhone}</span>
                            </div>
                            <div>
                              {ord.deliveryAddress}, {ord.deliveryCity}
                            </div>
                            {ord.buyerNote && (
                              <div className="text-xs text-slate-500">
                                {isUr ? 'نوٹ:' : 'Note:'} {ord.buyerNote}
                              </div>
                            )}
                          </div>

                          {ord.status !== 'delivered' && ord.status !== 'cancelled' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {ord.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateOrderStatus(ord.id, 'confirmed')}
                                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                                >
                                  {isUr ? 'آرڈر کنفرم کریں' : 'Confirm Order'}
                                </button>
                              )}
                              {(ord.status === 'pending' || ord.status === 'confirmed') && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateOrderStatus(ord.id, 'shipped')}
                                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  <span>{isUr ? 'بھیج دیا گیا' : 'Mark Shipped'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleUpdateOrderStatus(ord.id, 'delivered')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                {isUr ? 'پہنچ گیا (مکمل)' : 'Mark Delivered'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUpdateOrderStatus(ord.id, 'cancelled')}
                                className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
                              >
                                {isUr ? 'منسوخ کریں' : 'Cancel'}
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* My Listings */}
                {manageSection === 'listings' && (
                  <div className="space-y-3">
                    {myListings.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-8 text-center space-y-3">
                        <p className="text-sm text-slate-500">
                          {isUr ? 'آپ نے ابھی کوئی چیز بیچنے کے لیے نہیں لگائی۔' : 'You have not posted any items yet.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('sell')}
                          className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                        >
                          {isUr ? 'چیز بیچیں' : 'Sell an Item'}
                        </button>
                      </div>
                    ) : (
                      myListings.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-4 flex flex-col sm:flex-row gap-4"
                        >
                          <div className="w-full sm:w-32 aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 shrink-0">
                            <ProductPhoto src={item.images[0]} alt={item.title} />
                          </div>
                          <div className="flex-1 min-w-0 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="font-semibold text-base text-slate-900 dark:text-white truncate">
                                  {item.title}
                                </h3>
                                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                                  <span>{categoryLabel(item.category, isUr)}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.city}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.viewsCount} {isUr ? 'ویوز' : 'views'}</span>
                                </div>
                              </div>
                              <span
                                className={`text-xs font-semibold ${
                                  item.status === 'active'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : item.status === 'hidden'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {item.status.toUpperCase()}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-end gap-2">
                              <div>
                                <label className="block text-[10px] text-slate-500 mb-0.5">
                                  {isUr ? 'قیمت (PKR)' : 'Price (PKR)'}
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  value={editPriceMap[item.id] ?? String(item.pricePkr)}
                                  onChange={(e) =>
                                    setEditPriceMap((p) => ({ ...p, [item.id]: e.target.value }))
                                  }
                                  className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060918] px-2.5 py-1.5 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 mb-0.5">
                                  {isUr ? 'اسٹاک' : 'Stock'}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  value={editStockMap[item.id] ?? String(item.stock)}
                                  onChange={(e) =>
                                    setEditStockMap((p) => ({ ...p, [item.id]: e.target.value }))
                                  }
                                  className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060918] px-2.5 py-1.5 text-xs font-mono tabular-nums"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateListingQuick(item.id, {
                                    pricePkr: Number(editPriceMap[item.id] ?? item.pricePkr),
                                    stock: Number(editStockMap[item.id] ?? item.stock),
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                {isUr ? 'سیو' : 'Save'}
                              </button>
                              {item.status === 'active' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateListingQuick(item.id, { status: 'paused' })}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <PauseCircle className="w-3.5 h-3.5" />
                                  <span>{isUr ? 'روکیں' : 'Pause'}</span>
                                </button>
                              ) : item.status !== 'hidden' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateListingQuick(item.id, { status: 'active' })}
                                  className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <PlayCircle className="w-3.5 h-3.5" />
                                  <span>{isUr ? 'چلائیں' : 'Activate'}</span>
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => void handleDeleteListing(item.id)}
                                className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isUr ? 'حذف' : 'Delete'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* My Purchases (Buyer View) */}
                {manageSection === 'purchases' && (
                  <div className="space-y-3">
                    {myPurchases.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-8 text-center text-sm text-slate-500">
                        {isUr ? 'آپ نے ابھی کوئی چیز نہیں خریدی۔' : 'You have not placed any orders yet.'}
                      </div>
                    ) : (
                      myPurchases.map((ord) => {
                        const wa = buildSafeWhatsAppUrl(
                          ord.sellerPhone,
                          `Hello ${ord.sellerName}, regarding my order #${ord.id.slice(0, 8)} for ${ord.listingTitle}.`
                        );
                        return (
                          <div
                            key={ord.id}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-4 sm:p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <h3 className="font-semibold text-base text-slate-900 dark:text-white">
                                  {ord.listingTitle}
                                </h3>
                                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span>{isUr ? `سیلر: ${ord.sellerName}` : `Seller: ${ord.sellerName}`}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{isUr ? `تعداد: ${ord.quantity}` : `Qty: ${ord.quantity}`}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                    Rs. {ord.totalPkr.toLocaleString()}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{paymentLabel(ord.paymentMethod, isUr)}</span>
                                </div>
                              </div>
                              <span
                                className={`text-xs font-semibold ${
                                  ord.status === 'delivered'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : ord.status === 'cancelled'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-indigo-600 dark:text-indigo-400'
                                }`}
                              >
                                {orderStatusLabel(ord.status, isUr)}
                              </span>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full transition-all ${
                                  ord.status === 'delivered'
                                    ? 'bg-emerald-500'
                                    : ord.status === 'cancelled'
                                      ? 'bg-rose-500'
                                      : 'bg-indigo-500'
                                }`}
                                style={{ width: `${orderProgressPct(ord.status)}%` }}
                              />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                              <span>
                                {ord.deliveryAddress}, {ord.deliveryCity}
                              </span>
                              <div className="flex items-center gap-2">
                                {wa && (
                                  <a
                                    href={wa}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1"
                                  >
                                    <span>{isUr ? 'سیلر سے رابطہ' : 'Contact Seller'}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                {ord.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateOrderStatus(ord.id, 'cancelled')}
                                    className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 font-medium cursor-pointer"
                                  >
                                    {isUr ? 'آرڈر منسوخ کریں' : 'Cancel Order'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ==================== PRODUCT DETAIL & PURCHASE MODAL ==================== */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1026]/95 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                <span>{categoryLabel(selectedItem.category, isUr)}</span>
                <span aria-hidden="true">·</span>
                <span>{conditionLabel(selectedItem.condition, isUr)}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedItem.city}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {confirmedOrder ? (
              <div className="p-8 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" />
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {isUr
                    ? `آرڈر کنفرم ہو گیا! (#${confirmedOrder.id.slice(0, 8).toUpperCase()})`
                    : `Order #${confirmedOrder.id.slice(0, 8).toUpperCase()} Placed`}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  {isUr
                    ? `کل رقم Rs. ${confirmedOrder.totalPkr.toLocaleString()} (${paymentLabel(confirmedOrder.paymentMethod, true)})۔ سیلر ${confirmedOrder.sellerName} آپ کے آرڈر کی تصدیق کرے گا۔`
                    : `Total payable: Rs. ${confirmedOrder.totalPkr.toLocaleString()} via ${paymentLabel(confirmedOrder.paymentMethod, false)}. Seller ${confirmedOrder.sellerName} has received your order.`}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItem(null);
                      setTab('manage');
                      setManageSection('purchases');
                    }}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer"
                  >
                    {isUr ? 'میرے آرڈرز دیکھیں' : 'View My Orders'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
                  >
                    {isUr ? 'خریداری جاری رکھیں' : 'Continue Shopping'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Left Gallery & Description */}
                <div className="lg:col-span-6 p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
                  <div className="aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900">
                    <ProductPhoto
                      src={selectedItem.images[activeImageIdx] || selectedItem.images[0]}
                      alt={selectedItem.title}
                    />
                  </div>
                  {selectedItem.images.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto">
                      {selectedItem.images.map((img, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActiveImageIdx(i)}
                          className={`w-16 aspect-[4/3] rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                            activeImageIdx === i ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <img src={img} alt={`View ${i + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white leading-snug">
                      {selectedItem.title}
                    </h2>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      Rs. {selectedItem.pricePkr.toLocaleString()}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                      {selectedItem.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{selectedItem.sellerName}</span>
                      {' · '}
                      <span>{selectedItem.city}</span>
                    </div>
                    {buildSafeWhatsAppUrl(
                      selectedItem.sellerPhone,
                      `Assalam-o-Alaikum, I am interested in "${selectedItem.title}" (Rs. ${selectedItem.pricePkr.toLocaleString()}).`
                    ) && (
                      <a
                        href={buildSafeWhatsAppUrl(
                          selectedItem.sellerPhone,
                          `Assalam-o-Alaikum, I am interested in "${selectedItem.title}" (Rs. ${selectedItem.pricePkr.toLocaleString()}).`
                        )!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1"
                      >
                        <span>{isUr ? 'واٹس ایپ رابطہ' : 'WhatsApp Seller'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Right Purchase Module */}
                <form onSubmit={(e) => void handlePlaceOrder(e)} className="lg:col-span-6 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">
                      {isUr ? 'آرڈر بک کریں' : 'Place Order'}
                    </h3>
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {selectedItem.stock > 0
                        ? isUr
                          ? `${selectedItem.stock} اسٹاک میں موجود`
                          : `${selectedItem.stock} available`
                        : isUr
                          ? 'ختم ہو چکا'
                          : 'Out of stock'}
                    </span>
                  </div>

                  {user && user.id === selectedItem.sellerId ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 text-sm text-slate-600 dark:text-slate-300">
                      {isUr
                        ? 'یہ آپ کی اپنی لگائی ہوئی چیز ہے۔ آپ اسے "میری دکان" ٹیب سے ایڈٹ یا ہٹا سکتے ہیں۔'
                        : 'This is your own listing. Manage price, stock, or status from the My Shop tab.'}
                    </div>
                  ) : (
                    <>
                      {/* Quantity & Subtotal */}
                      <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3.5 py-2.5">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {isUr ? 'تعداد' : 'Quantity'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setBuyQty((q) => Math.max(1, q - 1))}
                              className="w-7 h-7 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-6 text-center font-mono text-sm font-bold">{buyQty}</span>
                            <button
                              type="button"
                              onClick={() => setBuyQty((q) => Math.min(selectedItem.stock, q + 1))}
                              className="w-7 h-7 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-slate-500">{isUr ? 'کل رقم' : 'Total'}</div>
                          <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                            Rs. {(selectedItem.pricePkr * buyQty).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {/* Payment Method */}
                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {isUr ? 'ادائیگی کا طریقہ' : 'Payment Method'}
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {selectedItem.acceptedMethods.map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setBuyMethod(m)}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                                buyMethod === m
                                  ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918]'
                              }`}
                            >
                              {paymentLabel(m, isUr)}
                            </button>
                          ))}
                        </div>

                        {buyMethod !== 'cod' && selectedItem.paymentAccountNumber && (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] p-3 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {selectedItem.paymentAccountTitle || selectedItem.sellerName}
                              </div>
                              <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {selectedItem.paymentAccountNumber}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(selectedItem.paymentAccountNumber, selectedItem.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === selectedItem.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  <span>{isUr ? 'کاپی' : 'Copied'}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{isUr ? 'کاپی' : 'Copy'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          placeholder={isUr ? 'آپ کا پورا نام' : 'Full Name'}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                        />
                        <input
                          type="tel"
                          required
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          placeholder={isUr ? 'موبائل نمبر (0300...)' : 'Mobile Phone (0300...)'}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-sm font-mono outline-none focus:border-indigo-500"
                        />
                      </div>

                      <input
                        type="text"
                        required
                        value={deliveryCity}
                        onChange={(e) => setDeliveryCity(e.target.value)}
                        placeholder={isUr ? 'ڈلیوری کا شہر' : 'Delivery City'}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                      />

                      <textarea
                        required
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder={isUr ? 'مکمل ڈلیوری پتہ (گھر / گلی / علاقہ)' : 'Full Delivery Address'}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                      />

                      {buyMethod !== 'cod' && (
                        <input
                          type="text"
                          required
                          value={buyTid}
                          onChange={(e) => setBuyTid(e.target.value)}
                          placeholder={isUr ? 'ادائیگی کی ٹرانزیکشن آئی ڈی (TID)' : 'Payment Transaction ID (TID)'}
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-sm font-mono outline-none focus:border-indigo-500"
                        />
                      )}

                      <input
                        type="text"
                        value={buyerNote}
                        onChange={(e) => setBuyerNote(e.target.value)}
                        placeholder={isUr ? 'اضافی نوٹ (اختیاری)' : 'Delivery note (optional)'}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060918] px-3 py-2 text-sm outline-none focus:border-indigo-500"
                      />

                      <button
                        type="submit"
                        disabled={placingOrder || selectedItem.stock < 1}
                        className="w-full py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {placingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
                        <span>
                          {!user
                            ? isUr
                              ? 'آرڈر کے لیے سائن ان کریں'
                              : 'Sign In to Order'
                            : isUr
                              ? `آرڈر مکمل کریں · Rs. ${(selectedItem.pricePkr * buyQty).toLocaleString()}`
                              : `Confirm Order · Rs. ${(selectedItem.pricePkr * buyQty).toLocaleString()}`}
                        </span>
                      </button>
                    </>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
