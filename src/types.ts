export type ChatMode = 'video' | 'text';

export type ConnectionState =
  | 'idle'
  | 'connecting'
  | 'searching'
  | 'connected'
  | 'disconnected';

export type ReportReason = 'inappropriate' | 'spam' | 'abuse' | 'other';

export type SubscriptionTier = 'free' | 'monthly' | 'pro';
export type PaidPlanId = 'monthly' | 'pro';
export type SubscriptionStatus = 'trial' | 'active' | 'expired';
export type VideoFilterId = 'none' | 'warm' | 'cool' | 'noir' | 'vivid' | 'soft';
export type Gender = 'unspecified' | 'man' | 'woman' | 'other';
export type MatchPreference = 'any' | 'man' | 'woman';
export type LegalSection = 'rules' | 'terms' | 'privacy' | 'refund' | 'contacts';

export interface SubscriptionState {
  tier: SubscriptionTier;
  isSubscribed: boolean;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  freeSecondsUsed: number;
  freeSecondsRemaining: number;
  freeTrialLimitSeconds: number;
  trialExpired: boolean;
  sandboxMode: boolean;
}

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

export interface UserPreferences {
  displayName: string;
  country: string; // 'GLOBAL' or ISO code
  interests: string[];
  mode: ChatMode;
  safeMode: boolean;
  autoRequeue: boolean;
  exactMatchOnly: boolean; // Pro-only: skip forced global fallback
  videoFilter: VideoFilterId; // Pro-only custom local video filter
  gender: Gender; // Self-identified gender for mutual preference matching
  matchPreference: MatchPreference; // Paid subscriber feature (Monthly / Pro); free users connect randomly
}

export interface PartnerProfile {
  socketId: string;
  userId?: string;
  sessionId?: string;
  displayName: string;
  country: string;
  gender?: Gender;
  interests: string[];
  sharedInterests: string[];
  mode: ChatMode;
  isPro?: boolean;
  isDemo?: boolean;
}

export interface BlockedUserRecord {
  blockedUserId: string;
  displayName: string;
  reason: ReportReason;
  note: string;
  createdAt: string;
}

export interface FavoritePartnerRecord {
  partnerId: string;
  displayName: string;
  country: string;
  isPro: boolean;
  sharedInterests: string[];
  savedAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string; // 'self' | 'system' | partner socketId
  senderName: string;
  text: string;
  timestamp: string; // ISO string
  type: 'user' | 'system' | 'reaction';
  reaction?: string;
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  fromSelf: boolean;
  leftPercent: number;
  driftX: number;
}

export interface MatchFoundPayload {
  roomId: string;
  initiator: boolean;
  partner: PartnerProfile;
}

export interface PartnerDisconnectedPayload {
  reason: 'skipped' | 'left' | 'disconnected' | 'reported' | 'trial_expired';
  message: string;
}

export interface StatsPayload {
  onlineCount: number;
  queuedCount: number;
}

export interface QueueStatusPayload {
  status: 'searching' | 'global_fallback' | 'exact_lock' | 'gender_lock';
  waitedMs: number;
  message: string;
}

export interface SignalPayload {
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

export interface IncomingChatMessagePayload {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
}

export interface IncomingReactionPayload {
  id: string;
  senderId: string;
  emoji: string;
  timestamp: string;
}
