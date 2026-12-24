import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server, Socket } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import {
  createSubscriptionOrder,
  getSubscriptionState,
  incrementFreeTrialSeconds,
  isRazorpayConfigured,
  isValidPaidPlan,
  SERVER_PLAN_CATALOG,
  verifyAndActivateSubscription,
  verifyIdTokenSafe,
  verifyRequestUser,
} from './serverBilling';
import type { ChatMode, Gender, MatchPreference, ReportReason, SubscriptionTier } from './src/types';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GLOBAL_FALLBACK_MS = 5000;
const MAX_REPORTS_STORED = 500;
const MAX_MESSAGE_LENGTH = 600;
const MAX_NAME_LENGTH = 24;
const ALLOWED_MODES = new Set<ChatMode>(['video', 'text']);
const ALLOWED_REASONS = new Set<ReportReason>(['inappropriate', 'spam', 'abuse', 'other']);
const ALLOWED_REACTIONS = new Set<string>(['👋', '😂', '🔥', '❤️', '👏', '😮']);
const ALLOWED_COUNTRIES = new Set<string>([
  'GLOBAL', 'US', 'IN', 'GB', 'CA', 'DE', 'FR', 'JP', 'KR', 'BR',
  'AU', 'MX', 'ES', 'IT', 'NL', 'SE', 'SG', 'PH', 'NG', 'AR',
]);

const ALLOWED_GENDERS = new Set<Gender>(['unspecified', 'man', 'woman', 'other']);
const ALLOWED_MATCH_PREFS = new Set<MatchPreference>(['any', 'man', 'woman']);

interface QueueEntry {
  socketId: string;
  sessionId: string;
  userId?: string;
  billingKey: string;
  tier: SubscriptionTier;
  exactMatchOnly: boolean; // Strictly enforced only when tier === 'pro'
  gender: Gender;
  matchPreference: MatchPreference; // Strictly enforced only when tier === 'monthly' || tier === 'pro'
  blockedUserIds: Set<string>;
  displayName: string;
  country: string;
  interests: string[];
  mode: ChatMode;
  joinedAt: number;
  fallbackNotified: boolean;
}

interface ActivePair {
  roomId: string;
  partnerId: string;
  partnerSessionId: string;
  partnerUserId?: string;
  partnerName: string;
  partnerIsPro: boolean;
  billingKey: string;
  mode: ChatMode;
  startedAt: number;
}

interface ModerationReport {
  id: string;
  reporterSessionId: string;
  reportedSocketId: string;
  reportedSessionId: string;
  reason: ReportReason;
  note: string;
  createdAt: string;
}

interface SocketRateState {
  messagesWindowStart: number;
  messagesCount: number;
  reportsWindowStart: number;
  reportsCount: number;
}

const queue = new Map<string, QueueEntry>();
const activePairs = new Map<string, ActivePair>();
const sessionBySocket = new Map<string, string>();
const verifiedUidBySocket = new Map<string, string>();
const persistentBlocksBySocket = new Map<string, Set<string>>();
const blockedBySession = new Map<string, Set<string>>();
const blockedBySocket = new Map<string, Set<string>>();
const rateLimits = new Map<string, SocketRateState>();
const moderationReports: ModerationReport[] = [];

function getBillingKeyForSocket(socketId: string): string {
  const verifiedUid = verifiedUidBySocket.get(socketId);
  if (verifiedUid) return verifiedUid;
  const sessionId = sessionBySocket.get(socketId) ?? socketId;
  return `guest:${sessionId}`;
}

function sanitizeText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

function sanitizeDisplayName(raw: unknown): string {
  const cleaned = sanitizeText(raw, MAX_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : 'Stranger';
}

function sanitizeCountry(raw: unknown): string {
  if (typeof raw !== 'string') return 'GLOBAL';
  const upper = raw.trim().toUpperCase();
  return ALLOWED_COUNTRIES.has(upper) ? upper : 'GLOBAL';
}

function sanitizeGender(raw: unknown): Gender {
  if (typeof raw !== 'string') return 'unspecified';
  const lower = raw.trim().toLowerCase() as Gender;
  return ALLOWED_GENDERS.has(lower) ? lower : 'unspecified';
}

function sanitizeMatchPreference(raw: unknown): MatchPreference {
  if (typeof raw !== 'string') return 'any';
  const lower = raw.trim().toLowerCase() as MatchPreference;
  return ALLOWED_MATCH_PREFS.has(lower) ? lower : 'any';
}

function sanitizeInterests(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = sanitizeText(item, 24);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    result.push(clean);
    if (result.length >= 6) break;
  }
  return result;
}

