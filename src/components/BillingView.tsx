import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { api, ApiError, formatDate, formatDateTime } from '../lib/api';
import { RazorpayTestModal } from './RazorpayTestModal';
import type { BillingStatus, CreateOrderResponse, UserProfile } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: () => void) => void;
    };
  }
}

interface BillingViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNavigateStudio: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function BillingView({
  user,
  onUserUpdated,
  onNavigateStudio,
  onNotify,
}: BillingViewProps) {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [testOrder, setTestOrder] = useState<CreateOrderResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getBillingStatus();
      setStatus(res);
      onUserUpdated(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load subscription details.');
    } finally {
      setLoading(false);
    }
  }, [onUserUpdated]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  async function handleSubscribe() {
    setError(null);
    setCreatingOrder(true);
    try {
      const order = await api.createOrder();
      if (order.mode === 'live' && order.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setError('Unable to load Razorpay Checkout. Please check your internet connection.');
          return;
        }
        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: 'Aspireya Consulting',
          description: order.planName,
          order_id: order.orderId,
          prefill: order.prefill,
          theme: { color: '#2563EB' },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await api.verifyPayment(response);
              onUserUpdated(verified.user);
              onNotify(verified.message);
              await fetchStatus();
            } catch (verifyErr) {
              setError(
                verifyErr instanceof ApiError
                  ? verifyErr.message
                  : 'Payment verification failed. Contact support if charged.',
              );
            }
          },
          modal: {
            ondismiss: () => {
              void api.markOrderFailed(order.orderId);
            },
          },
        });
        rzp.on('payment.failed', () => {
          void api.markOrderFailed(order.orderId);
          setError('Payment could not be completed. Please try again.');
        });
        rzp.open();
      } else {
        setTestOrder(order);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not initiate payment checkout.');
    } finally {
      setCreatingOrder(false);
    }
  }

  async function handleTestSuccess(paymentId: string) {
    if (!testOrder) return;
    setError(null);
    try {
      const verified = await api.verifyPayment({
        razorpay_order_id: testOrder.orderId,
        razorpay_payment_id: paymentId,
        test_checkout_signature: testOrder.testCheckoutSignature,
      });
      setTestOrder(null);
      onUserUpdated(verified.user);
      onNotify(verified.message);
      await fetchStatus();
    } catch (err) {
      setTestOrder(null);
      setError(err instanceof ApiError ? err.message : 'Server payment verification failed.');
      await fetchStatus();
    }
  }

  async function handleTestFailure() {
    if (!testOrder) return;
    try {
      await api.markOrderFailed(testOrder.orderId);
      setTestOrder(null);
      setError('Test payment was marked as failed/cancelled. Subscription was not changed.');
      await fetchStatus();
    } catch {
      setTestOrder(null);
    }
  }

  const isSubscribed = user.accessTier === 'subscribed';
  const isExpired = user.accessTier === 'expired';

  // Never render pricing/premium plans during free trial
  if (user.accessTier === 'trial') {
    return null;
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-[#262626] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-bold tracking-tight text-white leading-[1.16]">
            {isExpired ? 'Your Free Trial Has Ended' : 'Subscription Active'}
          </h1>
          <p className="mt-2 text-[16px] text-[#A3A3A3]">
            {isExpired
              ? 'Subscribe for ₹99 for 1 month to unlock AI LinkedIn caption generation again.'
              : 'Your caption studio is unlocked with active subscription access.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchStatus()}
          disabled={loading}
          className="h-10 px-4 rounded-xl border border-[#262626] bg-[#171717] hover:bg-[#1F1F1F] hover:border-[#3A3A3A] text-xs font-medium text-white flex items-center gap-1.5 self-start whitespace-nowrap transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#2A1215] border border-[#7F1D1D] text-sm leading-relaxed text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {/* EXPIRED: show ₹99 for 1 month & Subscribe Now – ₹99 */}
      {isExpired && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6 p-7 rounded-2xl border border-[#262626] bg-[#171717] card-hover flex flex-col justify-between gap-6">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#0A0A0A] border border-[#262626] flex items-center justify-center mb-4">
                <Lock className="w-5 h-5 text-[#FCA5A5]" />
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                AI caption generation is paused
              </h2>
              <p className="mt-2.5 text-[16px] leading-relaxed text-[#A3A3A3]">
                Your 30-day free trial ended on{' '}
                <span className="font-mono text-white tabular-nums">
                  {formatDate(user.trialEndsAt)}
                </span>
                . Your past captions and saved bookmarks remain safely stored in History.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-5 pt-5 border-t border-[#262626]">
              <div>
                <div className="text-xs text-[#A3A3A3]">Registered On</div>
                <div className="mt-1 font-mono text-sm font-medium text-white tabular-nums">
                  {formatDate(user.createdAt)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A3A3A3]">Trial Ended On</div>
                <div className="mt-1 font-mono text-sm font-medium text-[#FCA5A5] tabular-nums">
                  {formatDate(user.trialEndsAt)}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 p-7 rounded-2xl border border-[#3B82F6]/50 bg-[#171717] card-hover flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-2 text-sm text-[#A3A3A3]">
                <span className="font-semibold text-white">1-Month Access</span>
                <span className="text-xs text-[#60A5FA]">
                  {status?.paymentMode === 'live' ? 'Razorpay Live' : 'Test Mode'}
                </span>
              </div>
              <div className="mt-4 flex items-baseline gap-2.5">
                <span className="font-mono text-5xl font-semibold tabular-nums text-white">₹99</span>
                <span className="text-[16px] text-[#A3A3A3]">for 1 month</span>
              </div>

              <ul className="mt-6 space-y-3 text-sm text-[#D4D4D4]">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <span>Full AI caption & hashtag generation for 1 month</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <span>English, Marathi & Hindi language support</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <span>Image upload preview & opening hook alternatives</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <span>Unlocks only after server-side payment verification</span>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleSubscribe()}
                disabled={creatingOrder || loading}
                className="btn-blue-gradient w-full h-12 px-5 rounded-xl text-[16px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {creatingOrder ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Preparing checkout...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Subscribe Now – ₹99</span>
                  </>
                )}
              </button>
              <p className="text-xs text-[#A3A3A3] text-center">
                {status?.paymentMode === 'live'
                  ? 'Secured via Razorpay Checkout.'
                  : 'Currently in Test Mode until live Razorpay credentials are configured.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUBSCRIBED: hide Subscribe Now button & display expiry date */}
      {isSubscribed && (
        <div className="p-7 rounded-2xl border border-[#262626] bg-[#171717] card-hover space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-[#4ADE80]">Active Subscription</div>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Caption Studio Unlocked
              </h2>
              <p className="mt-2 text-[16px] text-[#A3A3A3] max-w-2xl">
                Thank you for subscribing. Your payment has been verified on the server and AI
                caption generation is unlocked until{' '}
                <span className="font-mono text-white tabular-nums">
                  {formatDate(user.subscriptionExpiresAt)}
                </span>
                .
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateStudio}
              className="btn-blue-gradient h-11 px-5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 self-start"
            >
              Open Caption Studio
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-5 border-t border-[#262626]">
            <div>
              <div className="text-xs text-[#A3A3A3]">Subscription Start Date</div>
              <div className="mt-1 font-mono text-sm font-medium text-white tabular-nums">
                {formatDate(user.subscriptionStartAt)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A3A3A3]">Subscription Expiry Date</div>
              <div className="mt-1 font-mono text-sm font-semibold text-[#4ADE80] tabular-nums">
                {formatDate(user.subscriptionExpiresAt)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A3A3A3]">Days Remaining</div>
              <div className="mt-1 font-mono text-sm font-medium text-white tabular-nums">
                {user.subscriptionDaysRemaining}{' '}
                {user.subscriptionDaysRemaining === 1 ? 'day' : 'days'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment History table */}
      <div className="space-y-3">
        <h3 className="font-display text-xl font-bold text-white">Payment History</h3>
        <div className="overflow-x-auto border border-[#262626] rounded-2xl bg-[#171717]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#262626] bg-[#121212] text-xs font-medium text-[#A3A3A3]">
                <th className="py-3.5 px-5 whitespace-nowrap">Date</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Order ID</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Payment ID</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Mode</th>
                <th className="py-3.5 px-5 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#A3A3A3]">
                    Loading billing records...
                  </td>
                </tr>
              ) : !status || status.payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#A3A3A3]">
                    No payment transactions yet.
                  </td>
                </tr>
              ) : (
                status.payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#1F1F1F] transition-colors">
                    <td className="py-3.5 px-5 font-mono tabular-nums text-white whitespace-nowrap">
                      {formatDateTime(p.createdAt)}
                    </td>
                    <td className="py-3.5 px-5 font-mono text-white whitespace-nowrap">
                      {p.orderId}
                    </td>
                    <td className="py-3.5 px-5 font-mono text-[#A3A3A3] whitespace-nowrap">
                      {p.paymentId || '—'}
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
      </div>

      {testOrder && (
        <RazorpayTestModal
          order={testOrder}
          onSuccess={handleTestSuccess}
          onFailure={handleTestFailure}
          onClose={() => {
            void api.markOrderFailed(testOrder.orderId);
            setTestOrder(null);
          }}
        />
      )}
    </div>
  );
}
