import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Info,
  KeyRound,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PAYMENT_ACCOUNTS,
  VPN_PLANS,
  type Language,
  type PaymentMethod,
  type UserProfile,
  type VpnOrder,
} from '../types/hassan';

interface VpnStoreWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
}

interface CountryEntry {
  country: string;
  cities: string[];
}

const WORLD_VPN_LOCATIONS: CountryEntry[] = [
  { country: 'Auto Best Speed', cities: ['Fastest Nearby Server'] },
  {
    country: 'Pakistan',
    cities: [
      'Karachi',
      'Lahore',
      'Islamabad',
      'Rawalpindi',
      'Faisalabad',
      'Multan',
      'Peshawar',
      'Quetta',
      'Sialkot',
      'Gujranwala',
      'Hyderabad',
    ],
  },
  {
    country: 'United Arab Emirates',
    cities: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman'],
  },
  {
    country: 'Saudi Arabia',
    cities: ['Riyadh', 'Jeddah', 'Dammam', 'Makkah', 'Madinah'],
  },
  { country: 'Qatar', cities: ['Doha', 'Al Wakrah'] },
  { country: 'Kuwait', cities: ['Kuwait City', 'Salmiya'] },
  { country: 'Bahrain', cities: ['Manama', 'Muharraq'] },
  { country: 'Oman', cities: ['Muscat', 'Salalah'] },
  {
    country: 'Turkey',
    cities: ['Istanbul', 'Ankara', 'Izmir', 'Antalya', 'Bursa'],
  },
  {
    country: 'United Kingdom',
    cities: ['London', 'Manchester', 'Birmingham', 'Glasgow', 'Edinburgh', 'Leeds'],
  },
  {
    country: 'United States',
    cities: [
      'New York',
      'Los Angeles',
      'Chicago',
      'Dallas',
      'Miami',
      'Seattle',
      'San Jose',
      'Atlanta',
      'Boston',
      'Ashburn',
      'Denver',
      'Phoenix',
    ],
  },
  {
    country: 'Canada',
    cities: ['Toronto', 'Vancouver', 'Montreal', 'Calgary', 'Ottawa'],
  },
  {
    country: 'Germany',
    cities: ['Frankfurt', 'Berlin', 'Munich', 'Hamburg', 'Dusseldorf'],
  },
  {
    country: 'France',
    cities: ['Paris', 'Marseille', 'Lyon', 'Bordeaux'],
  },
  { country: 'Netherlands', cities: ['Amsterdam', 'Rotterdam', 'The Hague'] },
  { country: 'Switzerland', cities: ['Zurich', 'Geneva', 'Basel'] },
  { country: 'Italy', cities: ['Milan', 'Rome', 'Turin', 'Naples'] },
  { country: 'Spain', cities: ['Madrid', 'Barcelona', 'Valencia', 'Seville'] },
  { country: 'Portugal', cities: ['Lisbon', 'Porto'] },
  { country: 'Sweden', cities: ['Stockholm', 'Gothenburg', 'Malmo'] },
  { country: 'Norway', cities: ['Oslo', 'Bergen'] },
  { country: 'Denmark', cities: ['Copenhagen', 'Aarhus'] },
  { country: 'Finland', cities: ['Helsinki', 'Tampere'] },
  { country: 'Poland', cities: ['Warsaw', 'Krakow', 'Gdansk'] },
  { country: 'Austria', cities: ['Vienna', 'Salzburg'] },
  { country: 'Belgium', cities: ['Brussels', 'Antwerp'] },
  { country: 'Ireland', cities: ['Dublin', 'Cork'] },
  { country: 'Greece', cities: ['Athens', 'Thessaloniki'] },
  { country: 'Czech Republic', cities: ['Prague', 'Brno'] },
  { country: 'Romania', cities: ['Bucharest', 'Cluj-Napoca'] },
  { country: 'Hungary', cities: ['Budapest'] },
  { country: 'Bulgaria', cities: ['Sofia'] },
  { country: 'Ukraine', cities: ['Kyiv', 'Lviv'] },
  { country: 'Russia', cities: ['Moscow', 'Saint Petersburg'] },
  { country: 'Singapore', cities: ['Singapore Central', 'Jurong East'] },
  {
    country: 'India',
    cities: ['Mumbai', 'New Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune'],
  },
  { country: 'Bangladesh', cities: ['Dhaka', 'Chattogram'] },
  { country: 'Malaysia', cities: ['Kuala Lumpur', 'Johor Bahru', 'Penang'] },
  { country: 'Indonesia', cities: ['Jakarta', 'Surabaya', 'Bali'] },
  { country: 'Thailand', cities: ['Bangkok', 'Chiang Mai'] },
  { country: 'Philippines', cities: ['Manila', 'Cebu'] },
  { country: 'Vietnam', cities: ['Ho Chi Minh City', 'Hanoi'] },
  { country: 'Japan', cities: ['Tokyo', 'Osaka', 'Fukuoka', 'Nagoya'] },
  { country: 'South Korea', cities: ['Seoul', 'Busan', 'Incheon'] },
  { country: 'Hong Kong', cities: ['Hong Kong Central'] },
  { country: 'Taiwan', cities: ['Taipei', 'Kaohsiung'] },
  { country: 'Australia', cities: ['Sydney', 'Melbourne', 'Perth', 'Brisbane', 'Adelaide'] },
  { country: 'New Zealand', cities: ['Auckland', 'Wellington'] },
  { country: 'Brazil', cities: ['Sao Paulo', 'Rio de Janeiro', 'Brasilia'] },
  { country: 'Mexico', cities: ['Mexico City', 'Guadalajara', 'Monterrey'] },
  { country: 'Argentina', cities: ['Buenos Aires', 'Cordoba'] },
  { country: 'Chile', cities: ['Santiago'] },
  { country: 'Colombia', cities: ['Bogota', 'Medellin'] },
  { country: 'Egypt', cities: ['Cairo', 'Alexandria'] },
  { country: 'South Africa', cities: ['Johannesburg', 'Cape Town', 'Durban'] },
  { country: 'Nigeria', cities: ['Lagos', 'Abuja'] },
  { country: 'Kenya', cities: ['Nairobi'] },
  { country: 'Morocco', cities: ['Casablanca', 'Rabat'] },
  { country: 'Azerbaijan', cities: ['Baku'] },
  { country: 'Kazakhstan', cities: ['Almaty', 'Astana'] },
  { country: 'Uzbekistan', cities: ['Tashkent', 'Samarkand'] },
  { country: 'Georgia', cities: ['Tbilisi'] },
  { country: 'Jordan', cities: ['Amman'] },
  { country: 'Iraq', cities: ['Baghdad', 'Erbil'] },
];