function sanitizeSessionId(raw: unknown, fallbackSocketId: string): string {
  if (typeof raw !== 'string') return fallbackSocketId;
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{8,80}$/.test(trimmed)) return trimmed;
  return fallbackSocketId;
}

function sanitizeUserId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(trimmed)) return trimmed;
  return undefined;
}

function sanitizeBlockedUserIds(raw: unknown): Set<string> {
  const set = new Set<string>();
  if (!Array.isArray(raw)) return set;
  for (const item of raw) {
    const clean = sanitizeUserId(item);
    if (clean) {
      set.add(clean);
      if (set.size >= 200) break;
    }
  }
  return set;
}

function getSharedInterests(a: string[], b: string[]): string[] {
  const bLower = new Set(b.map((item) => item.toLowerCase()));
  return a.filter((item) => bLower.has(item.toLowerCase()));
}

function isBlockedPair(a: QueueEntry, b: QueueEntry): boolean {
  if (a.socketId === b.socketId) return true;
  if (a.sessionId === b.sessionId) return true;
  if (a.userId && b.userId && a.userId === b.userId) return true;

  if (
    (b.userId && a.blockedUserIds.has(b.userId)) ||
    a.blockedUserIds.has(b.sessionId) ||
    (a.userId && b.blockedUserIds.has(a.userId)) ||
    b.blockedUserIds.has(a.sessionId)
  ) {
    return true;
  }

  const aBlockedSessions = blockedBySession.get(a.sessionId);
  const bBlockedSessions = blockedBySession.get(b.sessionId);
  if (aBlockedSessions?.has(b.sessionId) || bBlockedSessions?.has(a.sessionId)) {
    return true;
  }

  const aBlockedSockets = blockedBySocket.get(a.socketId);
  const bBlockedSockets = blockedBySocket.get(b.socketId);
  if (aBlockedSockets?.has(b.socketId) || bBlockedSockets?.has(a.socketId)) {
    return true;
  }

  return false;
}

function addBidirectionalBlock(
  reporterSocketId: string,
  reporterSessionId: string,
  reportedSocketId: string,
  reportedSessionId: string
): void {
  const addSet = (map: Map<string, Set<string>>, key: string, val: string) => {
    let set = map.get(key);
    if (!set) {
      set = new Set<string>();
      map.set(key, set);
    }
    set.add(val);
  };

  addSet(blockedBySession, reporterSessionId, reportedSessionId);
  addSet(blockedBySession, reportedSessionId, reporterSessionId);
  addSet(blockedBySocket, reporterSocketId, reportedSocketId);
  addSet(blockedBySocket, reportedSocketId, reporterSocketId);
}

function checkRateLimit(socketId: string, kind: 'message' | 'report'): boolean {
  const now = Date.now();
  let state = rateLimits.get(socketId);
  if (!state) {
    state = {
      messagesWindowStart: now,
      messagesCount: 0,
      reportsWindowStart: now,
      reportsCount: 0,
    };
    rateLimits.set(socketId, state);
  }

  if (kind === 'message') {
    if (now - state.messagesWindowStart > 10_000) {
      state.messagesWindowStart = now;
      state.messagesCount = 0;
    }
    state.messagesCount += 1;
    return state.messagesCount <= 20;
  }

  if (now - state.reportsWindowStart > 60_000) {
    state.reportsWindowStart = now;
    state.reportsCount = 0;
  }
  state.reportsCount += 1;
  return state.reportsCount <= 5;
}

