import React, { useState } from 'react';
import {
  Check,
  Crown,
  Loader2,
  LogOut,
  ShieldCheck,
  X,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { SUBSCRIPTION_PLANS } from '../constants';
import type { PaidPlanId, SubscriptionState } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

interface PendingSandboxOrder {
  orderId: string;
  plan: PaidPlanId;
  planName: string;
  amountInr: number;
}

interface PricingModalProps {
  open: boolean;
  locked: boolean; // True when 10-minute free trial expired & not subscribed
  isSignedIn: boolean;
  userEmail?: string | null;
  userDisplayName?: string;
  subscription: SubscriptionState;
  getIdToken: () => Promise<string | null>;
  onClose: () => void;
  onRequireSignIn: () => void;
  onLogOut: () => void;
  onSubscriptionUpdated: (next: SubscriptionState, plan: PaidPlanId) => void;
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

export const PricingModal: React.FC<PricingModalProps> = ({
  open,
  locked,
  isSignedIn,
  userEmail,
  userDisplayName,
  subscription,
  getIdToken,
  onClose,
  onRequireSignIn,
  onLogOut,
  onSubscriptionUpdated,
}) => {
  const [busyPlan, setBusyPlan] = useState<PaidPlanId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sandboxOrder, setSandboxOrder] = useState<PendingSandboxOrder | null>(null);
  const [verifyingSandbox, setVerifyingSandbox] = useState(false);

  if (!open) return null;

  const monthlyPlan = SUBSCRIPTION_PLANS.monthly;
  const proPlan = SUBSCRIPTION_PLANS.pro;

  const startCheckout = async (plan: PaidPlanId) => {
    setError(null);
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }

    setBusyPlan(plan);
    try {
      const token = await getIdToken();
      if (!token) {
        onRequireSignIn();
        return;
      }

      const orderResp = await fetch('/api/subscription/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan }),
      });

      const orderData = await orderResp.json();
      if (!orderResp.ok) {
        throw new Error(orderData.error || 'Could not start checkout.');
      }

      // Sandbox / Test Mode fallback ONLY when Razorpay env keys are not set on the server
      if (orderData.sandbox) {
        setSandboxOrder({
          orderId: orderData.orderId,
          plan: orderData.plan,
          planName: orderData.planName || SUBSCRIPTION_PLANS[plan].name,
          amountInr: orderData.amountInr || SUBSCRIPTION_PLANS[plan].priceInr,
        });
        return;
      }

      // Live Razorpay Checkout flow
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout. Check your network connection.');
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'VibeGlobe',
        description: `${orderData.planName} — 30 days access`,
        order_id: orderData.orderId,
        prefill: {
          name: userDisplayName || '',
          email: userEmail || '',
        },
        theme: { color: plan === 'pro' ? '#10B981' : '#4F46E5' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyToken = await getIdToken();
            const verifyResp = await fetch('/api/subscription/verify-payment', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${verifyToken}`,
              },
              body: JSON.stringify({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
                plan,
              }),
            });
            const verifyData = await verifyResp.json();
            if (!verifyResp.ok || !verifyData.ok) {
              throw new Error(verifyData.error || 'Payment verification failed.');
            }
            onSubscriptionUpdated(verifyData.subscription, plan);
            onClose();
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error ? verifyErr.message : 'Payment verification failed.'
            );
          }
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate checkout.');
    } finally {
      setBusyPlan(null);
    }
  };

  const confirmSandboxPayment = async () => {
    if (!sandboxOrder) return;
    setError(null);
    setVerifyingSandbox(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Please sign in again to complete checkout.');

      const verifyResp = await fetch('/api/subscription/verify-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderId: sandboxOrder.orderId,
          plan: sandboxOrder.plan,
          sandboxConfirm: true,
        }),
      });
      const verifyData = await verifyResp.json();
      if (!verifyResp.ok || !verifyData.ok) {
        throw new Error(verifyData.error || 'Could not confirm test payment.');
      }

      const chosenPlan = sandboxOrder.plan;
      setSandboxOrder(null);
      onSubscriptionUpdated(verifyData.subscription, chosenPlan);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test payment failed.');
    } finally {
      setVerifyingSandbox(false);
    }
  };

  const renderPlanCard = (planId: PaidPlanId) => {
    const plan = planId === 'monthly' ? monthlyPlan : proPlan;
    const isPro = planId === 'pro';
    const isCurrentTier = subscription.isSubscribed && subscription.tier === planId;
    const isDowngrade = subscription.isSubscribed && subscription.tier === 'pro' && planId === 'monthly';
    const buttonDisabled = busyPlan !== null || isCurrentTier || isDowngrade;

    const buttonText = isCurrentTier
      ? 'Current Plan'
      : isDowngrade
      ? 'Included in Pro'
      : subscription.tier === 'monthly' && isPro
      ? 'Upgrade to Pro (₹499)'
      : plan.ctaLabel;

    return (
      <div
        key={plan.id}
        className={`relative flex flex-col rounded-2xl border p-6 transition-transform duration-200 ${
          isPro
            ? 'border-indigo-400/70 bg-gradient-to-b from-[#161E35] via-[#111827] to-[#0E1726] shadow-[0_0_40px_-10px_rgba(99,102,241,0.45),0_0_24px_-12px_rgba(16,185,129,0.35)]'
            : 'border-[#1F2937] bg-[#0B0F19]/90'
        }`}
      >
        {isPro && (
          <div className="absolute -top-3 left-6 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 px-3 py-1 text-[11px] font-bold tracking-wide text-white shadow-lg">
            <Crown className="h-3.5 w-3.5" />
            <span>Recommended · Best Value</span>
          </div>
        )}

        <div className="mt-1 flex items-baseline justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-white">{plan.name}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{plan.tagline}</p>
          </div>
        </div>

        <div className="mt-5 flex items-baseline gap-1.5 border-b border-[#1F2937] pb-5">
          <span className="font-display text-4xl font-bold text-white tabular-nums">
            ₹{plan.priceInr}
          </span>
          <span className="text-sm text-slate-400">/ month</span>
          {isPro && (
            <span className="ml-auto text-xs font-medium text-emerald-400">
              +₹100 over Monthly
            </span>
          )}
        </div>

        <ul className="mt-5 flex-1 space-y-3 text-sm text-slate-300">
          {plan.features.map((feature, idx) => (
            <li key={feature} className="flex items-start gap-2.5">
              <Check
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  isPro
                    ? idx === 0
                      ? 'text-indigo-400'
                      : 'text-emerald-400'
                    : 'text-indigo-400'
                }`}
              />
              <span>{feature}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          disabled={buttonDisabled}
          onClick={() => void startCheckout(plan.id)}
          className={`mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
            isPro
              ? 'bg-emerald-500 text-[#0B0F19] hover:bg-emerald-400'
              : 'bg-indigo-600 text-white hover:bg-indigo-500'
          }`}
        >
          {busyPlan === plan.id && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{buttonText}</span>
        </button>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pricing-modal-title"
      onClick={() => {
        if (!locked && !sandboxOrder) onClose();
      }}
    >
      <div
        className="relative my-auto w-full max-w-3xl rounded-2xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            {locked ? (
              <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                <Clock className="h-3.5 w-3.5" />
                <span>10-minute free trial completed</span>
              </div>
            ) : (
              <div className="mb-2 text-xs font-medium text-emerald-400">
                VibeGlobe Memberships · 30-day access
              </div>
            )}
            <h2 id="pricing-modal-title" className="font-display text-2xl font-bold text-white sm:text-3xl">
              {locked
                ? 'Choose a plan to keep chatting'
                : subscription.tier === 'monthly'
                ? 'Upgrade your VibeGlobe plan'
                : 'Go unlimited on VibeGlobe'}
            </h2>
            <p className="mt-1.5 max-w-xl text-sm text-slate-400">
              {locked
                ? 'Your 10-minute free trial has ended. Select Monthly (₹399) or Pro (₹499) to immediately unlock unlimited global chat.'
                : 'Prices are calculated and verified securely on the server in INR via Razorpay.'}
            </p>
          </div>

          {!locked && (
            <button
              type="button"
              onClick={() => {
                setSandboxOrder(null);
                onClose();
              }}
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              aria-label="Close pricing modal"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Sandbox Test Payment Confirmation View */}
        {sandboxOrder ? (
          <div className="mt-6 rounded-2xl border border-amber-500/40 bg-[#0B0F19] p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
              <ShieldCheck className="h-5 w-5" />
              <span>Sandbox / Test Payment Mode</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Razorpay API keys are not configured on this server, so you can test the full checkout and server verification flow safely in sandbox mode.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1F2937] bg-[#111827] px-4 py-3 text-sm">
              <div>
                <div className="font-semibold text-white">{sandboxOrder.planName}</div>
                <div className="font-mono text-xs text-slate-400">Order: {sandboxOrder.orderId}</div>
              </div>
              <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                ₹{sandboxOrder.amountInr}
              </div>
            </div>

            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={verifyingSandbox}
                onClick={() => setSandboxOrder(null)}
                className="rounded-xl border border-[#1F2937] px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white"
              >
                Back to plans
              </button>
              <button
                type="button"
                disabled={verifyingSandbox}
                onClick={() => void confirmSandboxPayment()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-[#0B0F19] transition-colors hover:bg-emerald-400 disabled:opacity-60"
              >
                {verifyingSandbox && <Loader2 className="h-4 w-4 animate-spin" />}
                Complete Test Payment (₹{sandboxOrder.amountInr})
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Side-by-side 2-card pricing comparison */}
            <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
              {renderPlanCard('monthly')}
              {renderPlanCard('pro')}
            </div>

            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </>
        )}

        {/* Footer with accessible Log Out button & Sandbox hint */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#1F2937] pt-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>
              {subscription.sandboxMode
                ? 'Sandbox mode active · Razorpay live keys not set'
                : 'Secured by Razorpay · 30-day billing cycle'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onLogOut}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Log Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="font-medium text-indigo-400 hover:text-indigo-300"
              >
                Sign in to link subscription
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
