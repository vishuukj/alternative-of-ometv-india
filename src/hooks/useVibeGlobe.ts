import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  DEMO_PERSONAS,
  FREE_TRIAL_SECONDS,
  GLOBAL_FALLBACK_SECONDS,
  RTC_CONFIG,
  SOLO_TEST_OFFER_SECONDS,
} from '../constants';
import type {
  ChatMessage,
  ChatMode,
  ConnectionState,
  FloatingReaction,
  IncomingChatMessagePayload,
  IncomingReactionPayload,
  MatchFoundPayload,
  PartnerDisconnectedPayload,
  PartnerProfile,
  QueueStatusPayload,
  ReportReason,
  SignalPayload,
  StatsPayload,
  SubscriptionState,
  UserPreferences,
} from '../types';

export function getOrCreateTabSessionId(): string {
  try {
    const key = 'vibeglobe_tab_session_id';
    const existing = window.sessionStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_SUBSCRIPTION: SubscriptionState = {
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

export interface UseVibeGlobeOptions {
  preferences: UserPreferences;
  userId?: string | null;
  idToken?: string | null;
  blockedUserIds?: string[];
  onSubscriptionUpdate?: (state: SubscriptionState) => void;
  onTrialExpired?: (state: SubscriptionState) => void;
  onBlockReported?: (info: {
    blockedUserId: string;
    displayName: string;
    reason: ReportReason;
    note: string;
  }) => void | Promise<void>;
  onToast?: (message: string, variant?: 'info' | 'success' | 'error') => void;
}

export function useVibeGlobe({
  preferences,
  userId = null,
  idToken = null,
  blockedUserIds = [],
  onSubscriptionUpdate,
  onTrialExpired,
  onBlockReported,
  onToast,
}: UseVibeGlobeOptions) {
  const [socketConnected, setSocketConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [queuedCount, setQueuedCount] = useState(0);
  const [serverSubscription, setServerSubscription] =
    useState<SubscriptionState>(DEFAULT_SUBSCRIPTION);

  const [inRoom, setInRoom] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [partner, setPartner] = useState<PartnerProfile | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [disconnectReason, setDisconnectReason] = useState<PartnerDisconnectedPayload | null>(null);

  const [searchSeconds, setSearchSeconds] = useState(0);
  const [globalFallbackActive, setGlobalFallbackActive] = useState(false);
  const [exactLockActive, setExactLockActive] = useState(false);
  const [genderLockActive, setGenderLockActive] = useState(false);
  const [soloTestOfferVisible, setSoloTestOfferVisible] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [videoRevealed, setVideoRevealed] = useState(!preferences.safeMode);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const socketRef = useRef<Socket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const seenReactionIdsRef = useRef<Set<string>>(new Set());
  const prefsRef = useRef<UserPreferences>(preferences);
  const userIdRef = useRef<string | null>(userId);
  const idTokenRef = useRef<string | null>(idToken);
  const blockedUserIdsRef = useRef<string[]>(blockedUserIds);
  const onSubUpdateRef = useRef(onSubscriptionUpdate);
  const onTrialExpiredRef = useRef(onTrialExpired);
  const onBlockReportedRef = useRef(onBlockReported);
  const partnerRef = useRef<PartnerProfile | null>(null);
  const isDemoModeRef = useRef(false);
  const demoIndexRef = useRef(0);
  const demoReplyCursorRef = useRef(0);
  const demoTimersRef = useRef<number[]>([]);
  const typingTimeoutRef = useRef<number | null>(null);
  const autoRequeueTimerRef = useRef<number | null>(null);
  const searchIntervalRef = useRef<number | null>(null);
  const activeModeRef = useRef<ChatMode>(preferences.mode);
  const onToastRef = useRef(onToast);

  prefsRef.current = preferences;
  userIdRef.current = userId;
  idTokenRef.current = idToken;
  blockedUserIdsRef.current = blockedUserIds;
  onSubUpdateRef.current = onSubscriptionUpdate;
  onTrialExpiredRef.current = onTrialExpired;
  onBlockReportedRef.current = onBlockReported;
  partnerRef.current = partner;
  isDemoModeRef.current = isDemoMode;
  onToastRef.current = onToast;

  // Send updated verified Firebase ID token to Socket.io whenever auth state changes
  useEffect(() => {
    if (!socketConnected || !socketRef.current) return;
    socketRef.current.emit('auth:token', { idToken: idToken ?? '' });
  }, [socketConnected, idToken]);

  // Keep server-side matchmaking block list synchronized with Firestore
  useEffect(() => {
    if (!socketConnected || !socketRef.current) return;
    socketRef.current.emit('moderation:sync-blocks', {
      blockedUserIds,
    });
  }, [socketConnected, blockedUserIds]);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  const clearSearchTimer = useCallback(() => {
    if (searchIntervalRef.current !== null) {
      window.clearInterval(searchIntervalRef.current);
      searchIntervalRef.current = null;
    }
  }, []);

  const clearAutoRequeueTimer = useCallback(() => {
    if (autoRequeueTimerRef.current !== null) {
      window.clearTimeout(autoRequeueTimerRef.current);
      autoRequeueTimerRef.current = null;
    }
  }, []);

  const spawnReaction = useCallback((emoji: string, fromSelf: boolean) => {
    const id = createId('float');
    const leftPercent = fromSelf ? 68 + Math.random() * 18 : 14 + Math.random() * 28;
    const driftX = (Math.random() - 0.5) * 44;
    setFloatingReactions((prev) => [...prev.slice(-14), { id, emoji, fromSelf, leftPercent, driftX }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
    }, 2300);
  }, []);

  const appendMessage = useCallback((msg: ChatMessage) => {
    if (seenMessageIdsRef.current.has(msg.id)) return;
    seenMessageIdsRef.current.add(msg.id);
    setMessages((prev) => [...prev, msg]);
  }, []);

  const appendSystemMessage = useCallback(
    (text: string) => {
      appendMessage({
        id: createId('sys'),
        senderId: 'system',
        senderName: 'VibeGlobe',
        text,
        timestamp: new Date().toISOString(),
        type: 'system',
      });
    },
    [appendMessage]
  );

  const teardownPeerConnection = useCallback(() => {
    if (dataChannelRef.current) {
      try {
        dataChannelRef.current.close();
      } catch {
        // Ignore close errors
      }
      dataChannelRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.ondatachannel = null;
      pcRef.current.onconnectionstatechange = null;
      try {
        pcRef.current.close();
      } catch {
        // Ignore close errors
      }
      pcRef.current = null;
    }
    pendingCandidatesRef.current = [];
    setRemoteStream(null);
    setHasRemoteVideo(false);
  }, []);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
  }, []);

  const startSearchTimer = useCallback(() => {
    clearSearchTimer();
    setSearchSeconds(0);
    setGlobalFallbackActive(false);
    setExactLockActive(false);
    setGenderLockActive(false);
    setSoloTestOfferVisible(false);

    const startedAt = Date.now();
    searchIntervalRef.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSearchSeconds(elapsed);
      if (elapsed >= SOLO_TEST_OFFER_SECONDS) {
        setSoloTestOfferVisible(true);
      }
    }, 500);
  }, [clearSearchTimer]);

  const attachDataChannelHandlers = useCallback(
    (channel: RTCDataChannel) => {
      dataChannelRef.current = channel;
      channel.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.kind === 'message' && typeof payload.text === 'string') {
            appendMessage({
              id: typeof payload.id === 'string' ? payload.id : createId('dc'),
              senderId: partnerRef.current?.socketId ?? 'partner',
              senderName: partnerRef.current?.displayName ?? 'Stranger',
              text: payload.text,
              timestamp: payload.timestamp || new Date().toISOString(),
              type: 'user',
            });
            setPartnerTyping(false);
          } else if (payload.kind === 'typing') {
            setPartnerTyping(Boolean(payload.isTyping));
          } else if (payload.kind === 'reaction' && typeof payload.emoji === 'string') {
            const rid = typeof payload.id === 'string' ? payload.id : createId('r');
            if (!seenReactionIdsRef.current.has(rid)) {
              seenReactionIdsRef.current.add(rid);
              spawnReaction(payload.emoji, false);
            }
          }
        } catch {
          // Ignore malformed DataChannel frame
        }
      };
    },
    [appendMessage, spawnReaction]
  );

  const createPeerConnection = useCallback(
    (initiator: boolean, mode: ChatMode): RTCPeerConnection => {
      teardownPeerConnection();
      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      const stream = localStreamRef.current;
      if (mode === 'video' && stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('webrtc:ice-candidate', {
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [inbound] = event.streams;
        if (inbound) {
          setRemoteStream(inbound);
          if (inbound.getVideoTracks().length > 0) setHasRemoteVideo(true);
        } else {
          setRemoteStream((prev) => {
            const next = prev ? new MediaStream(prev.getTracks()) : new MediaStream();
            next.addTrack(event.track);
            if (event.track.kind === 'video') setHasRemoteVideo(true);
            return next;
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setConnectionState('connected');
        } else if (state === 'failed') {
          appendSystemMessage('Direct peer connection hit a network barrier. Text chat remains active.');
        }
      };

      if (initiator) {
        const channel = pc.createDataChannel('vibeglobe-chat', { ordered: true });
        attachDataChannelHandlers(channel);
      } else {
        pc.ondatachannel = (event) => attachDataChannelHandlers(event.channel);
      }

      return pc;
    },
    [appendSystemMessage, attachDataChannelHandlers, teardownPeerConnection]
  );

  const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queue = pendingCandidatesRef.current.splice(0);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate errors
      }
    }
  }, []);

  const enterSoloDemoMode = useCallback(
    (modeOverride?: ChatMode) => {
      if (serverSubscription.trialExpired && !serverSubscription.isSubscribed) {
        onTrialExpiredRef.current?.(serverSubscription);
        return;
      }

      clearSearchTimer();
      clearAutoRequeueTimer();
      clearDemoTimers();
      teardownPeerConnection();
      socketRef.current?.emit('queue:leave');

      const desiredGender = serverSubscription.isSubscribed ? prefsRef.current.matchPreference : 'any';
      const personaPool =
        desiredGender !== 'any'
          ? DEMO_PERSONAS.filter((p) => p.gender === desiredGender)
          : DEMO_PERSONAS;
      const pool = personaPool.length > 0 ? personaPool : DEMO_PERSONAS;
      const persona = pool[demoIndexRef.current % pool.length];
      demoIndexRef.current += 1;
      demoReplyCursorRef.current = 0;

      const userInterests = prefsRef.current.interests;
      const sharedInterests = userInterests.filter((tag) =>
        persona.interests.some((p) => p.toLowerCase() === tag.toLowerCase())
      );

      const mode = modeOverride ?? activeModeRef.current;
      activeModeRef.current = mode;

      seenMessageIdsRef.current.clear();
      seenReactionIdsRef.current.clear();
      setMessages([]);
      setDisconnectReason(null);
      setPartnerTyping(false);
      setIsDemoMode(true);
      setInRoom(true);
      setSoloTestOfferVisible(false);
      setGlobalFallbackActive(false);
      setExactLockActive(false);
      setGenderLockActive(false);
      setVideoRevealed(!prefsRef.current.safeMode);
      setPartner({
        socketId: `demo_${persona.displayName.toLowerCase()}`,
        displayName: persona.displayName,
        country: persona.country,
        gender: persona.gender,
        interests: persona.interests,
        sharedInterests,
        mode,
        isPro: Boolean(persona.isPro),
        isDemo: true,
      });
      setConnectionState('connected');
      appendSystemMessage(
        `Solo Test Mode active with ${persona.displayName}. Open VibeGlobe in a second browser tab anytime to test live peer-to-peer chat.`
      );

      const greetTypingId = window.setTimeout(() => setPartnerTyping(true), 450);
      const greetSendId = window.setTimeout(() => {
        setPartnerTyping(false);
        appendMessage({
          id: createId('demo_msg'),
          senderId: `demo_${persona.displayName.toLowerCase()}`,
          senderName: persona.displayName,
          text: persona.greeting,
          timestamp: new Date().toISOString(),
          type: 'user',
        });
        spawnReaction('👋', false);
      }, 1500);
      demoTimersRef.current.push(greetTypingId, greetSendId);
    },
    [
      appendMessage,
      appendSystemMessage,
      clearAutoRequeueTimer,
      clearDemoTimers,
      clearSearchTimer,
      serverSubscription,
      spawnReaction,
      teardownPeerConnection,
    ]
  );

  // Initialize persistent Socket.io connection once
  useEffect(() => {
    const sessionId = getOrCreateTabSessionId();
    const socket = io({
      auth: { sessionId, idToken: idTokenRef.current ?? undefined },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('stats:update', (stats: StatsPayload) => {
      if (typeof stats.onlineCount === 'number') setOnlineCount(stats.onlineCount);
      if (typeof stats.queuedCount === 'number') setQueuedCount(stats.queuedCount);
    });

    socket.on('subscription:update', (state: SubscriptionState) => {
      setServerSubscription(state);
      onSubUpdateRef.current?.(state);
    });

    socket.on('subscription:trial-expired', (state: SubscriptionState) => {
      setServerSubscription(state);
      clearSearchTimer();
      clearAutoRequeueTimer();
      clearDemoTimers();
      teardownPeerConnection();
      stopLocalMedia();
      setIsDemoMode(false);
      setPartner(null);
      setInRoom(false);
      setConnectionState('idle');
      onSubUpdateRef.current?.(state);
      onTrialExpiredRef.current?.(state);
    });

    socket.on('queue:status', (status: QueueStatusPayload) => {
      if (status.status === 'global_fallback') {
        setGlobalFallbackActive(true);
        setExactLockActive(false);
        setGenderLockActive(false);
      } else if (status.status === 'exact_lock') {
        setExactLockActive(true);
        setGlobalFallbackActive(false);
      } else if (status.status === 'gender_lock') {
        setGenderLockActive(true);
        setGlobalFallbackActive(false);
      }
    });

    socket.on('match:found', async (payload: MatchFoundPayload) => {
      clearSearchTimer();
      clearAutoRequeueTimer();
      clearDemoTimers();
      setIsDemoMode(false);
      setDisconnectReason(null);
      setPartnerTyping(false);
      seenMessageIdsRef.current.clear();
      seenReactionIdsRef.current.clear();
      setMessages([]);
      setPartner(payload.partner);
      setVideoRevealed(!prefsRef.current.safeMode);
      setConnectionState('connecting');

      const pc = createPeerConnection(payload.initiator, payload.partner.mode);

      const label =
        payload.partner.sharedInterests.length > 0
          ? `Connected with ${payload.partner.displayName}${
              payload.partner.isPro ? ' (Pro)' : ''
            } · Shared: ${payload.partner.sharedInterests.join(', ')}`
          : `Connected with ${payload.partner.displayName}${payload.partner.isPro ? ' (Pro)' : ''}`;
      appendSystemMessage(label);

      if (payload.partner.mode === 'text' && !payload.initiator) {
        setConnectionState('connected');
      }

      if (payload.initiator) {
        try {
          const offer = await pc.createOffer({
            offerToReceiveAudio: payload.partner.mode === 'video',
            offerToReceiveVideo: payload.partner.mode === 'video',
          });
          await pc.setLocalDescription(offer);
          socket.emit('webrtc:offer', { sdp: pc.localDescription });
          if (payload.partner.mode === 'text') setConnectionState('connected');
        } catch {
          setConnectionState('connected');
        }
      } else if (payload.partner.mode === 'video') {
        window.setTimeout(() => {
          setConnectionState((prev) => (prev === 'connecting' ? 'connected' : prev));
        }, 1800);
      }
    });

    socket.on('webrtc:offer', async (payload: SignalPayload) => {
      if (!payload.sdp) return;
      let pc = pcRef.current;
      if (!pc) pc = createPeerConnection(false, activeModeRef.current);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushPendingCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { sdp: pc.localDescription });
        setConnectionState('connected');
      } catch {
        // Ignore renegotiation race
      }
    });

    socket.on('webrtc:answer', async (payload: SignalPayload) => {
      const pc = pcRef.current;
      if (!pc || !payload.sdp) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await flushPendingCandidates(pc);
        setConnectionState('connected');
      } catch {
        // Ignore stale answer
      }
    });

    socket.on('webrtc:ice-candidate', async (payload: SignalPayload) => {
      if (!payload.candidate) return;
      const pc = pcRef.current;
      if (!pc || !pc.remoteDescription) {
        pendingCandidatesRef.current.push(payload.candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // Ignore invalid/late ICE candidates
      }
    });

    socket.on('chat:message', (msg: IncomingChatMessagePayload) => {
      appendMessage({
        id: msg.id,
        senderId: msg.senderId,
        senderName: msg.senderName,
        text: msg.text,
        timestamp: msg.timestamp,
        type: 'user',
      });
      setPartnerTyping(false);
    });

    socket.on('chat:typing', (payload: { isTyping: boolean }) => {
      setPartnerTyping(Boolean(payload.isTyping));
    });

    socket.on('chat:reaction', (payload: IncomingReactionPayload) => {
      if (seenReactionIdsRef.current.has(payload.id)) return;
      seenReactionIdsRef.current.add(payload.id);
      spawnReaction(payload.emoji, false);
    });

    socket.on('partner:disconnected', (payload: PartnerDisconnectedPayload) => {
      teardownPeerConnection();
      clearSearchTimer();
      setPartnerTyping(false);
      setDisconnectReason(payload);
      setConnectionState('disconnected');
      appendSystemMessage(payload.message || 'Stranger disconnected.');

      if (prefsRef.current.autoRequeue && payload.reason !== 'reported') {
        clearAutoRequeueTimer();
        autoRequeueTimerRef.current = window.setTimeout(() => {
          if (!isDemoModeRef.current && socketRef.current) {
            setPartner(null);
            setDisconnectReason(null);
            setMessages([]);
            seenMessageIdsRef.current.clear();
            setConnectionState('searching');
            startSearchTimer();
            socketRef.current.emit('queue:join', {
              blockedUserIds: blockedUserIdsRef.current,
              displayName: prefsRef.current.displayName,
              country: prefsRef.current.country,
              interests: prefsRef.current.interests,
              exactMatchOnly: prefsRef.current.exactMatchOnly,
              gender: prefsRef.current.gender,
              matchPreference: prefsRef.current.matchPreference,
              mode: activeModeRef.current,
            });
          }
        }, 2200);
      }
    });

    return () => {
      clearSearchTimer();
      clearAutoRequeueTimer();
      clearDemoTimers();
      if (typingTimeoutRef.current !== null) window.clearTimeout(typingTimeoutRef.current);
      teardownPeerConnection();
      stopLocalMedia();
      socket.disconnect();
    };
  }, [
    appendMessage,
    appendSystemMessage,
    clearAutoRequeueTimer,
    clearDemoTimers,
    clearSearchTimer,
    createPeerConnection,
    flushPendingCandidates,
    spawnReaction,
    startSearchTimer,
    stopLocalMedia,
    teardownPeerConnection,
  ]);

  const startSession = useCallback(
    (mode: ChatMode, preparedStream?: MediaStream | null, initialMuted = false, initialCamOff = false) => {
      if (serverSubscription.trialExpired && !serverSubscription.isSubscribed) {
        onTrialExpiredRef.current?.(serverSubscription);
        return;
      }

      clearAutoRequeueTimer();
      clearDemoTimers();
      teardownPeerConnection();
      setIsDemoMode(false);
      setPartner(null);
      setDisconnectReason(null);
      setPartnerTyping(false);
      setMessages([]);
      seenMessageIdsRef.current.clear();
      seenReactionIdsRef.current.clear();
      activeModeRef.current = mode;

      if (mode === 'video' && preparedStream) {
        if (localStreamRef.current && localStreamRef.current !== preparedStream) {
          stopLocalMedia();
        }
        localStreamRef.current = preparedStream;
        preparedStream.getAudioTracks().forEach((t) => {
          t.enabled = !initialMuted;
        });
        preparedStream.getVideoTracks().forEach((t) => {
          t.enabled = !initialCamOff;
        });
        setLocalStream(preparedStream);
        setIsMuted(initialMuted);
        setIsCameraOff(initialCamOff);
      } else if (mode === 'text') {
        stopLocalMedia();
      }

      setInRoom(true);
      setVideoRevealed(!prefsRef.current.safeMode);
      setConnectionState('searching');
      startSearchTimer();

      socketRef.current?.emit('queue:join', {
        blockedUserIds: blockedUserIdsRef.current,
        displayName: prefsRef.current.displayName,
        country: prefsRef.current.country,
        interests: prefsRef.current.interests,
        exactMatchOnly: prefsRef.current.exactMatchOnly,
        gender: prefsRef.current.gender,
        matchPreference: prefsRef.current.matchPreference,
        mode,
      });
    },
    [
      clearAutoRequeueTimer,
      clearDemoTimers,
      serverSubscription,
      startSearchTimer,
      stopLocalMedia,
      teardownPeerConnection,
    ]
  );

  const nextMatch = useCallback(() => {
    clearAutoRequeueTimer();
    clearDemoTimers();
    if (isDemoModeRef.current) {
      enterSoloDemoMode(activeModeRef.current);
      return;
    }

    teardownPeerConnection();
    setPartner(null);
    setDisconnectReason(null);
    setPartnerTyping(false);
    setMessages([]);
    seenMessageIdsRef.current.clear();
    seenReactionIdsRef.current.clear();
    setVideoRevealed(!prefsRef.current.safeMode);
    setConnectionState('searching');
    startSearchTimer();

    socketRef.current?.emit('match:next', {
      blockedUserIds: blockedUserIdsRef.current,
      displayName: prefsRef.current.displayName,
      country: prefsRef.current.country,
      interests: prefsRef.current.interests,
      exactMatchOnly: prefsRef.current.exactMatchOnly,
      gender: prefsRef.current.gender,
      matchPreference: prefsRef.current.matchPreference,
      mode: activeModeRef.current,
    });
  }, [
    clearAutoRequeueTimer,
    clearDemoTimers,
    enterSoloDemoMode,
    startSearchTimer,
    teardownPeerConnection,
  ]);

  const stopChat = useCallback(() => {
    clearSearchTimer();
    clearAutoRequeueTimer();
    clearDemoTimers();
    teardownPeerConnection();
    stopLocalMedia();
    socketRef.current?.emit('match:stop');
    setIsDemoMode(false);
    setPartner(null);
    setDisconnectReason(null);
    setPartnerTyping(false);
    setMessages([]);
    seenMessageIdsRef.current.clear();
    seenReactionIdsRef.current.clear();
    setSoloTestOfferVisible(false);
    setGlobalFallbackActive(false);
    setExactLockActive(false);
    setGenderLockActive(false);
    setConnectionState('idle');
    setInRoom(false);
  }, [clearAutoRequeueTimer, clearDemoTimers, clearSearchTimer, stopLocalMedia, teardownPeerConnection]);

  const leaveDemoToLiveQueue = useCallback(() => {
    clearDemoTimers();
    setIsDemoMode(false);
    setPartner(null);
    setDisconnectReason(null);
    setPartnerTyping(false);
    setMessages([]);
    seenMessageIdsRef.current.clear();
    setConnectionState('searching');
    startSearchTimer();
    socketRef.current?.emit('queue:join', {
      blockedUserIds: blockedUserIdsRef.current,
      displayName: prefsRef.current.displayName,
      country: prefsRef.current.country,
      interests: prefsRef.current.interests,
      exactMatchOnly: prefsRef.current.exactMatchOnly,
      mode: activeModeRef.current,
    });
  }, [clearDemoTimers, startSearchTimer]);

  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim().slice(0, 600);
      if (!text || !partnerRef.current) return;

      const msgId = createId('msg');
      const timestamp = new Date().toISOString();
      const senderName = prefsRef.current.displayName.trim() || 'Stranger';

      appendMessage({
        id: msgId,
        senderId: 'self',
        senderName,
        text,
        timestamp,
        type: 'user',
      });

      if (isDemoModeRef.current) {
        const persona = DEMO_PERSONAS[(demoIndexRef.current - 1 + DEMO_PERSONAS.length) % DEMO_PERSONAS.length];
        const replyText = persona.replies[demoReplyCursorRef.current % persona.replies.length];
        demoReplyCursorRef.current += 1;

        const typingId = window.setTimeout(() => setPartnerTyping(true), 500);
        const sendId = window.setTimeout(() => {
          setPartnerTyping(false);
          appendMessage({
            id: createId('demo_rep'),
            senderId: partnerRef.current?.socketId ?? 'demo',
            senderName: persona.displayName,
            text: replyText,
            timestamp: new Date().toISOString(),
            type: 'user',
          });
        }, 1450 + Math.random() * 600);
        demoTimersRef.current.push(typingId, sendId);
        return;
      }

      const dc = dataChannelRef.current;
      if (dc && dc.readyState === 'open') {
        try {
          dc.send(JSON.stringify({ kind: 'message', id: msgId, text, timestamp }));
        } catch {
          socketRef.current?.emit('chat:message', { id: msgId, senderName, text });
        }
      } else {
        socketRef.current?.emit('chat:message', { id: msgId, senderName, text });
      }
      socketRef.current?.emit('chat:typing', { isTyping: false });
    },
    [appendMessage]
  );

  const sendTyping = useCallback((isTyping: boolean) => {
    if (isDemoModeRef.current || !partnerRef.current) return;

    const dc = dataChannelRef.current;
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify({ kind: 'typing', isTyping }));
      } catch {
        socketRef.current?.emit('chat:typing', { isTyping });
      }
    } else {
      socketRef.current?.emit('chat:typing', { isTyping });
    }

    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTyping) {
      typingTimeoutRef.current = window.setTimeout(() => {
        if (dc && dc.readyState === 'open') {
          try {
            dc.send(JSON.stringify({ kind: 'typing', isTyping: false }));
          } catch {
            // ignore
          }
        }
        socketRef.current?.emit('chat:typing', { isTyping: false });
      }, 2200);
    }
  }, []);

  const sendReaction = useCallback(
    (emoji: string) => {
      if (!partnerRef.current) return;
      const id = createId('react');
      seenReactionIdsRef.current.add(id);
      spawnReaction(emoji, true);

      if (isDemoModeRef.current) {
        const replyId = window.setTimeout(() => {
          spawnReaction(emoji === '👋' ? '👋' : '😄', false);
        }, 700);
        demoTimersRef.current.push(replyId);
        return;
      }

      const dc = dataChannelRef.current;
      if (dc && dc.readyState === 'open') {
        try {
          dc.send(JSON.stringify({ kind: 'reaction', id, emoji }));
        } catch {
          socketRef.current?.emit('chat:reaction', { emoji });
        }
      } else {
        socketRef.current?.emit('chat:reaction', { emoji });
      }
    },
    [spawnReaction]
  );

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setIsMuted((prev) => {
      const next = !prev;
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    setIsCameraOff((prev) => {
      const next = !prev;
      stream.getVideoTracks().forEach((track) => {
        track.enabled = !next;
      });
      return next;
    });
  }, []);

  const flipCamera = useCallback(async () => {
    const currentStream = localStreamRef.current;
    if (!currentStream) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextFacing } },
        audio: false,
      });
      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const oldVideoTrack = currentStream.getVideoTracks()[0];
      if (oldVideoTrack) {
        newVideoTrack.enabled = oldVideoTrack.enabled;
        currentStream.removeTrack(oldVideoTrack);
        oldVideoTrack.stop();
      }
      currentStream.addTrack(newVideoTrack);

      const pc = pcRef.current;
      if (pc) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(newVideoTrack);
      }

      setFacingMode(nextFacing);
      setLocalStream(new MediaStream(currentStream.getTracks()));
      onToastRef.current?.(
        nextFacing === 'environment' ? 'Switched to rear camera' : 'Switched to front camera',
        'info'
      );
    } catch {
      onToastRef.current?.('Unable to switch camera on this device.', 'error');
    }
  }, [facingMode]);

  const submitReport = useCallback(
    async (reason: ReportReason, note: string): Promise<{ ok: boolean; error?: string }> => {
      if (isDemoModeRef.current) {
        clearDemoTimers();
        setPartner(null);
        setDisconnectReason({
          reason: 'reported',
          message: 'Demo report logged. In live sessions, this user is blocked from re-matching.',
        });
        setConnectionState('disconnected');
        onToastRef.current?.('Report recorded and user blocked (Demo Mode).', 'success');
        return { ok: true };
      }

      const currentPartner = partnerRef.current;

      return new Promise((resolve) => {
        if (!socketRef.current) {
          resolve({ ok: false, error: 'Connection unavailable.' });
          return;
        }
        socketRef.current.emit('moderation:report', { reason, note }, (resp: { ok: boolean; error?: string }) => {
          if (resp?.ok) {
            if (currentPartner) {
              const targetId = currentPartner.userId || currentPartner.sessionId || currentPartner.socketId;
              void onBlockReportedRef.current?.({
                blockedUserId: targetId,
                displayName: currentPartner.displayName,
                reason,
                note,
              });
            }
            teardownPeerConnection();
            setPartner(null);
            setDisconnectReason({
              reason: 'reported',
              message: 'User reported and blocked from future matches.',
            });
            setConnectionState('disconnected');
            onToastRef.current?.('Report submitted. This user has been blocked.', 'success');
            resolve({ ok: true });
          } else {
            resolve({ ok: false, error: resp?.error || 'Could not submit report.' });
          }
        });
      });
    },
    [clearDemoTimers, teardownPeerConnection]
  );

  return {
    socketConnected,
    onlineCount,
    queuedCount,
    serverSubscription,
    inRoom,
    connectionState,
    partner,
    messages,
    partnerTyping,
    floatingReactions,
    disconnectReason,
    searchSeconds,
    globalFallbackActive,
    exactLockActive,
    genderLockActive,
    soloTestOfferVisible,
    isDemoMode,
    videoRevealed,
    setVideoRevealed,
    hasRemoteVideo,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    facingMode,
    activeMode: activeModeRef.current,
    startSession,
    nextMatch,
    stopChat,
    enterSoloDemoMode,
    leaveDemoToLiveQueue,
    sendMessage,
    sendTyping,
    sendReaction,
    toggleMute,
    toggleCamera,
    flipCamera,
    submitReport,
  };
}