export const VpnStoreWorkspace: React.FC<VpnStoreWorkspaceProps> = ({
  language,
  user,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';
  const [selectedPlanId, setSelectedPlanId] = useState<string>('vpn-30d');
  const [method, setMethod] = useState<PaymentMethod>('jazzcash');
  const [locationQuery, setLocationQuery] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<string>('Singapore');
  const [selectedCity, setSelectedCity] = useState<string>('Singapore Central');
  const [customLocation, setCustomLocation] = useState<string>('');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');

  const [orders, setOrders] = useState<VpnOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filteredCountries = React.useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return WORLD_VPN_LOCATIONS;
    return WORLD_VPN_LOCATIONS.filter(
      (entry) =>
        entry.country.toLowerCase().includes(q) ||
        entry.cities.some((c) => c.toLowerCase().includes(q))
    );
  }, [locationQuery]);

  const activeCountryEntry =
    filteredCountries.find((c) => c.country === selectedCountry) ||
    filteredCountries[0] ||
    WORLD_VPN_LOCATIONS[0];

  const activeCity = activeCountryEntry.cities.includes(selectedCity)
    ? selectedCity
    : activeCountryEntry.cities[0] || 'Main City';

  const resolvedRegion = customLocation.trim()
    ? customLocation.trim().slice(0, 120)
    : `${activeCountryEntry.country} — ${activeCity}`;

  const selectedPlan = VPN_PLANS.find((p) => p.id === selectedPlanId) || VPN_PLANS[1];
  const receiverAccount = PAYMENT_ACCOUNTS.find((a) => a.id === method) || PAYMENT_ACCOUNTS[0];

  const loadOrders = async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    setLoadingOrders(true);
    try {
      const res = await apiRequest<{ orders: VpnOrder[] }>('/api/vpn/orders/mine');
      setOrders(res.orders || []);
    } catch {
      // ignore initial error
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    void loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const copyText = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(tag);
      window.setTimeout(() => setCopiedKey((cur) => (cur === tag ? null : cur)), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ order: VpnOrder }>('/api/vpn/orders', {
        method: 'POST',
        body: JSON.stringify({
          planId: selectedPlan.id,
          method,
          preferredRegion: resolvedRegion,
          senderNumber: senderNumber.trim(),
          transactionId: transactionId.trim(),
        }),
      });
      setOrders((prev) => [res.order, ...prev]);
      setSenderNumber('');
      setTransactionId('');
      setSuccessMsg(
        isUr
          ? `آپ کا VPN آرڈر جمع ہو گیا ہے (TID: ${res.order.transactionId})! ایڈمن کی تصدیق کے بعد آپ کی VPN کی/کنفگ نیچے ظاہر ہو جائے گی۔`
          : `VPN order submitted (TID: ${res.order.transactionId})! Once the admin verifies your payment, your VPN key/config will appear below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : isUr ? 'آرڈر جمع نہیں ہو سکا۔' : 'Could not submit VPN order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {isUr ? 'VPN پلانز (جاز کیش / ایزی پیسہ)' : 'VPN Subscription Store'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isUr
              ? 'اپنا پسندیدہ VPN پلان منتخب کریں، جاز کیش یا ایزی پیسہ سے ادائیگی کریں اور ایڈمن سے تصدیق کے بعد ایکٹیویشن کی حاصل کریں۔'
              : 'Select a VPN plan, pay securely via JazzCash or Easypaisa, and receive your verified VPN config/activation key right in your account.'}
          </p>
        </div>
      </div>

      {/* Honest Transparency Notice */}
      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          {isUr
            ? 'وضاحت: یہ ویب سائٹ خود مختلف ممالک کے VPN سرورز نہیں چلاتی، بلکہ آپ کے VPN آرڈر، جاز کیش/ایزی پیسہ ادائیگی کی تصدیق اور ایڈمن کی جانب سے اصلی VPN ایکٹیویشن کی / کنفگ ڈیلیوری کو محفوظ طریقے سے سنبھالتی ہے۔'
            : 'Honest Note: This web app handles VPN plan orders, JazzCash/Easypaisa payment verification, and admin-approved delivery of real external VPN configs/activation keys (it does not host raw country proxy tunnels inside the browser).'}
        </span>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {VPN_PLANS.map((plan) => {
          const active = selectedPlanId === plan.id;
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlanId(plan.id)}
              className={`text-start rounded-2xl border p-5 transition-all cursor-pointer space-y-3 relative ${
                active
                  ? 'border-indigo-600 bg-indigo-500/5 ring-2 ring-indigo-500/25'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] hover:border-indigo-400'
              }`}
            >
              {plan.popular && (
                <span className="inline-block text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-md">
                  {isUr ? 'سب سے مقبول' : 'Most Popular'}
                </span>
              )}
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isUr ? plan.nameUr : plan.nameEn}
                </h3>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isUr ? plan.speedLabelUr : plan.speedLabelEn}
                </div>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                Rs. {plan.pricePkr.toLocaleString()}
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {(isUr ? plan.featuresUr : plan.featuresEn).map((f) => (
                  <li key={f} className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      {/* Checkout Form (JazzCash & Easypaisa) */}
      <form
        onSubmit={handleSubmitOrder}
        className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {isUr
              ? `آرڈر مکمل کریں: ${selectedPlan.nameUr} (Rs. ${selectedPlan.pricePkr.toLocaleString()})`
              : `Complete Order: ${selectedPlan.nameEn} (Rs. ${selectedPlan.pricePkr.toLocaleString()})`}
          </h2>
          <span className="text-xs font-mono text-slate-500">
            {selectedPlan.durationDays} {isUr ? 'دن' : 'days'} · {selectedPlan.devices} {isUr ? 'ڈیوائسز' : 'devices'}
          </span>
        </div>

        {/* Method Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PAYMENT_ACCOUNTS.map((acc) => {
            const active = method === acc.id;
            return (
              <div
                key={acc.id}
                onClick={() => setMethod(acc.id)}
                className={`rounded-xl border p-4 cursor-pointer transition-colors space-y-2 ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    {isUr ? acc.providerNameUr : acc.providerName}
                  </span>
                  <span className={`text-[11px] font-semibold ${active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                    {active ? (isUr ? 'منتخب شدہ' : 'Selected') : isUr ? 'منتخب کریں' : 'Select'}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  {isUr ? 'اکاؤنٹ نام: ' : 'Account Title: '}
                  <strong className="text-slate-900 dark:text-white">{acc.accountTitle}</strong>
                </div>
                <div className="flex items-center justify-between gap-2 bg-slate-100 dark:bg-[#090E23] rounded-lg px-3 py-2">
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {acc.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      void copyText(acc.accountNumber, `acc-${acc.id}`);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 font-medium cursor-pointer"
                  >
                    {copiedKey === `acc-${acc.id}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === `acc-${acc.id}` ? (isUr ? 'کاپی' : 'Copied') : isUr ? 'کاپی نمبر' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Worldwide Country & City Selector */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#090E23] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-indigo-500" />
              <span>
                {isUr
                  ? 'ہر ملک اور ہر شہر کا سرور منتخب کریں'
                  : 'Select Any Country & City Worldwide'}
              </span>
            </div>
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              {resolvedRegion}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => {
                const val = e.target.value;
                setLocationQuery(val);
                const q = val.trim().toLowerCase();
                if (!q) return;
                const cityHit = WORLD_VPN_LOCATIONS.find((entry) =>
                  entry.cities.some((c) => c.toLowerCase().includes(q))
                );
                if (cityHit) {
                  setSelectedCountry(cityHit.country);
                  const matchedCity = cityHit.cities.find((c) => c.toLowerCase().includes(q));
                  if (matchedCity) setSelectedCity(matchedCity);
                } else {
                  const countryHit = WORLD_VPN_LOCATIONS.find((entry) =>
                    entry.country.toLowerCase().includes(q)
                  );
                  if (countryHit) {
                    setSelectedCountry(countryHit.country);
                    setSelectedCity(countryHit.cities[0] || 'Main City');
                  }
                }
              }}
              placeholder={
                isUr
                  ? 'کوئی بھی ملک یا شہر تلاش کریں (مثلاً Pakistan, Lahore, Dubai, London)...'
                  : 'Search any country or city (e.g. Pakistan, Lahore, Dubai, London, Tokyo)...'
              }
              className="w-full ps-8 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                {isUr ? 'ملک (Country)' : 'Country'}
              </label>
              <select
                value={activeCountryEntry.country}
                onChange={(e) => {
                  const nextCountry = e.target.value;
                  setSelectedCountry(nextCountry);
                  const found = WORLD_VPN_LOCATIONS.find((c) => c.country === nextCountry);
                  setSelectedCity(found?.cities[0] || 'Main City');
                  setCustomLocation('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] text-xs"
              >
                {filteredCountries.map((entry) => (
                  <option key={entry.country} value={entry.country}>
                    {entry.country}
                  </option>
                ))}
                {filteredCountries.length === 0 && (
                  <option value={activeCountryEntry.country}>{activeCountryEntry.country}</option>
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-indigo-500" />
                <span>{isUr ? 'شہر (City)' : 'City'}</span>
              </label>
              <select
                value={activeCity}
                onChange={(e) => {
                  setSelectedCity(e.target.value);
                  setCustomLocation('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] text-xs"
              >
                {activeCountryEntry.cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                {isUr ? 'دوسرا کوئی ملک / شہر لکھیں (اختیاری)' : 'Custom Country / City (Optional)'}
              </label>
              <input
                type="text"
                maxLength={120}
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder={isUr ? 'مثلاً Italy — Naples یا کوئی بھی شہر' : 'e.g. Any country & city'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] text-xs"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isUr ? 'آپ کا بھیجنے والا نمبر' : 'Your Sender Mobile Number'}
            </label>
            <input
              type="tel"
              required
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="03001234567"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isUr ? 'ٹرانزیکشن آئی ڈی (TID)' : 'Transaction ID (TID)'}
            </label>
            <input
              type="text"
              required
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              placeholder={isUr ? 'مثلاً 1234567890' : 'e.g. 1234567890'}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs font-mono"
            />
          </div>
        </div>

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

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isUr
              ? `پہلے ${receiverAccount.providerNameUr} (${receiverAccount.accountTitle} - ${receiverAccount.accountNumber}) پر Rs. ${selectedPlan.pricePkr} بھیجیں پھر TID جمع کریں۔`
              : `Send Rs. ${selectedPlan.pricePkr} to ${receiverAccount.providerName} (${receiverAccount.accountTitle} · ${receiverAccount.accountNumber}), then submit TID.`}
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{isUr ? 'VPN آرڈر جمع کریں' : 'Submit VPN Payment Proof'}</span>
          </button>
        </div>
      </form>

      {/* My VPN Orders & Delivered Keys */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-indigo-500" />
          <span>{isUr ? `میرے VPN آرڈرز اور ایکٹیویشن کیز (${orders.length})` : `My VPN Orders & Keys (${orders.length})`}</span>
        </h2>

        {!user ? (
          <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-2.5">
            <p className="text-xs sm:text-sm text-slate-500">
              {isUr ? 'اپنے VPN آرڈرز اور کیز دیکھنے کے لیے لاگ ان کریں۔' : 'Sign in to place VPN orders and view your active keys.'}
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
            >
              {isUr ? 'لاگ ان کریں' : 'Sign In'}
            </button>
          </div>
        ) : loadingOrders ? (
          <div className="py-8 flex items-center justify-center text-slate-400 text-xs gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isUr ? 'لوڈ ہو رہا ہے...' : 'Loading orders...'}</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white dark:bg-[#0D132D] border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center text-xs text-slate-500">
            {isUr ? 'ابھی آپ کا کوئی VPN آرڈر موجود نہیں ہے۔' : 'You have not placed any VPN orders yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => (
              <div
                key={o.id}
                className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{o.planName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Rs. {o.amountPkr.toLocaleString()} · {o.method.toUpperCase()} · TID: {o.transactionId} ·{' '}
                      {o.assignedRegion || o.preferredRegion}
                    </div>
                  </div>
                  <div className="text-xs font-semibold">
                    {o.status === 'active' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isUr ? 'فعال (Active)' : 'Active'}</span>
                      </span>
                    ) : o.status === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 text-rose-500">
                        <XCircle className="w-4 h-4" />
                        <span>{isUr ? 'مسترد' : 'Rejected'}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Clock className="w-4 h-4" />
                        <span>{isUr ? 'ایڈمن کی تصدیق جاری' : 'Pending Verification'}</span>
                      </span>
                    )}
                  </div>
                </div>

                {o.status === 'active' && o.activationKey && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {isUr ? 'آپ کی VPN ایکٹیویشن کی / کنفگ:' : 'Your VPN Key / Config:'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyText(o.activationKey!, `key-${o.id}`)}
                        className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold cursor-pointer"
                      >
                        {copiedKey === `key-${o.id}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === `key-${o.id}` ? (isUr ? 'کاپی ہو گیا' : 'Copied') : isUr ? 'کاپی کریں' : 'Copy'}</span>
                      </button>
                    </div>
                    <pre className="text-[11px] font-mono bg-white/70 dark:bg-[#060918] p-2.5 rounded-lg overflow-auto text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                      {o.activationKey}
                    </pre>
                    {o.expiresAt && (
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        {isUr ? 'میعاد ختم: ' : 'Expires: '}
                        {new Date(o.expiresAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                )}

                {o.adminNote && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isUr ? 'ایڈمن نوٹ: ' : 'Note: '}
                    {o.adminNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
