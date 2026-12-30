import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2, Lock, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { api, ApiError, formatDate, formatDateTime } from '../lib/api';
import type { AdminOverview, AdminStatus, UserProfile } from '../types';

interface AdminViewProps {
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function AdminView({ onUserUpdated, onNotify }: AdminViewProps) {
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'users' | 'payments'>('users');
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await api.getAdminStatus();
      setAdminStatus(status);
      if (status.hasAdminAccess) {
        const data = await api.getAdminOverview();
        setOverview(data);
      } else {
        setOverview(null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleClaim(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (passcode.length < 8) {
      setError('Choose a passcode of at least 8 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setError('Passcodes do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.claimAdmin(passcode);
      if (res.user) onUserUpdated(res.user);
      setPasscode('');
      setConfirmPasscode('');
      onNotify('Admin access claimed and secured.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not set admin passcode.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.unlockAdmin(passcode);
      if (res.user) onUserUpdated(res.user);
      setPasscode('');
      onNotify('Admin console unlocked.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid admin passcode.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUserAction(
    targetUserId: string,
    action: 'extend_30d' | 'reset_trial' | 'expire_access',
    label: string,
  ) {
    setBusyUserId(targetUserId);
    setError(null);
    try {
      const res = await api.adminUpdateUserSubscription(targetUserId, action);
      onNotify(`Updated user subscription: ${label}.`);
      setOverview((prev) => {
        if (!prev) return prev;
        const users = prev.users.map((u) => (u.id === targetUserId ? res.user : u));
        return {
          ...prev,
          users,
          metrics: {
            ...prev.metrics,
            activeTrials: users.filter((u) => u.accessTier === 'trial').length,
            activeSubscribers: users.filter((u) => u.accessTier === 'subscribed').length,
            expiredUsers: users.filter((u) => u.accessTier === 'expired').length,
          },
        };
      });
      const meRes = await api.me();
      onUserUpdated(meRes.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed.');
    } finally {
      setBusyUserId(null);
    }
  }

  if (loading && !adminStatus) {
    return (
      <div className="p-12 text-center border border-[#262626] rounded-2xl bg-[#171717]">
        <Loader2 className="w-5 h-5 animate-spin text-[#3B82F6] mx-auto" />
        <p className="mt-2.5 text-sm text-[#A3A3A3]">Checking admin permissions...</p>
      </div>
    );
  }

  // First-run setup or unlock gate
  if (!adminStatus?.hasAdminAccess) {
    const isFirstRunSetup = Boolean(adminStatus && !adminStatus.configuredByEnv && !adminStatus.claimed);
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="p-8 rounded-2xl border border-[#262626] bg-[#171717] space-y-5">
          <div className="w-11 h-11 rounded-xl bg-[#0A0A0A] border border-[#262626] flex items-center justify-center">
            {isFirstRunSetup ? (
              <ShieldCheck className="w-5 h-5 text-[#60A5FA]" />
            ) : (
              <Lock className="w-5 h-5 text-[#60A5FA]" />
            )}
          </div>

          <div>
            <h1 className="font-display text-2xl font-bold text-white">
              {isFirstRunSetup ? 'Set Up Admin Console' : 'Unlock Admin Console'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">
              {isFirstRunSetup
                ? 'No admin passcode is configured yet. Create a passcode now to claim one-time admin access for managing Aspireya Consulting users and payments. You can also set ADMIN_PASSCODE in Settings > Secrets.'
                : 'Enter your admin passcode to manage registered users, trial windows, and verified Razorpay payments.'}
            </p>
          </div>

          <form onSubmit={isFirstRunSetup ? handleClaim : handleUnlock} className="space-y-4">
            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-sm font-medium text-white mb-1.5"
              >
                {isFirstRunSetup ? 'New Admin Passcode' : 'Admin Passcode'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={isFirstRunSetup ? 8 : 1}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={isFirstRunSetup ? 'Minimum 8 characters' : 'Enter passcode'}
                className="w-full h-12 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] text-[16px] text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25"
              />
            </div>

            {isFirstRunSetup && (
              <div>
                <label
                  htmlFor="admin-passcode-confirm"
                  className="block text-sm font-medium text-white mb-1.5"
                >
                  Confirm Passcode
                </label>
                <input
                  id="admin-passcode-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full h-12 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] text-[16px] text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-[#2A1215] border border-[#7F1D1D] text-sm text-[#FCA5A5]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-blue-gradient w-full h-12 px-4 rounded-xl text-[16px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>{isFirstRunSetup ? 'Claim Admin Access' : 'Unlock Console'}</span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredUsers =
    overview?.users.filter((u) => {
      const q = userSearch.trim().toLowerCase();
      if (!q) return true;
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    }) ?? [];

  return (
    <div className="space-y-7">
      <div className="border-b border-[#262626] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-bold tracking-tight text-white leading-[1.16]">
            Admin Dashboard
          </h1>
          <p className="mt-2 text-[16px] text-[#A3A3A3]">
            Manage user accounts, 30-day trials, paid subscriptions, and payment verification logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="h-10 px-4 rounded-xl border border-[#262626] bg-[#171717] hover:bg-[#1F1F1F] hover:border-[#3A3A3A] text-xs font-medium text-white flex items-center gap-1.5 self-start whitespace-nowrap transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#2A1215] border border-[#7F1D1D] text-sm text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {/* KPI Strip */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[#262626] border border-[#262626] rounded-2xl bg-[#171717]">
          <div className="p-5">
            <div className="text-xs text-[#A3A3A3]">Total Users</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
              {overview.metrics.totalUsers}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs text-[#A3A3A3]">Active Trials</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
              {overview.metrics.activeTrials}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs text-[#A3A3A3]">Paid Subscribers</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-[#60A5FA] tabular-nums">
              {overview.metrics.activeSubscribers}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs text-[#A3A3A3]">
              Revenue ({overview.metrics.paymentMode})
            </div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
              ₹{overview.metrics.totalRevenueINR}
            </div>
          </div>
          <div className="p-5 col-span-2 lg:col-span-1">
            <div className="text-xs text-[#A3A3A3]">Captions Generated</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
              {overview.metrics.totalCaptions}
            </div>
          </div>
        </div>
      )}

      {/* Tabs + search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center p-1 bg-[#171717] border border-[#262626] rounded-xl self-start">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'users'
                ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                : 'text-[#A3A3A3] hover:text-white border border-transparent'
            }`}
          >
            Users ({overview?.users.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'payments'
                ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                : 'text-[#A3A3A3] hover:text-white border border-transparent'
            }`}
          >
            Payments ({overview?.payments.length ?? 0})
          </button>
        </div>

        {activeTab === 'users' && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#A3A3A3] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name or email..."
              className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[#262626] bg-[#171717] text-sm text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        )}
      </div>

      {/* Users table */}
      {activeTab === 'users' && (
        <div className="overflow-x-auto border border-[#262626] rounded-2xl bg-[#171717]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#262626] bg-[#121212] text-xs font-medium text-[#A3A3A3]">
                <th className="py-3.5 px-5 whitespace-nowrap">User</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Access Tier</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Trial / Expiry</th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">Captions</th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">Manage Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626] text-sm">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#A3A3A3]">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#1F1F1F] transition-colors">
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="font-medium text-white">{u.name}</div>
                      <div className="text-xs text-[#A3A3A3]">{u.email}</div>
                    </td>
                    <td
                      className={`py-3.5 px-5 font-medium capitalize whitespace-nowrap ${
                        u.accessTier === 'subscribed'
                          ? 'text-[#4ADE80]'
                          : u.accessTier === 'trial'
                            ? 'text-[#60A5FA]'
                            : 'text-[#FCA5A5]'
                      }`}
                    >
                      {u.accessTier === 'trial'
                        ? `Trial (${u.trialDaysRemaining}d)`
                        : u.accessTier === 'subscribed'
                          ? `Subscribed (${u.subscriptionDaysRemaining}d)`
                          : 'Expired'}
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-[#A3A3A3] whitespace-nowrap">
                      {u.accessTier === 'subscribed'
                        ? formatDate(u.subscriptionExpiresAt)
                        : formatDate(u.trialEndsAt)}
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-right text-white whitespace-nowrap">
                      {u.captionCount}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyUserId === u.id}
                          onClick={() =>
                            void handleUserAction(u.id, 'extend_30d', 'extended +30 days')
                          }
                          className="h-8 px-2.5 rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#3B82F6] text-xs font-medium text-white disabled:opacity-50 transition-colors"
                        >
                          +30d Pro
                        </button>
                        <button
                          type="button"
                          disabled={busyUserId === u.id}
                          onClick={() =>
                            void handleUserAction(u.id, 'reset_trial', 'reset 30-day trial')
                          }
                          className="h-8 px-2.5 rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#3B82F6] text-xs font-medium text-[#A3A3A3] hover:text-white disabled:opacity-50 transition-colors"
                        >
                          Reset Trial
                        </button>
                        <button
                          type="button"
                          disabled={busyUserId === u.id}
                          onClick={() =>
                            void handleUserAction(u.id, 'expire_access', 'expired access')
                          }
                          className="h-8 px-2.5 rounded-lg border border-[#262626] bg-[#0A0A0A] hover:border-[#7F1D1D] text-xs font-medium text-[#FCA5A5] disabled:opacity-50 transition-colors"
                        >
                          Expire
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Payments table */}
      {activeTab === 'payments' && (
        <div className="overflow-x-auto border border-[#262626] rounded-2xl bg-[#171717]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#262626] bg-[#121212] text-xs font-medium text-[#A3A3A3]">
                <th className="py-3.5 px-5 whitespace-nowrap">Date</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Customer</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Order / Payment ID</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Mode</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626] text-sm">
              {!overview || overview.payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#A3A3A3]">
                    No payment orders recorded yet.
                  </td>
                </tr>
              ) : (
                overview.payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#1F1F1F] transition-colors">
                    <td className="py-3.5 px-5 font-mono tabular-nums text-[#A3A3A3] whitespace-nowrap">
                      {formatDateTime(p.createdAt)}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="font-medium text-white">{p.userName || 'User'}</div>
                      <div className="text-xs text-[#A3A3A3]">{p.userEmail || p.userId}</div>
                    </td>
                    <td className="py-3.5 px-5 font-mono whitespace-nowrap">
                      <div className="text-white">{p.orderId}</div>
                      <div className="text-xs text-[#A3A3A3]">{p.paymentId || '—'}</div>
                    </td>
                    <td className="py-3.5 px-5 text-[#A3A3A3] capitalize whitespace-nowrap">
                      {p.mode}
                    </td>
                    <td
                      className={`py-3.5 px-5 font-medium capitalize whitespace-nowrap ${
                        p.status === 'verified'
                          ? 'text-[#4ADE80]'
                          : p.status === 'failed'
                            ? 'text-[#FCA5A5]'
                            : 'text-[#A3A3A3]'
                      }`}
                    >
                      {p.status}
                    </td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-right text-white whitespace-nowrap">
                      ₹{p.amountINR.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
