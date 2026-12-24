import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { COUNTRIES, GENDER_OPTIONS, INTEREST_TAGS, MATCH_PREFERENCE_OPTIONS, VIDEO_FILTERS } from '../constants';
import type { Gender, MatchPreference, ReportReason, VideoFilterId } from '../types';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity probe
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// Blueprint-synchronized validation helpers
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));
const ALLOWED_INTEREST_SET = new Set(INTEREST_TAGS);
const ALLOWED_VIDEO_FILTERS = new Set<VideoFilterId>(VIDEO_FILTERS.map((f) => f.id));
const ALLOWED_GENDERS = new Set<Gender>(GENDER_OPTIONS.map((g) => g.value));
const ALLOWED_MATCH_PREFS = new Set<MatchPreference>(MATCH_PREFERENCE_OPTIONS.map((m) => m.value));
const ALLOWED_REASONS = new Set<ReportReason>(['inappropriate', 'spam', 'abuse', 'other']);

export function isSafeFirestoreId(value: string): boolean {
  return ID_PATTERN.test(value);
}

export function toSafeFirestoreId(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `id_${Date.now().toString(36)}`;
}

export function sanitizeProfileFields(input: {
  displayName?: string;
  country?: string;
  interests?: string[];
  safeMode?: boolean;
  autoRequeue?: boolean;
  exactMatchOnly?: boolean;
  videoFilter?: string;
  gender?: string;
  matchPreference?: string;
}) {
  const displayName = (input.displayName ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 24);
  const country =
    input.country && ALLOWED_COUNTRY_CODES.has(input.country) ? input.country : 'GLOBAL';
  const interests = Array.isArray(input.interests)
    ? Array.from(new Set(input.interests.filter((tag) => ALLOWED_INTEREST_SET.has(tag)))).slice(
        0,
        6
      )
    : [];
  const safeMode = typeof input.safeMode === 'boolean' ? input.safeMode : true;
  const autoRequeue = typeof input.autoRequeue === 'boolean' ? input.autoRequeue : false;
  const exactMatchOnly = typeof input.exactMatchOnly === 'boolean' ? input.exactMatchOnly : false;
  const videoFilter: VideoFilterId =
    input.videoFilter && ALLOWED_VIDEO_FILTERS.has(input.videoFilter as VideoFilterId)
      ? (input.videoFilter as VideoFilterId)
      : 'none';
  const gender: Gender =
    input.gender && ALLOWED_GENDERS.has(input.gender as Gender)
      ? (input.gender as Gender)
      : 'unspecified';
  const matchPreference: MatchPreference =
    input.matchPreference && ALLOWED_MATCH_PREFS.has(input.matchPreference as MatchPreference)
      ? (input.matchPreference as MatchPreference)
      : 'any';

  return {
    displayName,
    country,
    interests,
    safeMode,
    autoRequeue,
    exactMatchOnly,
    videoFilter,
    gender,
    matchPreference,
  };
}

export function sanitizeInterestsOnly(interests: string[]): string[] {
  if (!Array.isArray(interests)) return [];
  return Array.from(new Set(interests.filter((tag) => ALLOWED_INTEREST_SET.has(tag)))).slice(0, 6);
}

export function sanitizeCountryCode(code: string): string {
  return ALLOWED_COUNTRY_CODES.has(code) ? code : 'GLOBAL';
}

export function sanitizeReason(reason: string): ReportReason {
  return ALLOWED_REASONS.has(reason as ReportReason) ? (reason as ReportReason) : 'other';
}

export function sanitizeBlockedDisplayName(name: string): string {
  const cleaned = name.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 24);
  return cleaned.length > 0 ? cleaned : 'Stranger';
}

export function sanitizeNote(note: string): string {
  return note.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 280);
}
