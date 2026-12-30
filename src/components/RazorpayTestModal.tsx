import { useState } from 'react';
import { CreditCard, Loader2, ShieldCheck, Smartphone, X } from 'lucide-react';
import type { CreateOrderResponse } from '../types';

interface RazorpayTestModalProps {
  order: CreateOrderResponse;
  onSuccess: (paymentId: string) => Promise<void>;
  onFailure: () => Promise<void>;
  onClose: () => void;
}

export function RazorpayTestModal({
  order,
  onSuccess,
  onFailure,
  onClose,
}: RazorpayTestModalProps) {
  const [method, setMethod] = useState<'upi' | 'card'>('upi');
  const [processing, setProcessing] = useState<'success' | 'fail' | null>(null);

  async function handleSimulateSuccess() {
    setProcessing('success');
    const randomSuffix = Math.random().toString(36).slice(2, 12);
    const testPaymentId = `pay_test_${Date.now().toString(36)}_${randomSuffix}`;
    try {
      await onSuccess(testPaymentId);
    } finally {
      setProcessing(null);
    }
  }

  async function handleSimulateFailure() {
    setProcessing('fail');
    try {
      await onFailure();
    } finally {
      setProcessing(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="w-full max-w-md bg-[#171717] rounded-2xl border border-[#262626] overflow-hidden">
        {/* Header */}
        <div className="bg-[#0A0A0A] border-b border-[#262626] text-white px-6 py-5 flex items-start justify-between gap-4">
          <div>
            <div className="text-sm text-[#A3A3A3]">Aspireya Consulting</div>
            <h3 id="checkout-modal-title" className="font-display text-xl font-bold mt-0.5 text-white">
              {order.planName}
            </h3>
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-white">
              ₹{order.amountINR.toFixed(2)}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={processing !== null}
            aria-label="Close checkout"
            className="h-9 w-9 flex items-center justify-center rounded-xl text-[#A3A3A3] hover:text-white hover:bg-[#1F1F1F] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-[#262626] text-sm leading-relaxed text-[#D4D4D4]">
            <strong className="text-white">Test Mode Checkout:</strong> Razorpay live credentials are
            not configured yet. Your order is signed and verified server-side before activating your
            subscription.
          </div>

          <div className="text-sm text-[#A3A3A3] space-y-1.5">
            <div className="flex justify-between gap-4">
              <span>Order Reference</span>
              <span className="font-mono text-white truncate">{order.orderId}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span>Account</span>
              <span className="text-white truncate">{order.prefill.email}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span>Billing Duration</span>
              <span className="text-white tabular-nums">1 Month (30 days)</span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#262626]">
            <div className="text-sm font-medium text-white mb-2.5">
              Select test payment method
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMethod('upi')}
                className={`p-3.5 rounded-xl border text-left transition-all duration-200 ${
                  method === 'upi'
                    ? 'border-[#3B82F6] bg-[#0A0A0A] text-white'
                    : 'border-[#262626] bg-[#0A0A0A]/60 text-[#A3A3A3] hover:text-white hover:border-[#3A3A3A]'
                }`}
              >
                <Smartphone className="w-4 h-4 mb-1.5 text-[#3B82F6]" />
                <div className="text-sm font-medium">UPI / QR</div>
                <div className="text-xs text-[#A3A3A3] mt-0.5">success@razorpay</div>
              </button>
              <button
                type="button"
                onClick={() => setMethod('card')}
                className={`p-3.5 rounded-xl border text-left transition-all duration-200 ${
                  method === 'card'
                    ? 'border-[#3B82F6] bg-[#0A0A0A] text-white'
                    : 'border-[#262626] bg-[#0A0A0A]/60 text-[#A3A3A3] hover:text-white hover:border-[#3A3A3A]'
                }`}
              >
                <CreditCard className="w-4 h-4 mb-1.5 text-[#3B82F6]" />
                <div className="text-sm font-medium">Test Card</div>
                <div className="text-xs font-mono text-[#A3A3A3] mt-0.5">4111 •••• 1111</div>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={processing !== null}
              onClick={handleSimulateSuccess}
              className="btn-blue-gradient w-full h-12 px-4 rounded-xl text-[16px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {processing === 'success' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying on server...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Pay ₹{order.amountINR} (Test Success)</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={processing !== null}
              onClick={handleSimulateFailure}
              className="w-full h-10 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:bg-[#1F1F1F] hover:border-[#7F1D1D] text-sm font-medium text-[#A3A3A3] hover:text-[#FCA5A5] transition-colors disabled:opacity-60"
            >
              {processing === 'fail' ? 'Recording failure...' : 'Simulate Failed / Cancelled Payment'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
