/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { CheckCircle2, Info, AlertCircle } from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { AuthModal } from './components/AuthModal';
import { ChatRoom } from './components/ChatRoom';
import { GuidelinesModal } from './components/GuidelinesModal';
import { LegalModal } from './components/LegalModal';
import { Lobby } from './components/Lobby';
import { MediaCheckModal } from './components/MediaCheckModal';
import { PricingModal } from './components/PricingModal';
import { ReportModal } from './components/ReportModal';
import { FREE_TRIAL_SECONDS } from './constants';
import { getOrCreateTabSessionId, useVibeGlobe } from './hooks/useVibeGlobe';
import { auth } from './lib/firebase';
import {
  addBlockedUser,
  addFavoritePartner,
  ensureUserProfile,
  loadBlockedUsers,
  loadFavoritePartners,
  removeBlockedUser,
  removeFavoritePartner,
  saveUserProfile,
} from './lib/userStore';
import type {
  BlockedUserRecord,
  ChatMode,
  FavoritePartnerRecord,
  LegalSection,
  PaidPlanId,
  ReportReason,
  SubscriptionState,
  UserPreferences,
} from './types';

const LEGAL_SECTIONS: LegalSection[] = ['rules', 'terms', 'privacy', 'refund', 'contacts'];

const PREFS_STORAGE_KEY = 'vibeglobe_preferences_v1';
const TERMS_STORAGE_KEY = 'vibeglobe_guidelines_accepted_v1';

const INITIAL_SUBSCRIPTION: SubscriptionState = {
  tier: 'free',
  isSubscribed: false,
  subscriptionStatus: 'trial',
  subscriptionExpiresAt: null,
  freeSecondsUsed: 0,
  freeSecondsRemaining: FREE_TRIAL_SECONDS,
  freeTrialLimitSeconds: FREE_TRIAL_SECONDS,
  trialExpired: false,
  sandboxMode: true,
};

interface ToastState {
  id: number;
  message: string;
  variant: 'info' | 'success' | 'error';
}

function loadInitialPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName.slice(0, 24) : '',
        country: typeof parsed.country === 'string' ? parsed.country : 'GLOBAL',
        interests: Array.isArray(parsed.interests) ? parsed.interests.slice(0, 6) : [],
        mode: parsed.mode === 'text' ? 'text' : 'video',
        safeMode: typeof parsed.safeMode === 'boolean' ? parsed.safeMode : true,
        autoRequeue: typeof parsed.autoRequeue === 'boolean' ? parsed.autoRequeue : false,
        exactMatchOnly: typeof parsed.exactMatchOnly === 'boolean' ? parsed.exactMatchOnly : false,
        videoFilter: typeof parsed.videoFilter === 'string' ? parsed.videoFilter : 'none',
        gender:
          parsed.gender === 'man' || parsed.gender === 'woman' || parsed.gender === 'other'
            ? parsed.gender
            : 'unspecified',
        matchPreference:
          parsed.matchPreference === 'man' || parsed.matchPreference === 'woman'
            ? parsed.matchPreference
            : 'any',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    displayName: '',
    country: 'GLOBAL',
    interests: [],
    mode: 'video',
    safeMode: true,
    autoRequeue: false,
    exactMatchOnly: false,
    videoFilter: 'none',
    gender: 'unspecified',
    matchPreference: 'any',
  };
}

