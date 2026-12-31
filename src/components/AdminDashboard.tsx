import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, CreditCard, Eye, EyeOff, Loader2, RefreshCw, Shield, ShieldCheck, Store, TrendingUp, Users, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { MarketplaceListing, MarketplaceOrder, PaymentRequest, SocialOrder, UserProfile, VpnOrder } from '../types/hassan';

interface AdminDashboardProps {
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile) => void;
  onRequireAuth: () => void;
  onOpenAdminGmailAuth?: () => void;
}

interface AdminStatus {
  envConfigured: boolean;
  isClaimed: boolean;
  isAdmin: boolean;
  primaryAdminEmail?: string;
}

interface AdminOverview {
  metrics: {
    totalUsers: number;
    totalRequests: number;
    successfulRequests: number;
    totalCreditsConsumed: number;
    guestRequests: number;
    pendingPaymentsCount?: number;
    pendingVpnCount?: number;
    publicSitesCount?: number;
  };
  serviceStatus: {
    geminiTextApi: string;
    geminiVideoApi: string;
    database: string;
    firebaseAuth: string;
  };
  toolStats: Array<{ toolId: string; toolName: string; requests: number; credits: number }>;
  dailyStats: Array<{ day: string; requests: number; credits: number }>;
  users: UserProfile[];
  contacts: Array<{ id: string; name: string; email: string; subject: string; message: string; created_at: string }>;
  payments: PaymentRequest[];
  vpnOrders?: VpnOrder[];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  onUserUpdated,
  onRequireAuth,
  onOpenAdminGmailAuth,
}) => {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creditEdits, setCreditEdits] = useState<Record<string, string>>({});
  const [grantEmail, setGrantEmail] = useState('');
  const [grantAmount, setGrantAmount] = useState('5000');
  const [grantMode, setGrantMode] = useState<'add' | 'set'>('add');
  const [grantRole, setGrantRole] = useState<'keep' | 'admin' | 'user'>('keep');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [vpnRegions, setVpnRegions] = useState<Record<string, string>>({});
  const [vpnKeys, setVpnKeys] = useState<Record<string, string>>({});
  const [socialOrders, setSocialOrders] = useState<SocialOrder[]>([]);
  const [socialNotes, setSocialNotes] = useState<Record<string, string>>({});
  const [socialDelivered, setSocialDelivered] = useState<Record<string, string>>({});
  const [mpListings, setMpListings] = useState<MarketplaceListing[]>([]);
  const [mpOrders, setMpOrders] = useState<MarketplaceOrder[]>([]);

  const loadStatusAndOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const st = await apiRequest<AdminStatus>('/api/admin/status');
      setStatus(st);
      if (st.isAdmin) {
        const data = await apiRequest<AdminOverview>('/api/admin/overview');
        setOverview(data);
        const edits: Record<string, string> = {};
        for (const u of data.users) {
          edits[u.id] = String(u.credits);
        }
        setCreditEdits(edits);
        apiRequest<{ orders: SocialOrder[] }>('/api/admin/social-orders')
          .then((so) => setSocialOrders(so.orders || []))
          .catch(() => {});
        apiRequest<{ listings: MarketplaceListing[]; orders: MarketplaceOrder[] }>('/api/admin/marketplace')
          .then((mp) => {
            setMpListings(mp.listings || []);
            setMpOrders(mp.orders || []);
          })
          .catch(() => {});
      } else {
        setOverview(null);
        setSocialOrders([]);
        setMpListings([]);
        setMpOrders([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatusAndOverview();
  }, [user?.id, user?.role]);

  const handleClaimOrUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const isFirstRunClaim = status && !status.envConfigured && !status.isClaimed;
      const endpoint = isFirstRunClaim ? '/api/admin/claim' : '/api/admin/unlock';
      const res = await apiRequest<{ user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setPasscode('');
      onUserUpdated(res.user);
      await loadStatusAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCredits = async (userId: string, mode: 'set' | 'add' = 'set', overrideAmount?: number) => {
    const val = typeof overrideAmount === 'number' ? overrideAmount : Number(creditEdits[userId]);
    if (!Number.isInteger(val) || val < 0 || val > 10_000_000) {
      setError('Credits must be an integer between 0 and 10,000,000.');
      return;
    }
    setActionNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>(`/api/admin/users/${userId}/credits`, {
        method: 'POST',
        body: JSON.stringify({ credits: val, mode }),
      });
      if (user && res.user.id === user.id) {
        onUserUpdated(res.user);
      }
      setActionNotice(
        mode === 'add'
          ? `Added +${val.toLocaleString()} credits to ${res.user.email} (Balance: ${res.user.credits.toLocaleString()}).`
          : `Set ${res.user.email} balance to ${res.user.credits.toLocaleString()} credits.`
      );
      await loadStatusAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update credits.');
    }
  };

  const handleGrantByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(grantAmount);
    if (!Number.isInteger(val) || val < 0 || val > 10_000_000) {
      setError('Credits must be an integer between 0 and 10,000,000.');
      return;
    }
    setActionNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/admin/users/grant-by-email', {
        method: 'POST',
        body: JSON.stringify({
          email: grantEmail.trim(),
          credits: val,
          mode: grantMode,
          ...(grantRole !== 'keep' ? { role: grantRole } : {}),
        }),
      });
      if (user && res.user.id === user.id) {
        onUserUpdated(res.user);
      }
      setActionNotice(
        `${grantMode === 'add' ? 'Added' : 'Set'} credits for ${res.user.email} — New balance: ${res.user.credits.toLocaleString()} (${res.user.role}).`
      );
      setGrantEmail('');
      await loadStatusAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to grant credits by Gmail.');
    }
  };

  const handleRoleChange = async (target: UserProfile, nextRole: 'user' | 'admin') => {
    setActionNotice(null);
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${target.id}/role`, {
        method: 'POST',
        body: JSON.stringify({ role: nextRole }),
      });
      setActionNotice(`Updated ${target.email} role to ${nextRole}.`);
      await loadStatusAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user role.');
    }
  };

  const handleToggleDisable = async (target: UserProfile) => {
    setActionNotice(null);
    try {
      await apiRequest(`/api/admin/users/${target.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ disabled: !target.disabled }),
      });
      setActionNotice(`User ${target.email} ${target.disabled ? 're-enabled' : 'suspended'}.`);
      await loadStatusAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handlePaymentDecision = async (paymentId: string, decision: 'approve' | 'reject') => {
    setActionNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ request: PaymentRequest }>(`/api/admin/payments/${paymentId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          adminNote: decision === 'reject' ? 'TID not matched in receiver account' : 'Verified and credited',
        }),
      });
      setActionNotice(
        decision === 'approve'
          ? `Approved TID ${res.request.transactionId} — +${res.request.creditsRequested} credits added.`
          : `Rejected TID ${res.request.transactionId}.`
      );
      await loadStatusAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process payment decision.');
    }
  };

  const handleVpnDecision = async (order: VpnOrder, decision: 'approve' | 'reject') => {
    setActionNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ order: VpnOrder }>(`/api/admin/vpn/${order.id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          assignedRegion: (vpnRegions[order.id] ?? order.preferredRegion).trim(),
          activationKey: (vpnKeys[order.id] ?? '').trim(),
          adminNote: decision === 'reject' ? 'TID not matched in receiver account' : 'Payment verified & VPN activated',
        }),
      });
      setActionNotice(
        decision === 'approve'
          ? `Activated VPN order TID ${res.order.transactionId} (${res.order.planName}).`
          : `Rejected VPN order TID ${res.order.transactionId}.`
      );
      await loadStatusAndOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process VPN order.');
    }
  };

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  const adminEmailDisplay = user?.email || 'hunzalam72@gmail.com';

  if (!user) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-8 text-center space-y-4">
        <Shield className="w-10 h-10 text-indigo-500 mx-auto" />
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Protected Admin Section</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Sign in with the designated Admin Gmail (<span className="font-mono text-indigo-500">{adminEmailDisplay}</span>) to unlock the Admin Console automatically, or sign in and verify with an Admin Passcode.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onOpenAdminGmailAuth && (
            <button
              type="button"
              onClick={onOpenAdminGmailAuth}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
            >
              Admin Gmail Login ({adminEmailDisplay})
            </button>
          )}
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium cursor-pointer"
          >
            Sign In / Create Account
          </button>
        </div>
      </div>
    );
  }

  if (!status?.isAdmin || !overview) {
    const isFirstRunClaim = status && !status.envConfigured && !status.isClaimed;
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600/15 text-indigo-500 flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {isFirstRunClaim ? 'Claim First-Run Admin Access' : 'Unlock Admin Dashboard'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isFirstRunClaim
                ? `Log in with ${adminEmailDisplay} for automatic Admin access, or set a server admin passcode below.`
                : `Log in with ${adminEmailDisplay} for automatic Admin access, or enter the server admin passcode below.`}
            </p>
          </div>
        </div>

        {onOpenAdminGmailAuth && (
          <button
            type="button"
            onClick={onOpenAdminGmailAuth}
            className="w-full py-2.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs sm:text-sm font-medium hover:bg-indigo-500/20 cursor-pointer"
          >
            Switch to Admin Gmail ({adminEmailDisplay})
          </button>
        )}

        <form onSubmit={handleClaimOrUnlock} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              {isFirstRunClaim ? 'Set Admin Passcode (min 8 chars)' : 'Admin Passcode'}
            </label>
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                required
                minLength={isFirstRunClaim ? 8 : 1}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter passcode"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-3.5 pe-11 py-2.5 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((prev) => !prev)}
                aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
          >
            {submitting ? 'Verifying...' : isFirstRunClaim ? 'Claim Admin Access' : 'Unlock Admin Console'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Admin Console</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Platform metrics, user credits, service health, and contact messages.
          </p>
        </div>
        <button
          type="button"
          onClick={loadStatusAndOverview}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs">
          {error}
        </div>
      )}
      {actionNotice && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs">
          {actionNotice}
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Users', value: overview.metrics.totalUsers },
          { label: 'Total AI Requests', value: overview.metrics.totalRequests },
          { label: 'Successful Calls', value: overview.metrics.successfulRequests },
          { label: 'Credits Consumed', value: overview.metrics.totalCreditsConsumed },
          { label: 'Guest Requests', value: overview.metrics.guestRequests },
        ].map((m) => (
          <div key={m.label} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026]">
            <div className="text-xs text-slate-500 dark:text-slate-400">{m.label}</div>
            <div className="font-display text-2xl font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {/* Service Status & Tool Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
          <h3 className="font-display font-bold text-slate-900 dark:text-white">Service Status</h3>
          <div className="space-y-3 text-sm">
            {[
              { name: 'Gemini Text & Chat API', val: overview.serviceStatus.geminiTextApi },
              { name: 'Paid Video Rendering API', val: overview.serviceStatus.geminiVideoApi },
              { name: 'Database Engine', val: overview.serviceStatus.database },
              { name: 'Authentication Mode', val: overview.serviceStatus.firebaseAuth },
            ].map((s) => (
              <div key={s.name} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/70 last:border-0">
                <span className="text-slate-600 dark:text-slate-300">{s.name}</span>
                <span className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400">{s.val}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
          <h3 className="font-display font-bold text-slate-900 dark:text-white">Usage by Tool</h3>
          {overview.toolStats.length === 0 ? (
            <p className="text-sm text-slate-500">No tool usage recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {overview.toolStats.slice(0, 8).map((stat) => (
                <div key={`${stat.toolId}-${stat.toolName}`} className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="text-slate-700 dark:text-slate-200">{stat.toolName}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {stat.requests} reqs · {stat.credits} credits
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* JazzCash & Easypaisa Payment Requests Queue */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-indigo-500" />
            <span>JazzCash &amp; Easypaisa Payment Requests</span>
          </h3>
          <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400">
            Pending: {overview.metrics.pendingPaymentsCount ?? 0}
          </span>
        </div>

        {overview.payments.length === 0 ? (
          <p className="text-sm text-slate-500">No credit purchase requests submitted yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 pe-4 font-medium">User</th>
                  <th className="py-2.5 px-4 font-medium">Receiver / Sender</th>
                  <th className="py-2.5 px-4 font-medium">TID</th>
                  <th className="py-2.5 px-4 font-medium text-right">Credits (Rs.)</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 ps-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {overview.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pe-4">
                      <div className="font-medium text-slate-900 dark:text-white">{p.userName || 'User'}</div>
                      <div className="text-xs text-slate-500">{p.userEmail}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {p.method === 'easypaisa' ? 'Easypaisa' : 'JazzCash'} · {p.accountTitle}
                      </div>
                      <div className="text-xs font-mono text-slate-500 tabular-nums">
                        From: {p.senderNumber} → {p.accountNumber}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {p.transactionId}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {p.creditsRequested.toLocaleString()} (Rs. {p.amountPkr.toLocaleString()})
                    </td>
                    <td className="py-3 px-4">
                      {p.status === 'approved' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approved</span>
                        </span>
                      ) : p.status === 'rejected' ? (
                        <span className="inline-flex items-center gap-1 text-rose-500 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Rejected</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 ps-4 text-right">
                      {p.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePaymentDecision(p.id, 'approve')}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                          >
                            Approve (+{p.creditsRequested})
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePaymentDecision(p.id, 'reject')}
                            className="px-3 py-1 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium cursor-pointer whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 tabular-nums">
                          {p.reviewedAt ? new Date(p.reviewedAt).toLocaleDateString() : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* VPN Subscription Orders (JazzCash & Easypaisa) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>VPN Orders (JazzCash &amp; Easypaisa)</span>
          </h3>
          <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400">
            Pending: {overview.metrics.pendingVpnCount ?? 0} · Public Sites: {overview.metrics.publicSitesCount ?? 0}
          </span>
        </div>

        {!overview.vpnOrders || overview.vpnOrders.length === 0 ? (
          <p className="text-sm text-slate-500">No VPN orders submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {overview.vpnOrders.map((vo) => (
              <div
                key={vo.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D132D] p-4 space-y-3 text-xs sm:text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {vo.planName} — Rs. {vo.amountPkr.toLocaleString()}
                    </div>
                    <div className="text-xs text-slate-500">
                      {vo.userName || 'User'} ({vo.userEmail}) · {vo.method === 'easypaisa' ? 'Easypaisa' : 'JazzCash'} · From:{' '}
                      <span className="font-mono">{vo.senderNumber}</span> · TID:{' '}
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{vo.transactionId}</span>
                    </div>
                  </div>
                  <div className="text-xs font-semibold">
                    {vo.status === 'active' ? (
                      <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Active
                      </span>
                    ) : vo.status === 'rejected' ? (
                      <span className="text-rose-500 inline-flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" /> Rejected
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Pending
                      </span>
                    )}
                  </div>
                </div>

                {vo.status === 'pending' ? (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                    <div className="md:col-span-3">
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Server Region</label>
                      <input
                        type="text"
                        value={vpnRegions[vo.id] ?? vo.preferredRegion}
                        onChange={(e) => setVpnRegions((prev) => ({ ...prev, [vo.id]: e.target.value }))}
                        placeholder="e.g. Singapore"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#060918] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="md:col-span-6">
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">
                        Real VPN Key / WireGuard or OpenVPN Config (visible to buyer)
                      </label>
                      <input
                        type="text"
                        value={vpnKeys[vo.id] ?? ''}
                        onChange={(e) => setVpnKeys((prev) => ({ ...prev, [vo.id]: e.target.value }))}
                        placeholder="Paste activation key, login, or server config here..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#060918] px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="md:col-span-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleVpnDecision(vo, 'approve')}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleVpnDecision(vo, 'reject')}
                        className="py-1.5 px-2.5 rounded-lg border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Region: {vo.assignedRegion || vo.preferredRegion}
                    {vo.expiresAt ? ` · Expires: ${new Date(vo.expiresAt).toLocaleDateString()}` : ''}
                    {vo.activationKey ? ` · Key delivered` : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Social Growth Service Orders (YouTube / TikTok / Instagram / FB / X / TG) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-500" />
            <span>Social Growth Service Orders</span>
          </h3>
          <span className="text-xs font-mono tabular-nums text-amber-600 dark:text-amber-400">
            Total: {socialOrders.length} · Active/Pending: {socialOrders.filter((o) => o.status === 'pending' || o.status === 'in_progress').length}
          </span>
        </div>

        {socialOrders.length === 0 ? (
          <p className="text-sm text-slate-500">No social growth service orders submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {socialOrders.map((so) => {
              const handleUpdate = async (status: SocialOrder['status']) => {
                setError(null);
                setActionNotice(null);
                try {
                  const deliveredVal = socialDelivered[so.id];
                  const deliveredCount =
                    deliveredVal !== undefined && deliveredVal.trim() !== ''
                      ? Number(deliveredVal)
                      : undefined;
                  const res = await apiRequest<{ order: SocialOrder }>(`/api/admin/social-orders/${so.id}/update`, {
                    method: 'POST',
                    body: JSON.stringify({
                      status,
                      deliveredCount,
                      adminNote: socialNotes[so.id] ?? undefined,
                    }),
                  });
                  setSocialOrders((prev) => prev.map((item) => (item.id === so.id ? res.order : item)));
                  setActionNotice(`Order updated to ${status.toUpperCase()}`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to update social order.');
                }
              };

              return (
                <div
                  key={so.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D132D] p-4 space-y-3 text-xs sm:text-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {so.serviceName} ({so.platform.toUpperCase()}) — Qty {so.quantity.toLocaleString()} · Rs. {so.amountPkr.toLocaleString()}
                      </div>
                      <div className="text-xs text-slate-500 break-all">
                        Link: <span className="font-mono text-indigo-500">{so.targetLink}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {so.userName || 'User'} ({so.userEmail}) · {so.method === 'easypaisa' ? 'Easypaisa' : 'JazzCash'} · From:{' '}
                        <span className="font-mono">{so.senderNumber}</span> · TID:{' '}
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{so.transactionId}</span>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                        so.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : so.status === 'in_progress'
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                            : so.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {so.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Delivered</label>
                      <input
                        type="number"
                        min={0}
                        max={so.quantity}
                        value={socialDelivered[so.id] ?? String(so.deliveredCount)}
                        onChange={(e) => setSocialDelivered((prev) => ({ ...prev, [so.id]: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#060918] px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <div className="md:col-span-5">
                      <label className="block text-[10px] font-medium text-slate-500 mb-1">Admin Note (visible to buyer)</label>
                      <input
                        type="text"
                        value={socialNotes[so.id] ?? so.adminNote ?? ''}
                        onChange={(e) => setSocialNotes((prev) => ({ ...prev, [so.id]: e.target.value }))}
                        placeholder="e.g. Payment verified, campaign started"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#060918] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="md:col-span-5 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleUpdate('in_progress')}
                        className="py-1.5 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Start
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdate('completed')}
                        className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Complete
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUpdate('rejected')}
                        className="py-1.5 px-2.5 rounded-lg border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Marketplace Moderation (Buy & Sell Listings & Orders) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Store className="w-4 h-4 text-indigo-500" />
            <span>Marketplace Listings &amp; Orders</span>
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Listings: {mpListings.length} · Orders: {mpOrders.length}
          </span>
        </div>

        {mpListings.length === 0 ? (
          <p className="text-sm text-slate-500">No marketplace listings posted yet.</p>
        ) : (
          <div className="space-y-2.5">
            {mpListings.slice(0, 20).map((item) => {
              const handleStatus = async (status: MarketplaceListing['status']) => {
                setError(null);
                setActionNotice(null);
                try {
                  const res = await apiRequest<{ listing: MarketplaceListing }>(
                    `/api/admin/marketplace/listings/${item.id}/status`,
                    { method: 'POST', body: JSON.stringify({ status }) }
                  );
                  setMpListings((prev) => prev.map((x) => (x.id === item.id ? res.listing : x)));
                  setActionNotice(`Listing "${item.title}" set to ${status.toUpperCase()}.`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to update listing.');
                }
              };

              const handleDelete = async () => {
                setError(null);
                setActionNotice(null);
                try {
                  await apiRequest(`/api/marketplace/listings/${item.id}`, { method: 'DELETE' });
                  setMpListings((prev) => prev.filter((x) => x.id !== item.id));
                  setActionNotice(`Listing "${item.title}" deleted.`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Failed to delete listing.');
                }
              };

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D132D] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {item.title} — <span className="font-mono">Rs. {item.pricePkr.toLocaleString()}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Seller: {item.sellerName} · {item.city} · Stock: {item.stock} · Status:{' '}
                      <span className="font-semibold">{item.status.toUpperCase()}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.status !== 'hidden' ? (
                      <button
                        type="button"
                        onClick={() => void handleStatus('hidden')}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-400 text-xs font-medium cursor-pointer"
                      >
                        Hide
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStatus('active')}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-xs font-medium cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* User & Flexible Credit Management Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-500" />
            <span>User, Gmail &amp; Flexible Credit Management</span>
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Grant any amount (0 – 10,000,000 credits) to any Gmail account
          </span>
        </div>

        {/* Quick Grant by Gmail */}
        <form
          onSubmit={handleGrantByEmail}
          className="p-4 rounded-xl border border-indigo-500/25 bg-indigo-500/5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              User Gmail / Email
            </label>
            <input
              type="email"
              required
              value={grantEmail}
              onChange={(e) => setGrantEmail(e.target.value)}
              placeholder="friend@gmail.com"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Credits
            </label>
            <input
              type="number"
              required
              min={0}
              max={10000000}
              value={grantAmount}
              onChange={(e) => setGrantAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Mode
            </label>
            <select
              value={grantMode}
              onChange={(e) => setGrantMode(e.target.value === 'set' ? 'set' : 'add')}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="add">Add (+)</option>
              <option value="set">Set Exact</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Role
            </label>
            <select
              value={grantRole}
              onChange={(e) =>
                setGrantRole(e.target.value === 'admin' ? 'admin' : e.target.value === 'user' ? 'user' : 'keep')
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D132D] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="keep">Keep Current</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
            >
              Apply Credits
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2.5 pe-4 font-medium">User</th>
                <th className="py-2.5 px-4 font-medium">Role</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium">Credits (Flexible)</th>
                <th className="py-2.5 ps-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {overview.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pe-4">
                    <div className="font-medium text-slate-900 dark:text-white">{u.name}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">
                    {u.id === user.id ? (
                      <span className="text-indigo-500 font-semibold">admin (you)</span>
                    ) : (
                      <select
                        value={u.role}
                        onChange={(e) => void handleRoleChange(u, e.target.value === 'admin' ? 'admin' : 'user')}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1 text-xs font-mono"
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className={u.disabled ? 'text-rose-500 font-medium' : 'text-emerald-600 dark:text-emerald-400 font-medium'}>
                      {u.disabled ? 'Suspended' : 'Active'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={10000000}
                        value={creditEdits[u.id] ?? String(u.credits)}
                        onChange={(e) => setCreditEdits((prev) => ({ ...prev, [u.id]: e.target.value }))}
                        className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] px-2 py-1 text-xs font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => void handleUpdateCredits(u.id, 'set')}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs cursor-pointer"
                      >
                        Set
                      </button>
                      {[500, 5000, 50000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => void handleUpdateCredits(u.id, 'add', amt)}
                          className="px-2 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-mono cursor-pointer"
                        >
                          +{amt >= 1000 ? `${amt / 1000}k` : amt}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 ps-4 text-right">
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => handleToggleDisable(u)}
                        className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {u.disabled ? 'Enable' : 'Suspend'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Contact Messages */}
      {overview.contacts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1026] p-6 space-y-4">
          <h3 className="font-display font-bold text-slate-900 dark:text-white">Contact Submissions</h3>
          <div className="space-y-3">
            {overview.contacts.map((c) => (
              <div key={c.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D132D] space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{c.name} ({c.email})</span>
                  <span className="tabular-nums">{new Date(c.created_at).toLocaleString()}</span>
                </div>
                <div className="font-semibold text-sm text-slate-900 dark:text-white">{c.subject}</div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">{c.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
