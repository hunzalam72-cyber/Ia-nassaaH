import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2, MessageCircle, Youtube } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { HassanLogo } from './Logo';
import type { Language } from '../types/hassan';

interface StaticPagesProps {
  page: 'about' | 'contact' | 'privacy' | 'terms';
  language: Language;
  onBack: () => void;
  onNavigate: (page: 'about' | 'contact' | 'privacy' | 'terms') => void;
}

export const StaticPages: React.FC<StaticPagesProps> = ({ page, language, onBack, onNavigate }) => {
  const isUr = language === 'ur';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await apiRequest('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div dir={isUr ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50 dark:bg-[#060918] text-slate-900 dark:text-slate-100">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <HassanLogo />
          <div className="flex items-center gap-4 text-xs sm:text-sm text-slate-500">
            {(['about', 'contact', 'privacy', 'terms'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onNavigate(p)}
                className={`capitalize cursor-pointer ${
                  page === p ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : 'hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {page === 'about' && (
          <div className="space-y-6">
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">About HASSAN AI</h1>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              HASSAN AI is an all-in-one AI assistant platform built around the vision: <strong>“One Platform. Unlimited Possibilities.”</strong> Instead of juggling separate subscriptions and disconnected browser tabs, HASSAN AI unifies 16 focused AI tools—covering writing, software engineering, Urdu-English translation, study preparation, business strategy, career documents, and media scripting—inside one clean, bilingual workspace.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026]">
                <h3 className="font-display font-bold text-slate-900 dark:text-white">Security First</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  All Gemini API calls execute exclusively on the server, passwords are salted and hashed with scrypt, and credit balances are enforced atomically.
                </p>
              </div>
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026]">
                <h3 className="font-display font-bold text-slate-900 dark:text-white">Built for Accessibility</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Responsive across Android phones, tablets, laptops, and desktop monitors, with full Light/Dark mode and English/Urdu support.
                </p>
              </div>
            </div>
          </div>
        )}

        {page === 'contact' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Contact HASSAN AI</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                Have feedback, credit inquiries, or support questions? Reach us directly on WhatsApp, subscribe on YouTube, or send a message below.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <a
                href="https://wa.me/923427863892"
                target="_blank"
                rel="noopener noreferrer"
                className="p-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 hover:border-emerald-500/60 transition-colors flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">WhatsApp Support</div>
                    <div className="font-mono font-bold text-base text-slate-900 dark:text-white tabular-nums">
                      03427863892
                    </div>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              </a>

              <a
                href="https://youtube.com/@tlpmedia-786?feature=shared"
                target="_blank"
                rel="noopener noreferrer"
                className="p-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 hover:border-rose-500/60 transition-colors flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <Youtube className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-rose-700 dark:text-rose-300 font-medium">Official YouTube (+50 Credits)</div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">@tlpmedia-786</div>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              </a>
            </div>

            {sent ? (
              <div className="p-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 flex items-start gap-3 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold">Message Received</h3>
                  <p className="text-sm mt-1">Thank you for contacting HASSAN AI. Your message has been stored securely for administrator review.</p>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleContactSubmit}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Subject</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">Message</label>
                  <textarea
                    rows={5}
                    required
                    minLength={10}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 py-2.5 text-sm"
                  />
                </div>
                {error && <p className="text-xs text-rose-500">{error}</p>}
                <button
                  type="submit"
                  disabled={sending}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  {sending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{sending ? 'Sending...' : 'Send Message'}</span>
                </button>
              </form>
            )}
          </div>
        )}

        {page === 'privacy' && (
          <div className="space-y-5 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Privacy Policy</h1>
            <p>
              HASSAN AI collects only the minimum information required to operate your workspace: your display name, email address, hashed password credentials, saved outputs, chat sessions, marketplace listings/orders, and credit usage logs.
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white pt-2">1. Data Security</h2>
            <p>
              Passwords are never stored in plain text; they are salted and hashed server-side using scrypt. API keys remain strictly on the server and are never exposed to client browsers.
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white pt-2">2. Camera &amp; Microphone Access</h2>
            <p>
              Camera and microphone permissions are requested only when you actively open the In-App Camera Studio or Voice Assistant. Captured snaps remain on your device unless you choose to save or upload them to a marketplace listing.
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white pt-2">3. AI Processing &amp; Marketplace</h2>
            <p>
              Prompts submitted to HASSAN AI are processed via the official Google Gemini API through our Node.js backend. Marketplace buyer delivery details and seller phone numbers are shared strictly to complete user-initiated orders.
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white pt-2">4. Payment Verification &amp; Data Deletion</h2>
            <p>
              Manual JazzCash/Easypaisa orders store only the sender number and Transaction ID (TID) for admin verification—we never store card numbers, bank passwords, or wallet PINs. To request full account deletion, email <a className="text-indigo-500 underline" href="mailto:hunzalam72@gmail.com">hunzalam72@gmail.com</a> or WhatsApp <span className="font-mono">03427863892</span>.
            </p>
          </div>
        )}

        {page === 'terms' && (
          <div className="space-y-5 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Terms of Service</h1>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white pt-2">1. Acceptable Use</h2>
            <p>
              You agree to use HASSAN AI lawfully and responsibly. Automated scraping, credential abuse, or attempts to bypass server-side rate limits and credit checks are prohibited.
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white pt-2">2. Starter Credits</h2>
            <p>
              Each newly registered account receives 100 free credits, plus an optional one-time +50 bonus credits for subscribing to our official YouTube channel (1 Credit = Rs. 1 value). Credits are deducted only upon successful AI responses. Credit balances cannot go below zero.
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white pt-2">3. AI Output Accuracy</h2>
            <p>
              AI-generated text, code, translations, math solutions, and business plans are provided for productivity and educational assistance. Always review critical outputs before production or legal use.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