function loadGuidelinesAccepted(): boolean {
  try {
    return window.localStorage.getItem(TERMS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(loadInitialPreferences);
  const [guidelinesAccepted, setGuidelinesAccepted] = useState<boolean>(loadGuidelinesAccepted);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [guidelinesOpen, setGuidelinesOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalSection>('rules');
  const [reportOpen, setReportOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [favorites, setFavorites] = useState<FavoritePartnerRecord[]>([]);
  const [profileSyncing, setProfileSyncing] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionState>(INITIAL_SUBSCRIPTION);

  const preferencesRef = useRef(preferences);
  const profileLoadedForUidRef = useRef<string | null>(null);
  const saveDebounceRef = useRef<number | null>(null);
  preferencesRef.current = preferences;

  const openLegalSection = useCallback((section: LegalSection) => {
    setLegalTab(section);
    setLegalOpen(true);
    try {
      window.history.replaceState(null, '', `#${section}`);
    } catch {
      // Ignore history errors
    }
  }, []);

  const closeLegalModal = useCallback(() => {
    setLegalOpen(false);
    try {
      if (LEGAL_SECTIONS.includes(window.location.hash.slice(1) as LegalSection)) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch {
      // Ignore history errors
    }
  }, []);

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.slice(1).toLowerCase() as LegalSection;
      if (LEGAL_SECTIONS.includes(hash)) {
        setLegalTab(hash);
        setLegalOpen(true);
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const showToast = useCallback((message: string, variant: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, message, variant });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  const persistPreferencesLocal = useCallback((next: UserPreferences) => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const fetchSubscriptionStatus = useCallback(async (token: string | null) => {
    try {
      const sessionId = getOrCreateTabSessionId();
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const resp = await fetch(`/api/subscription/status?sessionId=${encodeURIComponent(sessionId)}`, {
        headers,
      });
      if (resp.ok) {
        const data = (await resp.json()) as SubscriptionState;
        setSubscription(data);
        if (data.trialExpired && !data.isSubscribed) {
          setPricingModalOpen(true);
        }
      }
    } catch {
      // Leave current state intact if offline
    }
  }, []);

  const getFreshIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      const token = await auth.currentUser.getIdToken();
      setIdToken(token);
      return token;
    } catch {
      return null;
    }
  }, []);

  // Auth Readiness Gate + load saved profile, block list, favorites, and authoritative subscription
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIdToken(null);
        profileLoadedForUidRef.current = null;
        setBlockedUsers([]);
        setFavorites([]);
        void fetchSubscriptionStatus(null);
        return;
      }

      const freshToken = await nextUser.getIdToken().catch(() => null);
      setIdToken(freshToken);
      void fetchSubscriptionStatus(freshToken);

      try {
        const [profile, blocks, favs] = await Promise.all([
          ensureUserProfile(nextUser.uid, preferencesRef.current),
          loadBlockedUsers(nextUser.uid),
          loadFavoritePartners(nextUser.uid),
        ]);

        profileLoadedForUidRef.current = nextUser.uid;
        setBlockedUsers(blocks);
        setFavorites(favs);

        if (!nextUser.isAnonymous && profile) {
          setPreferences((prev) => {
            const merged: UserPreferences = {
              ...prev,
              displayName: profile.displayName,
              country: profile.country,
              interests: profile.interests,
              safeMode: profile.safeMode,
              autoRequeue: profile.autoRequeue,
              exactMatchOnly: profile.exactMatchOnly,
              videoFilter: profile.videoFilter,
              gender: profile.gender,
              matchPreference: profile.matchPreference,
            };
            persistPreferencesLocal(merged);
            return merged;
          });
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
        showToast('Signed in, but could not load saved preferences from Firestore.', 'error');
      }
    });

    return () => {
      unsubscribe();
      if (saveDebounceRef.current !== null) window.clearTimeout(saveDebounceRef.current);
    };
  }, [fetchSubscriptionStatus, persistPreferencesLocal, showToast]);

  const flushProfileSave = useCallback(
    async (uid: string, prefsToSave: UserPreferences, notifyOnSuccess = false) => {
      setProfileSyncing(true);
      try {
        await saveUserProfile(uid, prefsToSave);
        if (notifyOnSuccess) {
          showToast('Profile preferences saved to your account.', 'success');
        }
      } catch (err) {
        console.error('Failed to save user profile:', err);
        showToast('Could not save preferences to Firestore.', 'error');
      } finally {
        setProfileSyncing(false);
      }
    },
    [showToast]
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...patch };
        persistPreferencesLocal(next);

        if (user && !user.isAnonymous && profileLoadedForUidRef.current === user.uid) {
          if (saveDebounceRef.current !== null) window.clearTimeout(saveDebounceRef.current);
          saveDebounceRef.current = window.setTimeout(() => {
            void flushProfileSave(user.uid, next, false);
          }, 1200);
        }

        return next;
      });
    },
    [flushProfileSave, persistPreferencesLocal, user]
  );

  const handleToggleGuidelines = useCallback((checked: boolean) => {
    setGuidelinesAccepted(checked);
    try {
      window.localStorage.setItem(TERMS_STORAGE_KEY, String(checked));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const blockedUserIds = useMemo(
    () => blockedUsers.map((entry) => entry.blockedUserId),
    [blockedUsers]
  );

  const handleBlockReported = useCallback(
    async (info: {
      blockedUserId: string;
      displayName: string;
      reason: ReportReason;
      note: string;
    }) => {
      if (!user) return;
      try {
        const saved = await addBlockedUser(user.uid, info, preferencesRef.current);
        if (saved) {
          setBlockedUsers((prev) => {
            const filtered = prev.filter((item) => item.blockedUserId !== saved.blockedUserId);
            return [saved, ...filtered];
          });
        }
      } catch (err) {
        console.error('Failed to persist block record:', err);
        showToast('Blocked for this session, but could not save to your block list.', 'error');
      }
    },
    [showToast, user]
  );

  const handleUnblock = useCallback(
    async (blockedUserId: string) => {
      if (!user) return;
      try {
        await removeBlockedUser(user.uid, blockedUserId);
        setBlockedUsers((prev) => prev.filter((item) => item.blockedUserId !== blockedUserId));
        showToast('User removed from your blocked list.', 'success');
      } catch (err) {
        console.error('Failed to unblock user:', err);
        showToast('Could not remove user from blocked list.', 'error');
      }
    },
    [showToast, user]
  );

  const handleRemoveFavorite = useCallback(
    async (partnerId: string) => {
      if (!user) return;
      try {
        await removeFavoritePartner(user.uid, partnerId);
        setFavorites((prev) => prev.filter((item) => item.partnerId !== partnerId));
        showToast('Removed partner from favorites.', 'info');
      } catch {
        showToast('Could not remove favorite partner.', 'error');
      }
    },
    [showToast, user]
  );

  const handleSignOut = useCallback(async () => {
    try {
      if (saveDebounceRef.current !== null) {
        window.clearTimeout(saveDebounceRef.current);
        saveDebounceRef.current = null;
      }
      await signOut(auth);
      setBlockedUsers([]);
      setFavorites([]);
      setPricingModalOpen(false);
      showToast('Signed out.', 'info');
    } catch {
      showToast('Could not sign out. Please try again.', 'error');
    }
  }, [showToast]);

  const handleSubscriptionUpdated = useCallback(
    (next: SubscriptionState) => {
      setSubscription(next);
      if (!next.trialExpired || next.isSubscribed) {
        setPricingModalOpen(false);
      }
    },
    []
  );

  const handleTrialExpired = useCallback(
    (next: SubscriptionState) => {
      setSubscription(next);
      setPricingModalOpen(true);
      showToast('Your 10-minute free trial has ended. Choose a plan to keep chatting.', 'info');
    },
    [showToast]
  );

  const vg = useVibeGlobe({
    preferences,
    userId: user?.uid ?? null,
    idToken,
    blockedUserIds,
    onSubscriptionUpdate: handleSubscriptionUpdated,
    onTrialExpired: handleTrialExpired,
    onBlockReported: handleBlockReported,
    onToast: showToast,
  });
  const { setVideoRevealed, startSession } = vg;

  const isPartnerFavorited = useMemo(() => {
    if (!vg.partner) return false;
    const pid = vg.partner.userId || vg.partner.sessionId || vg.partner.socketId;
    return favorites.some((f) => f.partnerId === pid);
  }, [favorites, vg.partner]);

  const handleToggleFavoriteCurrentPartner = useCallback(async () => {
    if (!user || !vg.partner) return;
    if (subscription.tier !== 'pro') {
      setPricingModalOpen(true);
      return;
    }
    const partnerId = vg.partner.userId || vg.partner.sessionId || vg.partner.socketId;
    if (favorites.some((f) => f.partnerId === partnerId)) {
      await handleRemoveFavorite(partnerId);
      return;
    }
    try {
      const saved = await addFavoritePartner(
        user.uid,
        {
          partnerId,
          displayName: vg.partner.displayName,
          country: vg.partner.country,
          isPro: Boolean(vg.partner.isPro),
          sharedInterests: vg.partner.sharedInterests,
        },
        preferencesRef.current
      );
      if (saved) {
        setFavorites((prev) => [saved, ...prev.filter((item) => item.partnerId !== saved.partnerId)]);
        showToast(`Saved ${saved.displayName} to Favorites.`, 'success');
      }
    } catch {
      showToast('Could not save favorite partner.', 'error');
    }
  }, [favorites, handleRemoveFavorite, showToast, subscription.tier, user, vg.partner]);

  const handleStartClick = useCallback(
    (mode: ChatMode) => {
      if (subscription.trialExpired && !subscription.isSubscribed) {
        setPricingModalOpen(true);
        return;
      }
      if (!guidelinesAccepted) {
        setGuidelinesOpen(true);
        return;
      }
      updatePreferences({ mode });
      if (user && !user.isAnonymous) {
        if (saveDebounceRef.current !== null) {
          window.clearTimeout(saveDebounceRef.current);
          saveDebounceRef.current = null;
        }
        void flushProfileSave(user.uid, { ...preferencesRef.current, mode }, false);
      }
      if (mode === 'video') {
        setMediaModalOpen(true);
      } else {
        startSession('text', null);
      }
    },
    [
      flushProfileSave,
      guidelinesAccepted,
      startSession,
      subscription.isSubscribed,
      subscription.trialExpired,
      updatePreferences,
      user,
    ]
  );

  useEffect(() => {
    if (!preferences.safeMode) {
      setVideoRevealed(true);
    }
  }, [preferences.safeMode, setVideoRevealed]);

  const paywallLocked = subscription.trialExpired && !subscription.isSubscribed;
  const userLabel = user
    ? user.isAnonymous
      ? 'Guest'
      : preferences.displayName.trim() || user.displayName || user.email?.split('@')[0] || 'Account'
    : null;

  return (
    <>
      {vg.inRoom ? (
        <ChatRoom
          connectionState={vg.connectionState}
          activeMode={vg.activeMode}
          onlineCount={vg.onlineCount}
          selectedCountry={preferences.country}
          selectedInterests={preferences.interests}
          matchPreference={preferences.matchPreference}
          partner={vg.partner}
          messages={vg.messages}
          partnerTyping={vg.partnerTyping}
          floatingReactions={vg.floatingReactions}
          disconnectReason={vg.disconnectReason}
          searchSeconds={vg.searchSeconds}
          globalFallbackActive={vg.globalFallbackActive}
          exactLockActive={vg.exactLockActive}
          genderLockActive={vg.genderLockActive}
          soloTestOfferVisible={vg.soloTestOfferVisible}
          isDemoMode={vg.isDemoMode}
          safeMode={preferences.safeMode}
          videoRevealed={vg.videoRevealed}
          hasRemoteVideo={vg.hasRemoteVideo}
          localStream={vg.localStream}
          remoteStream={vg.remoteStream}
          isMuted={vg.isMuted}
          isCameraOff={vg.isCameraOff}
          autoRequeue={preferences.autoRequeue}
          subscription={subscription}
          videoFilter={preferences.videoFilter}
          isPartnerFavorited={isPartnerFavorited}
          onChangeVideoFilter={(videoFilter) => updatePreferences({ videoFilter })}
          onToggleFavoritePartner={() => void handleToggleFavoriteCurrentPartner()}
          onSwitchToRandom={() => {
            updatePreferences({ matchPreference: 'any' });
            showToast('Switched to random matching (Anyone).', 'info');
            window.setTimeout(() => vg.nextMatch(), 50);
          }}
          onOpenPricing={() => setPricingModalOpen(true)}
          onToggleSafeMode={() => {
            const next = !preferences.safeMode;
            updatePreferences({ safeMode: next });
            setVideoRevealed(!next);
          }}
          onToggleVideoRevealed={() => setVideoRevealed((prev) => !prev)}
          onToggleAutoRequeue={() => updatePreferences({ autoRequeue: !preferences.autoRequeue })}
          onNext={vg.nextMatch}
          onStop={vg.stopChat}
          onToggleMute={vg.toggleMute}
          onToggleCamera={vg.toggleCamera}
          onFlipCamera={() => void vg.flipCamera()}
          onSendMessage={vg.sendMessage}
          onSendTyping={vg.sendTyping}
          onSendReaction={vg.sendReaction}
          onOpenReport={() => setReportOpen(true)}
          onEnterSoloDemo={() => vg.enterSoloDemoMode(vg.activeMode)}
          onLeaveDemoToLive={vg.leaveDemoToLiveQueue}
          disableShortcuts={
            reportOpen ||
            guidelinesOpen ||
            legalOpen ||
            mediaModalOpen ||
            authModalOpen ||
            accountModalOpen ||
            pricingModalOpen ||
            paywallLocked
          }
        />
      ) : (
        <Lobby
          preferences={preferences}
          onChangePreferences={updatePreferences}
          guidelinesAccepted={guidelinesAccepted}
          onToggleGuidelinesAccepted={handleToggleGuidelines}
          onlineCount={vg.onlineCount}
          socketConnected={vg.socketConnected}
          subscription={subscription}
          onStartClick={handleStartClick}
          onOpenGuidelines={() => setGuidelinesOpen(true)}
          onOpenLegalSection={openLegalSection}
          authReady={authReady}
          userLabel={userLabel}
          isGuestUser={Boolean(user?.isAnonymous)}
          profileSyncing={profileSyncing}
          blockedCount={blockedUsers.length}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenAccount={() => setAccountModalOpen(true)}
          onOpenPricing={() => setPricingModalOpen(true)}
          onSaveProfile={() => {
            if (user && !user.isAnonymous) {
              void flushProfileSave(user.uid, preferencesRef.current, true);
            }
          }}
        />
      )}

      {/* Upgraded 2-Card Pricing / Paywall Modal (locked when 10-min free trial expired) */}
      <PricingModal
        open={pricingModalOpen || paywallLocked}
        locked={paywallLocked}
        isSignedIn={Boolean(user)}
        userEmail={user?.email}
        userDisplayName={preferences.displayName || user?.displayName || ''}
        subscription={subscription}
        getIdToken={getFreshIdToken}
        onClose={() => {
          if (!paywallLocked) setPricingModalOpen(false);
        }}
        onRequireSignIn={() => {
          setAuthModalOpen(true);
        }}
        onLogOut={() => void handleSignOut()}
        onSubscriptionUpdated={(next, plan: PaidPlanId) => {
          setSubscription(next);
          setPricingModalOpen(false);
          showToast(
            plan === 'pro'
              ? 'Pro Plan (₹499/mo) activated! Priority queue and Pro badge are now live.'
              : 'Monthly Plan (₹399/mo) activated! Enjoy unlimited global chat.',
            'success'
          );
        }}
      />

      {/* Firebase Authentication Modal (Google, Email/Password, Guest) */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onGuestFallback={() => showToast('Continuing as Guest for this session.', 'info')}
        onAuthenticated={(message) => showToast(message, 'success')}
      />

      {/* Profile, Subscription Upgrade, Favorites & Blocked Users Modal */}
      <AccountModal
        open={accountModalOpen}
        user={user}
        subscription={subscription}
        blockedUsers={blockedUsers}
        favorites={favorites}
        onClose={() => setAccountModalOpen(false)}
        onUnblock={(id) => void handleUnblock(id)}
        onRemoveFavorite={(id) => void handleRemoveFavorite(id)}
        onReconnectFavorite={(country, sharedInterests) => {
          updatePreferences({
            country,
            interests: sharedInterests.length > 0 ? sharedInterests : preferences.interests,
            exactMatchOnly: true,
          });
          showToast('Filters applied — ready to reconnect!', 'info');
        }}
        onOpenPricing={() => setPricingModalOpen(true)}
        onSignOut={() => void handleSignOut()}
        onOpenAuthUpgrade={() => setAuthModalOpen(true)}
      />

      {/* Pre-Queue Camera & Microphone Check Modal */}
      <MediaCheckModal
        open={mediaModalOpen}
        onClose={() => setMediaModalOpen(false)}
        onConfirmVideo={(stream, muted, camOff) => {
          setMediaModalOpen(false);
          startSession('video', stream, muted, camOff);
        }}
        onFallbackText={() => {
          setMediaModalOpen(false);
          updatePreferences({ mode: 'text' });
          startSession('text', null);
        }}
      />

      {/* Community Guidelines Modal */}
      <GuidelinesModal
        open={guidelinesOpen}
        onClose={() => setGuidelinesOpen(false)}
        accepted={guidelinesAccepted}
        onAccept={() => handleToggleGuidelines(true)}
      />

      {/* Policies & Support Modal (Rules, Terms, Privacy, Refund, Contacts) */}
      <LegalModal
        open={legalOpen}
        activeTab={legalTab}
        onChangeTab={openLegalSection}
        onClose={closeLegalModal}
      />

      {/* Report & Block Modal */}
      <ReportModal
        open={reportOpen}
        partnerName={vg.partner?.displayName ?? 'Stranger'}
        onClose={() => setReportOpen(false)}
        onSubmit={vg.submitReport}
      />

      {/* Subtle Toast Notifications */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 top-16 z-[60] flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur-md ${
            toast.variant === 'success'
              ? 'border-emerald-500/40 bg-[#0B0F19]/95 text-emerald-200'
              : toast.variant === 'error'
              ? 'border-rose-500/40 bg-[#0B0F19]/95 text-rose-200'
              : 'border-[#1F2937] bg-[#111827]/95 text-slate-100'
          }`}
        >
          {toast.variant === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : toast.variant === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-indigo-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
