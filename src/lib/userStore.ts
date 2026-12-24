import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  BlockedUserRecord,
  FavoritePartnerRecord,
  Gender,
  MatchPreference,
  ReportReason,
  UserPreferences,
  VideoFilterId,
} from '../types';
import {
  db,
  handleFirestoreError,
  isSafeFirestoreId,
  OperationType,
  sanitizeBlockedDisplayName,
  sanitizeCountryCode,
  sanitizeInterestsOnly,
  sanitizeNote,
  sanitizeProfileFields,
  sanitizeReason,
  toSafeFirestoreId,
} from './firebase';

export interface StoredUserProfile {
  uid: string;
  displayName: string;
  country: string;
  interests: string[];
  safeMode: boolean;
  autoRequeue: boolean;
  exactMatchOnly: boolean;
  videoFilter: VideoFilterId;
  gender: Gender;
  matchPreference: MatchPreference;
}

export async function loadUserProfile(uid: string): Promise<StoredUserProfile | null> {
  if (!isSafeFirestoreId(uid)) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const clean = sanitizeProfileFields({
      displayName: typeof data.displayName === 'string' ? data.displayName : '',
      country: typeof data.country === 'string' ? data.country : 'GLOBAL',
      interests: Array.isArray(data.interests) ? data.interests : [],
      safeMode: typeof data.safeMode === 'boolean' ? data.safeMode : true,
      autoRequeue: typeof data.autoRequeue === 'boolean' ? data.autoRequeue : false,
      exactMatchOnly: typeof data.exactMatchOnly === 'boolean' ? data.exactMatchOnly : false,
      videoFilter: typeof data.videoFilter === 'string' ? data.videoFilter : 'none',
      gender: typeof data.gender === 'string' ? data.gender : 'unspecified',
      matchPreference: typeof data.matchPreference === 'string' ? data.matchPreference : 'any',
    });
    return { uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  uid: string,
  defaults: Partial<UserPreferences>
): Promise<StoredUserProfile> {
  const existing = await loadUserProfile(uid);
  if (existing) return existing;

  const clean = sanitizeProfileFields(defaults);
  const path = `users/${uid}`;
  try {
    // Only write client-allowed preference keys (billing keys are strictly server-only in rules)
    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName: clean.displayName,
      country: clean.country,
      interests: clean.interests,
      safeMode: clean.safeMode,
      autoRequeue: clean.autoRequeue,
      exactMatchOnly: clean.exactMatchOnly,
      videoFilter: clean.videoFilter,
      gender: clean.gender,
      matchPreference: clean.matchPreference,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveUserProfile(
  uid: string,
  preferences: Partial<UserPreferences>
): Promise<StoredUserProfile> {
  const clean = sanitizeProfileFields(preferences);
  const path = `users/${uid}`;

  const existing = await loadUserProfile(uid);
  if (!existing) {
    try {
      await setDoc(doc(db, 'users', uid), {
        uid,
        displayName: clean.displayName,
        country: clean.country,
        interests: clean.interests,
        safeMode: clean.safeMode,
        autoRequeue: clean.autoRequeue,
        exactMatchOnly: clean.exactMatchOnly,
        videoFilter: clean.videoFilter,
        gender: clean.gender,
        matchPreference: clean.matchPreference,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { uid, ...clean };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  const sameInterests =
    existing.interests.length === clean.interests.length &&
    existing.interests.every((item, idx) => item === clean.interests[idx]);
  if (
    existing.displayName === clean.displayName &&
    existing.country === clean.country &&
    existing.safeMode === clean.safeMode &&
    existing.autoRequeue === clean.autoRequeue &&
    existing.exactMatchOnly === clean.exactMatchOnly &&
    existing.videoFilter === clean.videoFilter &&
    existing.gender === clean.gender &&
    existing.matchPreference === clean.matchPreference &&
    sameInterests
  ) {
    return existing;
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clean.displayName,
      country: clean.country,
      interests: clean.interests,
      safeMode: clean.safeMode,
      autoRequeue: clean.autoRequeue,
      exactMatchOnly: clean.exactMatchOnly,
      videoFilter: clean.videoFilter,
      gender: clean.gender,
      matchPreference: clean.matchPreference,
      updatedAt: serverTimestamp(),
    });
    return { uid, ...clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadBlockedUsers(uid: string): Promise<BlockedUserRecord[]> {
  if (!isSafeFirestoreId(uid)) return [];
  const path = `users/${uid}/blockedUsers`;
  try {
    const q = query(
      collection(db, 'users', uid, 'blockedUsers'),
      where('ownerUid', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    const records: BlockedUserRecord[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const createdAtIso =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      records.push({
        blockedUserId: docSnap.id,
        displayName:
          typeof data.displayName === 'string' && data.displayName.length > 0
            ? data.displayName
            : 'Stranger',
        reason: sanitizeReason(typeof data.reason === 'string' ? data.reason : 'other'),
        note: typeof data.note === 'string' ? data.note : '',
        createdAt: createdAtIso,
      });
    });
    records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addBlockedUser(
  uid: string,
  input: {
    blockedUserId: string;
    displayName: string;
    reason: ReportReason;
    note: string;
  },
  fallbackProfile?: Partial<UserPreferences>
): Promise<BlockedUserRecord | null> {
  if (!isSafeFirestoreId(uid)) return null;
  const safeTargetId = toSafeFirestoreId(input.blockedUserId);
  if (safeTargetId === uid) return null;

  await ensureUserProfile(uid, fallbackProfile ?? {});

  const safeName = sanitizeBlockedDisplayName(input.displayName);
  const safeReason = sanitizeReason(input.reason);
  const safeNote = sanitizeNote(input.note);
  const path = `users/${uid}/blockedUsers/${safeTargetId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'blockedUsers', safeTargetId), {
      ownerUid: uid,
      blockedUserId: safeTargetId,
      displayName: safeName,
      reason: safeReason,
      note: safeNote,
      createdAt: serverTimestamp(),
    });
    return {
      blockedUserId: safeTargetId,
      displayName: safeName,
      reason: safeReason,
      note: safeNote,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeBlockedUser(uid: string, blockedUserId: string): Promise<void> {
  if (!isSafeFirestoreId(uid) || !isSafeFirestoreId(blockedUserId)) return;
  const path = `users/${uid}/blockedUsers/${blockedUserId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'blockedUsers', blockedUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Pro Feature: Saved Recent Chat Partners (Favorites)
export async function loadFavoritePartners(uid: string): Promise<FavoritePartnerRecord[]> {
  if (!isSafeFirestoreId(uid)) return [];
  const path = `users/${uid}/favorites`;
  try {
    const q = query(
      collection(db, 'users', uid, 'favorites'),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const records: FavoritePartnerRecord[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const savedAtIso =
        data.savedAt instanceof Timestamp
          ? data.savedAt.toDate().toISOString()
          : new Date().toISOString();
      records.push({
        partnerId: docSnap.id,
        displayName:
          typeof data.displayName === 'string' && data.displayName.length > 0
            ? data.displayName
            : 'Stranger',
        country: sanitizeCountryCode(typeof data.country === 'string' ? data.country : 'GLOBAL'),
        isPro: Boolean(data.isPro),
        sharedInterests: Array.isArray(data.sharedInterests)
          ? sanitizeInterestsOnly(data.sharedInterests)
          : [],
        savedAt: savedAtIso,
      });
    });
    records.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFavoritePartner(
  uid: string,
  input: {
    partnerId: string;
    displayName: string;
    country: string;
    isPro: boolean;
    sharedInterests: string[];
  },
  fallbackProfile?: Partial<UserPreferences>
): Promise<FavoritePartnerRecord | null> {
  if (!isSafeFirestoreId(uid)) return null;
  const safePartnerId = toSafeFirestoreId(input.partnerId);
  if (safePartnerId === uid) return null;

  await ensureUserProfile(uid, fallbackProfile ?? {});

  const safeName = sanitizeBlockedDisplayName(input.displayName);
  const safeCountry = sanitizeCountryCode(input.country);
  const safeInterests = sanitizeInterestsOnly(input.sharedInterests);
  const path = `users/${uid}/favorites/${safePartnerId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'favorites', safePartnerId), {
      ownerUid: uid,
      partnerId: safePartnerId,
      displayName: safeName,
      country: safeCountry,
      isPro: Boolean(input.isPro),
      sharedInterests: safeInterests,
      savedAt: serverTimestamp(),
    });
    return {
      partnerId: safePartnerId,
      displayName: safeName,
      country: safeCountry,
      isPro: Boolean(input.isPro),
      sharedInterests: safeInterests,
      savedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFavoritePartner(uid: string, partnerId: string): Promise<void> {
  if (!isSafeFirestoreId(uid) || !isSafeFirestoreId(partnerId)) return;
  const path = `users/${uid}/favorites/${partnerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'favorites', partnerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
