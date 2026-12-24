import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { Request } from 'express';
import type { PaidPlanId, SubscriptionState, SubscriptionStatus, SubscriptionTier } from './src/types';

export const FREE_TRIAL_LIMIT_SECONDS = 600;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const SERVER_PLAN_CATALOG: Record<
  PaidPlanId,
  { id: PaidPlanId; name: string; amountPaise: number; amountInr: number; currency: 'INR' }
> = {
  monthly: {
    id: 'monthly',
    name: 'Monthly Plan',
    amountPaise: 39900,
    amountInr: 399,
    currency: 'INR',
  },
  pro: {
    id: 'pro',
    name: 'Pro Plan',
    amountPaise: 49900,
    amountInr: 499,
    currency: 'INR',
  },
};

interface BillingRecord {
  key: string; // Firebase uid or "guest:<sessionId>"
  tier: SubscriptionTier;
  isSubscribed: boolean;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  freeSecondsUsed: number;
  updatedAt: string;
}

interface PendingOrder {
  orderId: string;
  uid: string;
  plan: PaidPlanId;
  amountPaise: number;
  sandbox: boolean;
  consumed: boolean;
  createdAt: number;
}

// Initialize firebase-admin strictly for stateless ID token verification (zero IAM needed).
let firebaseProjectId = 'conductive-road-q3zd3';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (typeof parsed.projectId === 'string' && parsed.projectId.length > 0) {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch {
  // Use default project ID fallback
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseProjectId });

const adminAuth = getAuth(adminApp);

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_ID.trim().length > 0 &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_KEY_SECRET.trim().length > 0
  );
}

const billingFilePath = path.resolve(process.cwd(), '.vibeglobe_billing.json');
const billingMap = new Map<string, BillingRecord>();
const pendingOrders = new Map<string, PendingOrder>();

function loadBillingStore(): void {
  try {
    if (!fs.existsSync(billingFilePath)) return;
    const raw = JSON.parse(fs.readFileSync(billingFilePath, 'utf8'));
    if (raw && typeof raw === 'object') {
      for (const [key, val] of Object.entries(raw)) {
        if (val && typeof val === 'object') {
          const rec = val as BillingRecord;
          billingMap.set(key, {
            key,
            tier: rec.tier === 'pro' || rec.tier === 'monthly' ? rec.tier : 'free',
            isSubscribed: Boolean(rec.isSubscribed),
            subscriptionStatus:
              rec.subscriptionStatus === 'active' || rec.subscriptionStatus === 'expired'
                ? rec.subscriptionStatus
                : 'trial',
            subscriptionExpiresAt:
              typeof rec.subscriptionExpiresAt === 'string' ? rec.subscriptionExpiresAt : null,
            freeSecondsUsed:
              typeof rec.freeSecondsUsed === 'number' && Number.isFinite(rec.freeSecondsUsed)
                ? Math.max(0, Math.floor(rec.freeSecondsUsed))
                : 0,
            updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString(),
          });
        }
      }
    }
  } catch {
    // Start clean if file cannot be read
  }
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleBillingFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      const obj: Record<string, BillingRecord> = {};
      for (const [key, value] of billingMap.entries()) {
        obj[key] = value;
      }
      fs.writeFileSync(billingFilePath, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // Ignore write failures in read-only runtimes
    }
  }, 1500);
}

loadBillingStore();

export async function verifyIdTokenSafe(token: string | undefined): Promise<{
  uid: string;
  isAnonymous: boolean;
} | null> {
  if (!token || typeof token !== 'string' || token.length < 20) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid) return null;
    const provider = decoded.firebase?.sign_in_provider;
    return {
      uid: decoded.uid,
      isAnonymous: provider === 'anonymous',
    };
  } catch {
    return null;
  }
}

export async function verifyRequestUser(req: Request): Promise<{
  uid: string;
  isAnonymous: boolean;
} | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return verifyIdTokenSafe(token);
}

function getOrCreateRecord(billingKey: string): BillingRecord {
  let rec = billingMap.get(billingKey);
  if (!rec) {
    rec = {
      key: billingKey,
      tier: 'free',
      isSubscribed: false,
      subscriptionStatus: 'trial',
      subscriptionExpiresAt: null,
      freeSecondsUsed: 0,
      updatedAt: new Date().toISOString(),
    };
    billingMap.set(billingKey, rec);
  }
  return rec;
}

export function getSubscriptionState(billingKey: string): SubscriptionState {
  const rec = getOrCreateRecord(billingKey);

  // Check expiration for paid subscriptions
  if (rec.isSubscribed && rec.subscriptionExpiresAt) {
    const expiresMs = Date.parse(rec.subscriptionExpiresAt);
    if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
      rec.isSubscribed = false;
      rec.tier = 'free';
      rec.subscriptionStatus = 'expired';
      rec.updatedAt = new Date().toISOString();
      scheduleBillingFlush();
    }
  }

  const freeSecondsRemaining = Math.max(0, FREE_TRIAL_LIMIT_SECONDS - rec.freeSecondsUsed);
  const trialExpired = !rec.isSubscribed && freeSecondsRemaining <= 0;

  if (!rec.isSubscribed) {
    rec.subscriptionStatus = trialExpired ? 'expired' : 'trial';
  }

  return {
    tier: rec.isSubscribed ? rec.tier : 'free',
    isSubscribed: rec.isSubscribed,
    subscriptionStatus: rec.subscriptionStatus,
    subscriptionExpiresAt: rec.subscriptionExpiresAt,
    freeSecondsUsed: rec.freeSecondsUsed,
    freeSecondsRemaining,
    freeTrialLimitSeconds: FREE_TRIAL_LIMIT_SECONDS,
    trialExpired,
    sandboxMode: !isRazorpayConfigured(),
  };
}