function isOriginAllowed(origin: string | undefined, requestHost: string | undefined): boolean {
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1') {
      return true;
    }
    if (requestHost && parsedOrigin.host === requestHost) {
      return true;
    }
    if (process.env.APP_URL) {
      const appUrl = new URL(process.env.APP_URL);
      if (parsedOrigin.origin === appUrl.origin) return true;
    }
    if (parsedOrigin.hostname.endsWith('.run.app')) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const httpServer = http.createServer(app);

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, undefined)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      methods: ['GET', 'POST'],
      credentials: false,
    },
    maxHttpBufferSize: 1e5,
  });

  function broadcastStats() {
    io.emit('stats:update', {
      onlineCount: io.engine.clientsCount,
      queuedCount: queue.size,
    });
  }

  function pushSubscriptionUpdateToUser(uid: string) {
    const state = getSubscriptionState(uid);
    for (const [socketId, verifiedUid] of verifiedUidBySocket.entries()) {
      if (verifiedUid === uid) {
        io.to(socketId).emit('subscription:update', state);
        const queued = queue.get(socketId);
        if (queued) {
          queued.tier = state.tier;
          if (state.tier !== 'pro') queued.exactMatchOnly = false;
          if (state.tier === 'free') queued.matchPreference = 'any';
        }
      }
    }
  }

  function disconnectPair(
    socketId: string,
    reason: 'skipped' | 'left' | 'disconnected' | 'reported' | 'trial_expired',
    notifyPartner = true
  ): ActivePair | null {
    const pair = activePairs.get(socketId);
    if (!pair) return null;

    activePairs.delete(socketId);
    const partnerPair = activePairs.get(pair.partnerId);
    if (partnerPair && partnerPair.roomId === pair.roomId) {
      activePairs.delete(pair.partnerId);
    }

    const callerSocket = io.sockets.sockets.get(socketId);
    const partnerSocket = io.sockets.sockets.get(pair.partnerId);
    callerSocket?.leave(pair.roomId);
    partnerSocket?.leave(pair.roomId);

    if (notifyPartner && partnerSocket) {
      const messageMap = {
        skipped: 'Stranger skipped to the next chat.',
        left: 'Stranger left the conversation.',
        disconnected: 'Stranger disconnected.',
        reported: 'This session has ended.',
        trial_expired: 'Stranger disconnected.',
      };
      partnerSocket.emit('partner:disconnected', {
        reason,
        message: messageMap[reason],
      });
    }

    return pair;
  }

  function pairEntries(a: QueueEntry, b: QueueEntry) {
    queue.delete(a.socketId);
    queue.delete(b.socketId);

    const socketA = io.sockets.sockets.get(a.socketId);
    const socketB = io.sockets.sockets.get(b.socketId);
    if (!socketA || !socketB) {
      if (socketA) queue.set(a.socketId, a);
      if (socketB) queue.set(b.socketId, b);
      return;
    }

    const roomId = `room_${crypto.randomBytes(10).toString('hex')}`;
    socketA.join(roomId);
    socketB.join(roomId);

    const aIsPro = getSubscriptionState(a.billingKey).tier === 'pro';
    const bIsPro = getSubscriptionState(b.billingKey).tier === 'pro';

    const now = Date.now();
    activePairs.set(a.socketId, {
      roomId,
      partnerId: b.socketId,
      partnerSessionId: b.sessionId,
      partnerUserId: b.userId,
      partnerName: b.displayName,
      partnerIsPro: bIsPro,
      billingKey: a.billingKey,
      mode: a.mode,
      startedAt: now,
    });
    activePairs.set(b.socketId, {
      roomId,
      partnerId: a.socketId,
      partnerSessionId: a.sessionId,
      partnerUserId: a.userId,
      partnerName: a.displayName,
      partnerIsPro: aIsPro,
      billingKey: b.billingKey,
      mode: b.mode,
      startedAt: now,
    });

    const sharedInterests = getSharedInterests(a.interests, b.interests);

    socketA.emit('match:found', {
      roomId,
      initiator: true,
      partner: {
        socketId: b.socketId,
        userId: b.userId,
        sessionId: b.sessionId,
        displayName: b.displayName,
        country: b.country,
        gender: b.gender,
        interests: b.interests,
        sharedInterests,
        mode: b.mode,
        isPro: bIsPro, // Strictly server-verified Pro badge
      },
    });

    socketB.emit('match:found', {
      roomId,
      initiator: false,
      partner: {
        socketId: a.socketId,
        userId: a.userId,
        sessionId: a.sessionId,
        displayName: a.displayName,
        country: a.country,
        gender: a.gender,
        interests: a.interests,
        sharedInterests,
        mode: a.mode,
        isPro: aIsPro, // Strictly server-verified Pro badge
      },
    });

    broadcastStats();
  }

  function satisfiesExactLock(lockedUser: QueueEntry, other: QueueEntry): boolean {
    if (lockedUser.country !== 'GLOBAL' && other.country !== lockedUser.country) {
      return false;
    }
    if (lockedUser.interests.length > 0) {
      const shared = getSharedInterests(lockedUser.interests, other.interests);
      if (shared.length === 0) return false;
    }
    return true;
  }

  function isGenderCompatible(a: QueueEntry, b: QueueEntry): boolean {
    const aPref = a.tier !== 'free' ? a.matchPreference : 'any';
    const bPref = b.tier !== 'free' ? b.matchPreference : 'any';

    if (aPref !== 'any' && b.gender !== aPref) return false;
    if (bPref !== 'any' && a.gender !== bPref) return false;
    return true;
  }

  function computeMatchScore(a: QueueEntry, b: QueueEntry, allowGlobalFallback: boolean): number {
    if (a.mode !== b.mode) return -1;
    if (isBlockedPair(a, b)) return -1;

    // Enforce subscriber-only mutual gender preference matching (Monthly & Pro)
    if (!isGenderCompatible(a, b)) return -1;

    // Enforce Pro-only Exact Country & Multi-Interest lock on server
    if (a.tier === 'pro' && a.exactMatchOnly && !satisfiesExactLock(a, b)) {
      return -1;
    }
    if (b.tier === 'pro' && b.exactMatchOnly && !satisfiesExactLock(b, a)) {
      return -1;
    }

    const shared = getSharedInterests(a.interests, b.interests);
    const sameSpecificCountry =
      a.country !== 'GLOBAL' && b.country !== 'GLOBAL' && a.country === b.country;
    const eitherGlobal = a.country === 'GLOBAL' || b.country === 'GLOBAL';

    // Priority matchmaking queue boost for verified Pro members
    const priorityBoost = (a.tier === 'pro' ? 200 : 0) + (b.tier === 'pro' ? 200 : 0);

    if (sameSpecificCountry && shared.length > 0) {
      return 100 + shared.length * 10 + priorityBoost;
    }
    if (sameSpecificCountry) {
      return 60 + priorityBoost;
    }
    if (shared.length > 0) {
      return 40 + shared.length * 10 + priorityBoost;
    }

    if (allowGlobalFallback) {
      return (eitherGlobal ? 15 : 10) + priorityBoost;
    }

    if (
      a.country === 'GLOBAL' &&
      b.country === 'GLOBAL' &&
      a.interests.length === 0 &&
      b.interests.length === 0
    ) {
      return 20 + priorityBoost;
    }

    return -1;
  }

  function tryMatchSocket(targetId: string, forceGlobal = false): boolean {
    const target = queue.get(targetId);
    if (!target) return false;

    const sub = getSubscriptionState(target.billingKey);
    if (sub.trialExpired) {
      queue.delete(targetId);
      io.to(targetId).emit('subscription:trial-expired', sub);
      return false;
    }

    const now = Date.now();
    const targetLocked = target.tier === 'pro' && target.exactMatchOnly;
    const targetWaitedLongEnough =
      !targetLocked && (forceGlobal || now - target.joinedAt >= GLOBAL_FALLBACK_MS);

    let bestCandidate: QueueEntry | null = null;
    let bestScore = -1;
    let bestPriority = -1;
    let bestJoinedAt = Infinity;

    for (const candidate of queue.values()) {
      if (candidate.socketId === target.socketId) continue;
      const candSub = getSubscriptionState(candidate.billingKey);
      if (candSub.trialExpired) continue;

      const candLocked = candidate.tier === 'pro' && candidate.exactMatchOnly;
      const allowFallback =
        !targetLocked &&
        !candLocked &&
        (targetWaitedLongEnough || now - candidate.joinedAt >= GLOBAL_FALLBACK_MS);

      const score = computeMatchScore(target, candidate, allowFallback);
      if (score < 0) continue;

      const candPriority = candidate.tier === 'pro' ? 1 : 0;
      if (
        candPriority > bestPriority ||
        (candPriority === bestPriority && score > bestScore) ||
        (candPriority === bestPriority && score === bestScore && candidate.joinedAt < bestJoinedAt)
      ) {
        bestPriority = candPriority;
        bestScore = score;
        bestCandidate = candidate;
        bestJoinedAt = candidate.joinedAt;
      }
    }

    if (bestCandidate) {
      pairEntries(target, bestCandidate);
      return true;
    }

    return false;
  }

  let tickCount = 0;

  // 1-second sweep: 1) tick active free-trial usage timers, 2) match priority Pro queue + 5s global fallback
  const sweepTimer = setInterval(() => {
    tickCount += 1;
    const now = Date.now();

    // 1. Authoritative server-side 600s free trial consumption for active paired chats
    const expiredSockets: string[] = [];
    const tickedBillingKeys = new Set<string>();

    for (const [socketId, pair] of activePairs.entries()) {
      // Avoid double-counting if the same billingKey happens to be paired somehow
      if (tickedBillingKeys.has(pair.billingKey)) continue;
      tickedBillingKeys.add(pair.billingKey);

      const currentState = getSubscriptionState(pair.billingKey);
      if (currentState.isSubscribed) continue;

      const nextState = incrementFreeTrialSeconds(pair.billingKey, 1);
      if (nextState.trialExpired) {
        expiredSockets.push(socketId);
        io.to(socketId).emit('subscription:trial-expired', nextState);
      } else if (
        tickCount % 5 === 0 ||
        nextState.freeSecondsRemaining <= 30
      ) {
        io.to(socketId).emit('subscription:update', nextState);
      }
    }

    for (const socketId of expiredSockets) {
      queue.delete(socketId);
      disconnectPair(socketId, 'trial_expired', true);
    }

    // 2. Matchmaking sweep (Pro users processed first!)
    const waitingEntries = Array.from(queue.values()).sort((a, b) => {
      const pA = a.tier === 'pro' ? 1 : 0;
      const pB = b.tier === 'pro' ? 1 : 0;
      if (pA !== pB) return pB - pA;
      return a.joinedAt - b.joinedAt;
    });

    for (const entry of waitingEntries) {
      if (!queue.has(entry.socketId)) continue;
      const waitedMs = now - entry.joinedAt;

      if (entry.tier === 'pro' && entry.exactMatchOnly) {
        if (!entry.fallbackNotified && waitedMs >= GLOBAL_FALLBACK_MS) {
          entry.fallbackNotified = true;
          io.to(entry.socketId).emit('queue:status', {
            status: 'exact_lock',
            waitedMs,
            message: 'Pro exact match lock is active — waiting strictly for your selected filters.',
          });
        }
        tryMatchSocket(entry.socketId, false);
        continue;
      }

      if (entry.tier !== 'free' && entry.matchPreference !== 'any') {
        if (!entry.fallbackNotified && waitedMs >= GLOBAL_FALLBACK_MS) {
          entry.fallbackNotified = true;
          io.to(entry.socketId).emit('queue:status', {
            status: 'gender_lock',
            waitedMs,
            message: `Waiting for a compatible ${entry.matchPreference === 'woman' ? 'woman' : 'man'} match.`,
          });
        }
        tryMatchSocket(entry.socketId, true);
        continue;
      }

      if (waitedMs >= GLOBAL_FALLBACK_MS) {
        if (!entry.fallbackNotified) {
          entry.fallbackNotified = true;
          io.to(entry.socketId).emit('queue:status', {
            status: 'global_fallback',
            waitedMs,
            message: 'No exact match yet — expanding search to anyone available worldwide.',
          });
        }
        tryMatchSocket(entry.socketId, true);
      }
    }
  }, 1000);

  io.on('connection', async (socket: Socket) => {
    const rawSessionId = socket.handshake.auth?.sessionId;
    const sessionId = sanitizeSessionId(rawSessionId, socket.id);
    sessionBySocket.set(socket.id, sessionId);
    persistentBlocksBySocket.set(socket.id, new Set<string>());

    const rawIdToken = socket.handshake.auth?.idToken;
    if (typeof rawIdToken === 'string' && rawIdToken.length > 20) {
      const verified = await verifyIdTokenSafe(rawIdToken);
      if (verified) {
        verifiedUidBySocket.set(socket.id, verified.uid);
      }
    }

    socket.emit('subscription:update', getSubscriptionState(getBillingKeyForSocket(socket.id)));
    broadcastStats();

    socket.on('auth:token', async (payload: unknown) => {
      const data = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
      const token = typeof data.idToken === 'string' ? data.idToken : undefined;
      if (!token) {
        verifiedUidBySocket.delete(socket.id);
      } else {
        const verified = await verifyIdTokenSafe(token);
        if (verified) {
          verifiedUidBySocket.set(socket.id, verified.uid);
        }
      }
      const nextSub = getSubscriptionState(getBillingKeyForSocket(socket.id));
      socket.emit('subscription:update', nextSub);

      const queued = queue.get(socket.id);
      if (queued) {
        queued.billingKey = getBillingKeyForSocket(socket.id);
        queued.userId = verifiedUidBySocket.get(socket.id);
        queued.tier = nextSub.tier;
        if (nextSub.tier !== 'pro') queued.exactMatchOnly = false;
        if (nextSub.tier === 'free') queued.matchPreference = 'any';
      }
    });

    socket.on('moderation:sync-blocks', (payload: unknown) => {
      const data = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
      const nextBlocks = sanitizeBlockedUserIds(data.blockedUserIds);
      persistentBlocksBySocket.set(socket.id, nextBlocks);

      const queued = queue.get(socket.id);
      if (queued) {
        queued.blockedUserIds = nextBlocks;
      }
    });

    function buildAndQueueEntry(payload: unknown, defaultStatusMessage: string) {
      const data = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
      const billingKey = getBillingKeyForSocket(socket.id);
      const sub = getSubscriptionState(billingKey);

      if (sub.trialExpired) {
        queue.delete(socket.id);
        socket.emit('subscription:trial-expired', sub);
        return;
      }

      const mode: ChatMode =
        typeof data.mode === 'string' && ALLOWED_MODES.has(data.mode as ChatMode)
          ? (data.mode as ChatMode)
          : 'video';

      const blocks =
        data.blockedUserIds !== undefined
          ? sanitizeBlockedUserIds(data.blockedUserIds)
          : persistentBlocksBySocket.get(socket.id) ?? new Set<string>();
      persistentBlocksBySocket.set(socket.id, blocks);

      // Strictly enforce Pro-only exact match lock using verified server tier
      const requestedExactLock = Boolean(data.exactMatchOnly);
      const exactMatchOnly = sub.tier === 'pro' && requestedExactLock;

      // Strictly enforce subscriber-only gender preference (Monthly & Pro); free users connect randomly
      const isPaidSubscriber = sub.tier === 'monthly' || sub.tier === 'pro';
      const gender = sanitizeGender(data.gender);
      const requestedMatchPreference = sanitizeMatchPreference(data.matchPreference);
      const matchPreference: MatchPreference = isPaidSubscriber ? requestedMatchPreference : 'any';

      const entry: QueueEntry = {
        socketId: socket.id,
        sessionId: sessionBySocket.get(socket.id) ?? socket.id,
        userId: verifiedUidBySocket.get(socket.id),
        billingKey,
        tier: sub.tier,
        exactMatchOnly,
        gender,
        matchPreference,
        blockedUserIds: blocks,
        displayName: sanitizeDisplayName(data.displayName),
        country: sanitizeCountry(data.country),
        interests: sanitizeInterests(data.interests),
        mode,
        joinedAt: Date.now(),
        fallbackNotified: false,
      };

      queue.set(socket.id, entry);
      socket.emit('subscription:update', sub);
      socket.emit('queue:status', {
        status: exactMatchOnly
          ? 'exact_lock'
          : matchPreference !== 'any'
          ? 'gender_lock'
          : 'searching',
        waitedMs: 0,
        message: exactMatchOnly
          ? 'Pro exact match lock enabled — matching your chosen filters.'
          : matchPreference !== 'any'
          ? `Subscriber preference active — matching with ${matchPreference === 'woman' ? 'Women' : 'Men'}.`
          : defaultStatusMessage,
      });

      const matched = tryMatchSocket(socket.id, false);
      if (!matched) {
        broadcastStats();
      }
    }

    socket.on('queue:join', (payload: unknown) => {
      disconnectPair(socket.id, 'left', true);
      queue.delete(socket.id);
      buildAndQueueEntry(payload, 'Looking for someone with your preferences...');
    });

    socket.on('queue:leave', () => {
      queue.delete(socket.id);
      broadcastStats();
    });

    socket.on('match:next', (payload: unknown) => {
      disconnectPair(socket.id, 'skipped', true);
      queue.delete(socket.id);
      buildAndQueueEntry(payload, 'Searching for your next match...');
    });

    socket.on('match:stop', () => {
      queue.delete(socket.id);
      disconnectPair(socket.id, 'left', true);
      broadcastStats();
    });

    // WebRTC signaling relayed strictly to server-verified active partner
    socket.on('webrtc:offer', (payload: unknown) => {
      const pair = activePairs.get(socket.id);
      if (!pair || typeof payload !== 'object' || payload === null) return;
      const sdp = (payload as Record<string, unknown>).sdp;
      if (!sdp || typeof sdp !== 'object') return;
      io.to(pair.partnerId).emit('webrtc:offer', { sdp });
    });

    socket.on('webrtc:answer', (payload: unknown) => {
      const pair = activePairs.get(socket.id);
      if (!pair || typeof payload !== 'object' || payload === null) return;
      const sdp = (payload as Record<string, unknown>).sdp;
      if (!sdp || typeof sdp !== 'object') return;
      io.to(pair.partnerId).emit('webrtc:answer', { sdp });
    });

    socket.on('webrtc:ice-candidate', (payload: unknown) => {
      const pair = activePairs.get(socket.id);
      if (!pair || typeof payload !== 'object' || payload === null) return;
      const candidate = (payload as Record<string, unknown>).candidate;
      if (!candidate || typeof candidate !== 'object') return;
      io.to(pair.partnerId).emit('webrtc:ice-candidate', { candidate });
    });

    socket.on('chat:message', (payload: unknown) => {
      const pair = activePairs.get(socket.id);
      if (!pair) return;
      if (!checkRateLimit(socket.id, 'message')) return;
      if (typeof payload !== 'object' || payload === null) return;

      const data = payload as Record<string, unknown>;
      const text = sanitizeText(data.text, MAX_MESSAGE_LENGTH);
      if (!text) return;

      const clientMsgId =
        typeof data.id === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(data.id)
          ? data.id
          : `msg_${crypto.randomBytes(6).toString('hex')}`;

      const senderName = sanitizeDisplayName(data.senderName);
      io.to(pair.partnerId).emit('chat:message', {
        id: clientMsgId,
        senderId: socket.id,
        senderName,
        text,
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('chat:typing', (payload: unknown) => {
      const pair = activePairs.get(socket.id);
      if (!pair || typeof payload !== 'object' || payload === null) return;
      const isTyping = Boolean((payload as Record<string, unknown>).isTyping);
      io.to(pair.partnerId).emit('chat:typing', { isTyping });
    });

    socket.on('chat:reaction', (payload: unknown) => {
      const pair = activePairs.get(socket.id);
      if (!pair || typeof payload !== 'object' || payload === null) return;
      if (!checkRateLimit(socket.id, 'message')) return;
      const emoji = (payload as Record<string, unknown>).emoji;
      if (typeof emoji !== 'string' || !ALLOWED_REACTIONS.has(emoji)) return;

      io.to(pair.partnerId).emit('chat:reaction', {
        id: `react_${crypto.randomBytes(6).toString('hex')}`,
        senderId: socket.id,
        emoji,
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('moderation:report', (payload: unknown, ack?: (resp: { ok: boolean; error?: string }) => void) => {
      if (!checkRateLimit(socket.id, 'report')) {
        ack?.({ ok: false, error: 'Too many reports submitted. Please wait a moment.' });
        return;
      }

      const pair = activePairs.get(socket.id);
      if (!pair) {
        ack?.({ ok: false, error: 'No active session to report.' });
        return;
      }

      const data = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
      const reasonRaw = typeof data.reason === 'string' ? data.reason : 'other';
      const reason: ReportReason = ALLOWED_REASONS.has(reasonRaw as ReportReason)
        ? (reasonRaw as ReportReason)
        : 'other';
      const note = sanitizeText(data.note, 280);
      const reporterSessionId = sessionBySocket.get(socket.id) ?? socket.id;

      const report: ModerationReport = {
        id: `rep_${crypto.randomBytes(6).toString('hex')}`,
        reporterSessionId,
        reportedSocketId: pair.partnerId,
        reportedSessionId: pair.partnerSessionId,
        reason,
        note,
        createdAt: new Date().toISOString(),
      };

      moderationReports.push(report);
      if (moderationReports.length > MAX_REPORTS_STORED) {
        moderationReports.shift();
      }

      console.info(
        `[Moderation] Report logged id=${report.id} reason=${report.reason} total=${moderationReports.length}`
      );

      addBidirectionalBlock(socket.id, reporterSessionId, pair.partnerId, pair.partnerSessionId);
      const myBlocks = persistentBlocksBySocket.get(socket.id) ?? new Set<string>();
      if (pair.partnerUserId) myBlocks.add(pair.partnerUserId);
      myBlocks.add(pair.partnerSessionId);
      persistentBlocksBySocket.set(socket.id, myBlocks);

      queue.delete(socket.id);
      disconnectPair(socket.id, 'reported', true);
      broadcastStats();

      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      queue.delete(socket.id);
      disconnectPair(socket.id, 'disconnected', true);
      sessionBySocket.delete(socket.id);
      verifiedUidBySocket.delete(socket.id);
      persistentBlocksBySocket.delete(socket.id);
      rateLimits.delete(socket.id);
      broadcastStats();
    });
  });

  // ------------------------------------------------------------------
  // Subscription & Razorpay Payment REST APIs (Server-Authoritative)
  // ------------------------------------------------------------------
  app.get('/api/subscription/plans', (_req, res) => {
    res.json({
      plans: SERVER_PLAN_CATALOG,
      sandboxMode: !isRazorpayConfigured(),
    });
  });

  app.get('/api/subscription/status', async (req, res) => {
    const authUser = await verifyRequestUser(req);
    const guestSessionRaw = typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
    const billingKey = authUser
      ? authUser.uid
      : `guest:${sanitizeSessionId(guestSessionRaw, 'anonymous')}`;
    res.json(getSubscriptionState(billingKey));
  });

  app.post('/api/subscription/create-order', async (req, res) => {
    const authUser = await verifyRequestUser(req);
    if (!authUser) {
      res.status(401).json({
        error: 'Please sign in with Google, Email, or Guest account before upgrading.',
      });
      return;
    }

    const plan = req.body?.plan;
    if (!isValidPaidPlan(plan)) {
      res.status(400).json({ error: 'Invalid plan selected. Choose "monthly" or "pro".' });
      return;
    }

    try {
      // Price (39900 or 49900 paise) is computed strictly server-side from SERVER_PLAN_CATALOG
      const order = await createSubscriptionOrder(authUser.uid, plan);
      res.json(order);
    } catch (err) {
      console.error('[Billing] create-order failed:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to create checkout order.',
      });
    }
  });

  app.post('/api/subscription/verify-payment', async (req, res) => {
    const authUser = await verifyRequestUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required to verify payment.' });
      return;
    }

    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : '';
    if (!orderId) {
      res.status(400).json({ error: 'Missing orderId.' });
      return;
    }

    const result = verifyAndActivateSubscription(authUser.uid, {
      orderId,
      paymentId: typeof req.body?.paymentId === 'string' ? req.body.paymentId : undefined,
      signature: typeof req.body?.signature === 'string' ? req.body.signature : undefined,
      plan: isValidPaidPlan(req.body?.plan) ? req.body.plan : undefined,
      sandboxConfirm: Boolean(req.body?.sandboxConfirm),
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    pushSubscriptionUpdateToUser(authUser.uid);
    res.json({
      ok: true,
      subscription: result.subscription,
    });
  });

  // General health & stats endpoints
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      onlineCount: io.engine.clientsCount,
      queuedCount: queue.size,
      activePairsCount: Math.floor(activePairs.size / 2),
      sandboxPayments: !isRazorpayConfigured(),
    });
  });

  app.get('/api/stats', (_req, res) => {
    res.json({
      onlineCount: io.engine.clientsCount,
      queuedCount: queue.size,
    });
  });

  app.get('/api/reports/count', (_req, res) => {
    res.json({
      totalReports: moderationReports.length,
    });
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    const distPath = path.resolve(__dirname);
    app.get('/server.js', (_req, res) => {
      res.status(404).end();
    });
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const cleanup = () => {
    clearInterval(sweepTimer);
    io.close();
    httpServer.close();
  };
  process.on('SIGTERM', cleanup);
  process.on('SIGINT', cleanup);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `VibeGlobe server running on http://0.0.0.0:${PORT} (Razorpay: ${
        isRazorpayConfigured() ? 'LIVE' : 'SANDBOX'
      })`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start VibeGlobe server:', err);
  process.exit(1);
});