export function incrementFreeTrialSeconds(billingKey: string, deltaSeconds = 1): SubscriptionState {
  const rec = getOrCreateRecord(billingKey);
  const current = getSubscriptionState(billingKey);
  if (!current.isSubscribed && deltaSeconds > 0) {
    rec.freeSecondsUsed = Math.min(FREE_TRIAL_LIMIT_SECONDS + 1, rec.freeSecondsUsed + deltaSeconds);
    if (rec.freeSecondsUsed >= FREE_TRIAL_LIMIT_SECONDS) {
      rec.subscriptionStatus = 'expired';
    }
    rec.updatedAt = new Date().toISOString();
    scheduleBillingFlush();
  }
  return getSubscriptionState(billingKey);
}

export function isValidPaidPlan(plan: unknown): plan is PaidPlanId {
  return plan === 'monthly' || plan === 'pro';
}

export async function createSubscriptionOrder(
  uid: string,
  plan: PaidPlanId
): Promise<{
  orderId: string;
  amount: number;
  amountInr: number;
  currency: 'INR';
  plan: PaidPlanId;
  planName: string;
  keyId: string | null;
  sandbox: boolean;
}> {
  const planSpec = SERVER_PLAN_CATALOG[plan];

  // Live Razorpay order creation when keys are configured
  if (isRazorpayConfigured()) {
    const keyId = process.env.RAZORPAY_KEY_ID!.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: planSpec.amountPaise,
        currency: planSpec.currency,
        receipt: `vg_${plan}_${crypto.randomBytes(6).toString('hex')}`,
        notes: {
          uid,
          plan,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => 'Razorpay API error');
      throw new Error(`Could not create Razorpay order (${response.status}): ${errText}`);
    }

    const orderData = (await response.json()) as { id?: string; amount?: number };
    if (!orderData.id) {
      throw new Error('Razorpay returned an invalid order response.');
    }

    pendingOrders.set(orderData.id, {
      orderId: orderData.id,
      uid,
      plan,
      amountPaise: planSpec.amountPaise,
      sandbox: false,
      consumed: false,
      createdAt: Date.now(),
    });

    return {
      orderId: orderData.id,
      amount: planSpec.amountPaise,
      amountInr: planSpec.amountInr,
      currency: planSpec.currency,
      plan,
      planName: planSpec.name,
      keyId,
      sandbox: false,
    };
  }

  // Sandbox / Test Order fallback when Razorpay env vars are not configured
  const orderId = `order_sbx_${plan}_${crypto.randomBytes(8).toString('hex')}`;
  pendingOrders.set(orderId, {
    orderId,
    uid,
    plan,
    amountPaise: planSpec.amountPaise,
    sandbox: true,
    consumed: false,
    createdAt: Date.now(),
  });

  return {
    orderId,
    amount: planSpec.amountPaise,
    amountInr: planSpec.amountInr,
    currency: planSpec.currency,
    plan,
    planName: planSpec.name,
    keyId: null,
    sandbox: true,
  };
}

export function verifyAndActivateSubscription(
  uid: string,
  payload: {
    orderId: string;
    paymentId?: string;
    signature?: string;
    plan?: PaidPlanId;
    sandboxConfirm?: boolean;
  }
): { ok: true; subscription: SubscriptionState } | { ok: false; error: string } {
  const order = pendingOrders.get(payload.orderId);
  if (!order) {
    return { ok: false, error: 'Order not found or expired. Please start checkout again.' };
  }
  if (order.uid !== uid) {
    return { ok: false, error: 'This order does not belong to the signed-in account.' };
  }
  if (order.consumed) {
    return { ok: false, error: 'This order has already been redeemed.' };
  }
  if (payload.plan && payload.plan !== order.plan) {
    return { ok: false, error: 'Selected plan does not match the created order.' };
  }

  if (order.sandbox) {
    // Never allow sandbox confirmation when live Razorpay credentials are configured
    if (isRazorpayConfigured()) {
      return { ok: false, error: 'Sandbox confirmation is disabled while live Razorpay keys are configured.' };
    }
    if (!payload.sandboxConfirm) {
      return { ok: false, error: 'Sandbox payment was not confirmed.' };
    }
  } else {
    const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!secret) {
      return { ok: false, error: 'Server payment secret is not configured.' };
    }
    if (!payload.paymentId || !payload.signature) {
      return { ok: false, error: 'Missing Razorpay payment ID or signature.' };
    }
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${order.orderId}|${payload.paymentId}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    const providedBuf = Buffer.from(payload.signature, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return { ok: false, error: 'Payment signature verification failed.' };
    }
  }

  order.consumed = true;
  const expiresAt = new Date(Date.now() + THIRTY_DAYS_MS).toISOString();
  const rec = getOrCreateRecord(uid);
  rec.tier = order.plan;
  rec.isSubscribed = true;
  rec.subscriptionStatus = 'active';
  rec.subscriptionExpiresAt = expiresAt;
  rec.updatedAt = new Date().toISOString();
  scheduleBillingFlush();

  return {
    ok: true,
    subscription: getSubscriptionState(uid),
  };
}
