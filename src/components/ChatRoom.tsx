import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Globe,
  Heart,
  MessageSquare,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Shield,
  SkipForward,
  SlidersHorizontal,
  Square,
  SwitchCamera,
  X,
} from 'lucide-react';
import {
  formatTrialCountdown,
  getCountryByCode,
  getGenderLabel,
  getVideoFilterCss,
  QUICK_REACTIONS,
  VIDEO_FILTERS,
} from '../constants';
import type {
  ChatMessage,
  ChatMode,
  ConnectionState,
  FloatingReaction,
  MatchPreference,
  PartnerDisconnectedPayload,
  PartnerProfile,
  SubscriptionState,
  VideoFilterId,
} from '../types';
import { SoloDemoCanvas } from './SoloDemoCanvas';

interface ChatRoomProps {
  connectionState: ConnectionState;
  activeMode: ChatMode;
  onlineCount: number;
  selectedCountry: string;
  selectedInterests: string[];
  matchPreference: MatchPreference;
  partner: PartnerProfile | null;
  messages: ChatMessage[];
  partnerTyping: boolean;
  floatingReactions: FloatingReaction[];
  disconnectReason: PartnerDisconnectedPayload | null;
  searchSeconds: number;
  globalFallbackActive: boolean;
  exactLockActive: boolean;
  genderLockActive: boolean;
  soloTestOfferVisible: boolean;
  isDemoMode: boolean;
  safeMode: boolean;
  videoRevealed: boolean;
  hasRemoteVideo: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  autoRequeue: boolean;
  subscription: SubscriptionState;
  videoFilter: VideoFilterId;
  isPartnerFavorited: boolean;
  onChangeVideoFilter: (filter: VideoFilterId) => void;
  onToggleFavoritePartner: () => void;
  onSwitchToRandom: () => void;
  onOpenPricing: () => void;
  onToggleSafeMode: () => void;
  onToggleVideoRevealed: () => void;
  onToggleAutoRequeue: () => void;
  onNext: () => void;
  onStop: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  onSendMessage: (text: string) => void;
  onSendTyping: (isTyping: boolean) => void;
  onSendReaction: (emoji: string) => void;
  onOpenReport: () => void;
  onEnterSoloDemo: () => void;
  onLeaveDemoToLive: () => void;
  disableShortcuts?: boolean;
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ChatRoom: React.FC<ChatRoomProps> = ({
  connectionState,
  activeMode,
  onlineCount,
  selectedCountry,
  selectedInterests,
  matchPreference,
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
  safeMode,
  videoRevealed,
  hasRemoteVideo,
  localStream,
  remoteStream,
  isMuted,
  isCameraOff,
  autoRequeue,
  subscription,
  videoFilter,
  isPartnerFavorited,
  onChangeVideoFilter,
  onToggleFavoritePartner,
  onSwitchToRandom,
  onOpenPricing,
  onToggleSafeMode,
  onToggleVideoRevealed,
  onToggleAutoRequeue,
  onNext,
  onStop,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
  onSendMessage,
  onSendTyping,
  onSendReaction,
  onOpenReport,
  onEnterSoloDemo,
  onLeaveDemoToLive,
  disableShortcuts = false,
}) => {
  const [draft, setDraft] = useState('');
  const [chatOpen, setChatOpen] = useState(true);
  const [mobileChatOpen, setMobileChatOpen] = useState(activeMode === 'text');
  const [unreadCount, setUnreadCount] = useState(0);
  const [filtersMenuOpen, setFiltersMenuOpen] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevMessagesLenRef = useRef(0);

  const isVideoMode = activeMode === 'video';
  const isPro = subscription.isSubscribed && subscription.tier === 'pro';
  const isPaidSubscriber = subscription.isSubscribed;
  const partnerCountry = getCountryByCode(partner?.country ?? 'GLOBAL');
  const partnerGenderLabel = getGenderLabel(partner?.gender);
  const userCountry = getCountryByCode(selectedCountry);
  const activeGenderPref = isPaidSubscriber && matchPreference !== 'any' ? matchPreference : null;
  const showBlurOverlay =
    isVideoMode &&
    connectionState === 'connected' &&
    Boolean(partner) &&
    safeMode &&
    !videoRevealed;

  const appliedLocalFilter = isPro ? getVideoFilterCss(videoFilter) : 'none';

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, connectionState]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, connectionState]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    if (messages.length > prevMessagesLenRef.current) {
      const latest = messages[messages.length - 1];
      if (latest && latest.senderId !== 'self' && latest.type === 'user' && !mobileChatOpen) {
        setUnreadCount((c) => c + 1);
      }
    }
    prevMessagesLenRef.current = messages.length;
  }, [messages, partnerTyping, mobileChatOpen]);

  useEffect(() => {
    if (mobileChatOpen) setUnreadCount(0);
  }, [mobileChatOpen]);

  useEffect(() => {
    if (disableShortcuts) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        event.preventDefault();
        onNext();
        return;
      }
      if (event.key === 'ArrowRight' && !isTypingField) {
        event.preventDefault();
        onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disableShortcuts, onNext]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !partner || connectionState !== 'connected') return;
    onSendMessage(trimmed);
    setDraft('');
  };

  const statusMeta = (() => {
    switch (connectionState) {
      case 'connecting':
        return { label: 'Connecting', dot: 'bg-amber-400', text: 'text-amber-300' };
      case 'searching':
        return { label: 'Searching', dot: 'bg-indigo-400 animate-pulse', text: 'text-indigo-300' };
      case 'connected':
        return { label: 'Connected', dot: 'bg-emerald-400', text: 'text-emerald-300' };
      case 'disconnected':
        return { label: 'Disconnected', dot: 'bg-rose-400', text: 'text-rose-300' };
      default:
        return { label: 'Idle', dot: 'bg-slate-400', text: 'text-slate-300' };
    }
  })();

  const renderChatPanel = (onCloseMobile?: () => void) => (
    <div className="flex h-full min-h-0 flex-col bg-[#111827]">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#1F2937] px-4">
        <div className="flex min-w-0 items-center gap-2">
          <MessageSquare className="h-4 w-4 shrink-0 text-indigo-400" />
          <span className="truncate text-sm font-semibold text-white">
            {partner ? `Chat with ${partner.displayName}` : 'Live Chat'}
          </span>
          {partner?.isPro && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
              <Crown className="h-2.5 w-2.5" />
              Pro
            </span>
          )}
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close chat panel"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
            <MessageSquare className="mb-2 h-6 w-6 opacity-40" />
            {connectionState === 'searching'
              ? 'Waiting for a match before starting the conversation...'
              : 'Say hello to kick things off!'}
          </div>
        )}

        {messages.map((msg) => {
          if (msg.type === 'system') {
            return (
              <div key={msg.id} className="my-2 text-center text-[11px] text-slate-400">
                {msg.text}
              </div>
            );
          }

          const isSelf = msg.senderId === 'self';
          return (
            <div key={msg.id} className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
              <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500">
                <span>{isSelf ? 'You' : msg.senderName}</span>
                <span className="font-mono tabular-nums">{formatMessageTime(msg.timestamp)}</span>
              </div>
              <div
                className={`max-w-[85%] break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                  isSelf
                    ? 'rounded-tr-sm bg-indigo-600 text-white'
                    : 'rounded-tl-sm border border-[#1F2937] bg-[#161F31] text-slate-100'
                }`}
              >
                {msg.text}
              </div>
            </div>
          );
        })}

        {partnerTyping && partner && (
          <div className="flex items-center gap-2 pt-1 text-xs text-slate-400">
            <span>{partner.displayName} is typing</span>
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="typing-dot-1 h-1.5 w-1.5 rounded-full bg-indigo-400" />
              <span className="typing-dot-2 h-1.5 w-1.5 rounded-full bg-indigo-400" />
              <span className="typing-dot-3 h-1.5 w-1.5 rounded-full bg-indigo-400" />
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="flex shrink-0 items-center justify-between gap-1 border-t border-[#1F2937] px-3 py-2">
        {QUICK_REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            disabled={!partner || connectionState !== 'connected'}
            onClick={() => onSendReaction(emoji)}
            className="flex h-8 flex-1 items-center justify-center rounded-lg text-base transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label={`Send ${emoji} reaction`}
          >
            {emoji}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 items-center gap-2 border-t border-[#1F2937] p-3"
      >
        <input
          type="text"
          maxLength={600}
          disabled={!partner || connectionState !== 'connected'}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            onSendTyping(e.target.value.trim().length > 0);
          }}
          placeholder={
            partner && connectionState === 'connected'
              ? 'Type a message...'
              : 'Connect with someone to chat...'
          }
          className="min-w-0 flex-1 rounded-xl border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!draft.trim() || !partner || connectionState !== 'connected'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#0B0F19] text-[#F3F4F6]">
      {/* Minimal Session Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#1F2937] bg-[#0B0F19] px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Globe className="h-4 w-4" />
            </div>
            <span className="hidden font-display text-base font-bold tracking-tight text-white sm:inline">
              VibeGlobe
            </span>
          </div>

          <span className="hidden h-4 w-px bg-[#1F2937] sm:inline-block" aria-hidden="true" />

          <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium">
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} aria-hidden="true" />
            <span className={statusMeta.text}>{statusMeta.label}</span>
          </div>

          {/* Partner Info Badge with Server-Verified Pro Badge */}
          {partner && (
            <>
              <span className="hidden h-4 w-px bg-[#1F2937] md:inline-block" aria-hidden="true" />
              <div className="hidden min-w-0 items-center gap-2 truncate text-xs text-slate-300 md:flex">
                <span className="font-medium text-white">
                  {partnerCountry.flag} {partner.displayName}
                </span>
                {partner.isPro && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                    <Crown className="h-2.5 w-2.5" />
                    Pro
                  </span>
                )}
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-400">{partnerCountry.name}</span>
                {partnerGenderLabel && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-indigo-300">{partnerGenderLabel}</span>
                  </>
                )}
                {partner.sharedInterests.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="truncate text-emerald-400">
                      Shared: {partner.sharedInterests.slice(0, 3).join(', ')}
                    </span>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Quick Controls */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Free Trial Countdown for free tier */}
          {!subscription.isSubscribed && (
            <button
              type="button"
              onClick={onOpenPricing}
              className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                subscription.freeSecondsRemaining <= 60
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                  : 'border-[#1F2937] bg-[#111827] text-slate-300 hover:border-indigo-500/50'
              }`}
              title="Remaining free trial time — click to upgrade"
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{formatTrialCountdown(subscription.freeSecondsRemaining)}</span>
            </button>
          )}

          <span className="hidden items-center gap-1.5 pr-1 font-mono text-xs text-slate-400 tabular-nums xl:inline-flex">
            {onlineCount} online
          </span>

          {/* Pro Save Partner / Favorite Button */}
          {partner && !partner.isDemo && (
            <button
              type="button"
              onClick={() => {
                if (!isPro) {
                  onOpenPricing();
                  return;
                }
                onToggleFavoritePartner();
              }}
              className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                isPartnerFavorited
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#1F2937] bg-[#111827] text-slate-300 hover:border-emerald-500/40 hover:text-white'
              }`}
              title={isPro ? 'Save partner to Favorites' : 'Upgrade to Pro to save favorites'}
            >
              <Heart className={`h-3.5 w-3.5 ${isPartnerFavorited ? 'fill-current' : ''}`} />
              <span className="hidden sm:inline">{isPartnerFavorited ? 'Saved' : 'Save'}</span>
            </button>
          )}

          {isVideoMode && (
            <button
              type="button"
              onClick={onToggleSafeMode}
              className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                safeMode
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#1F2937] bg-[#111827] text-slate-400 hover:text-white'
              }`}
              title="Toggle Safe Mode video blur protection"
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Safe Mode</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAutoRequeue}
            className={`hidden h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors sm:inline-flex ${
              autoRequeue
                ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                : 'border-[#1F2937] bg-[#111827] text-slate-400 hover:text-white'
            }`}
            title="Automatically search for a new match when partner leaves"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Auto-next</span>
          </button>

          {partner && (
            <button
              type="button"
              onClick={onOpenReport}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1F2937] bg-[#111827] px-2.5 text-xs font-medium text-rose-400 transition-colors hover:border-rose-500/50 hover:bg-rose-500/10"
              aria-label="Report and block user"
            >
              <Flag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Report</span>
            </button>
          )}
        </div>
      </header>

      {/* Conditional Solo Test Mode Banner */}
      {isDemoMode ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-indigo-500/30 bg-indigo-950/50 px-4 py-2 text-xs text-indigo-200">
          <span>
            <strong className="font-semibold text-white">Solo Test Mode:</strong> Simulated partner active. Open this URL in a second browser tab anytime to connect live via WebRTC.
          </span>
          <button
            type="button"
            onClick={onLeaveDemoToLive}
            className="whitespace-nowrap rounded-md bg-indigo-600 px-3 py-1 font-medium text-white transition-colors hover:bg-indigo-500"
          >
            Switch to live queue
          </button>
        </div>
      ) : (
        soloTestOfferVisible &&
        connectionState === 'searching' && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-950/40 px-4 py-2 text-xs text-amber-200">
            <span>
              No second user or tab in the queue yet ({searchSeconds}s). Open another tab to match live, or try Solo Test Mode.
            </span>
            <button
              type="button"
              onClick={onEnterSoloDemo}
              className="whitespace-nowrap rounded-md bg-amber-500 px-3 py-1 font-semibold text-[#0B0F19] transition-colors hover:bg-amber-400"
            >
              Try Solo Test Mode
            </button>
          </div>
        )
      )}

      {/* Main Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {isVideoMode ? (
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div className="relative min-h-0 flex-1 p-2 sm:p-3">
              <div className="relative grid h-full w-full grid-cols-1 gap-2 sm:gap-3 lg:grid-cols-2">
                {/* Remote Stranger Feed */}
                <div className="relative h-full w-full overflow-hidden rounded-2xl border border-[#1F2937] bg-[#111827]">
                  {connectionState === 'searching' && (
                    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                      <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
                        <div className="animate-orbit-slow absolute inset-0 rounded-full border border-indigo-500/40 border-t-indigo-400" />
                        <div className="animate-orbit-reverse absolute inset-3 rounded-full border border-emerald-500/30 border-b-emerald-400" />
                        {isPro ? (
                          <Crown className="h-8 w-8 text-emerald-400" />
                        ) : (
                          <Globe className="h-8 w-8 text-indigo-400" />
                        )}
                      </div>
                      <h2 className="text-lg font-semibold text-white">
                        {isPro
                          ? 'Priority queue matching'
                          : activeGenderPref
                          ? `Matching with ${activeGenderPref === 'woman' ? 'Women' : 'Men'}`
                          : 'Finding your next match'}
                      </h2>
                      <p className="mt-1.5 max-w-xs text-sm text-slate-400">
                        {exactLockActive
                          ? `Pro exact lock active — waiting strictly for ${userCountry.name}${
                              activeGenderPref ? ` · ${activeGenderPref === 'woman' ? 'Women' : 'Men'}` : ''
                            }${
                              selectedInterests.length > 0
                                ? ` · ${selectedInterests.slice(0, 3).join(', ')}`
                                : ''
                            }`
                          : genderLockActive && activeGenderPref
                          ? `Subscriber preference active — waiting strictly for a compatible ${
                              activeGenderPref === 'woman' ? 'woman' : 'man'
                            } match.`
                          : globalFallbackActive
                          ? 'No exact match found yet — searching anyone available worldwide.'
                          : `Looking in ${userCountry.name}${
                              activeGenderPref ? ` · ${activeGenderPref === 'woman' ? 'Women' : 'Men'}` : ''
                            }${
                              selectedInterests.length > 0
                                ? ` · ${selectedInterests.slice(0, 3).join(', ')}`
                                : ''
                            }`}
                      </p>
                      <div className="mt-4 font-mono text-xs text-slate-500 tabular-nums">
                        Elapsed: {searchSeconds}s
                        {!exactLockActive && !genderLockActive && !globalFallbackActive && searchSeconds < 5
                          ? ` · Expanding globally in ${5 - searchSeconds}s`
                          : ''}
                      </div>
                      {activeGenderPref && searchSeconds >= 5 && (
                        <button
                          type="button"
                          onClick={onSwitchToRandom}
                          className="mt-4 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3.5 py-1.5 text-xs font-medium text-indigo-300 transition-colors hover:border-indigo-500/50 hover:text-indigo-200"
                        >
                          Switch to Random (Anyone)
                        </button>
                      )}
                    </div>
                  )}

                  {connectionState === 'disconnected' && (
                    <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#1F2937] bg-[#0B0F19] text-slate-400">
                        <SkipForward className="h-6 w-6" />
                      </div>
                      <h2 className="text-lg font-semibold text-white">Stranger disconnected</h2>
                      <p className="mt-1.5 max-w-xs text-sm text-slate-400">
                        {disconnectReason?.message || 'Ready to meet someone new?'}
                      </p>
                      <button
                        type="button"
                        onClick={onNext}
                        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
                      >
                        <SkipForward className="h-4 w-4" />
                        Find Next Match
                      </button>
                    </div>
                  )}

                  {(connectionState === 'connected' || connectionState === 'connecting') && partner && (
                    <>
                      {isDemoMode ? (
                        <SoloDemoCanvas
                          name={partner.displayName}
                          countryCode={partner.country}
                          speaking={partnerTyping}
                          blurred={showBlurOverlay}
                        />
                      ) : (
                        <>
                          <video
                            ref={remoteVideoRef}
                            autoPlay
                            playsInline
                            className={`h-full w-full object-cover transition-[filter,transform] duration-300 ${
                              showBlurOverlay ? 'scale-105 blur-2xl' : 'scale-100 blur-0'
                            }`}
                          />
                          {!hasRemoteVideo && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#111827] p-6 text-center">
                              <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-full border border-indigo-500/40 bg-indigo-500/15 text-2xl font-bold text-indigo-200">
                                {partner.displayName.slice(0, 1).toUpperCase()}
                              </div>
                              <div className="flex items-center gap-2 text-base font-semibold text-white">
                                <span>
                                  {partnerCountry.flag} {partner.displayName}
                                </span>
                                {partner.isPro && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                                    <Crown className="h-2.5 w-2.5" />
                                    Pro
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 text-xs text-slate-400">
                                {connectionState === 'connecting'
                                  ? 'Establishing peer-to-peer video...'
                                  : 'Audio / Text active — camera feed unavailable'}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {showBlurOverlay && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0B0F19]/45 p-6 text-center backdrop-blur-sm">
                          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
                            <Shield className="h-6 w-6" />
                          </div>
                          <p className="text-sm font-medium text-white">
                            Safe Mode blur is active
                          </p>
                          <p className="mt-1 max-w-xs text-xs text-slate-300">
                            Video is gently blurred to keep your screen comfortable.
                          </p>
                          <button
                            type="button"
                            onClick={onToggleVideoRevealed}
                            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-[#0B0F19] transition-colors hover:bg-emerald-400"
                          >
                            <Eye className="h-4 w-4" />
                            Reveal Video
                          </button>
                        </div>
                      )}

                      {/* Partner overlay badge with verified Pro badge */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3.5 pt-10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-sm font-semibold text-white">
                              <span>
                                {partnerCountry.flag} {partner.displayName}
                              </span>
                              {partner.isPro && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-200">
                                  <Crown className="h-2.5 w-2.5" />
                                  Pro
                                </span>
                              )}
                              <span className="text-xs font-normal text-slate-300">
                                {partnerCountry.name}
                                {partnerGenderLabel ? ` · ${partnerGenderLabel}` : ''}
                              </span>
                            </div>
                            {partner.sharedInterests.length > 0 && (
                              <div className="mt-0.5 text-xs text-emerald-300">
                                Shared: {partner.sharedInterests.join(' · ')}
                              </div>
                            )}
                          </div>

                          {safeMode && videoRevealed && (
                            <button
                              type="button"
                              onClick={onToggleVideoRevealed}
                              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:bg-black/75"
                            >
                              <EyeOff className="h-3.5 w-3.5" />
                              Re-blur
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Floating Emoji Reactions */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                    {floatingReactions.map((r) => (
                      <span
                        key={r.id}
                        style={
                          {
                            left: `${r.leftPercent}%`,
                            bottom: '16%',
                            '--drift-x': `${r.driftX}px`,
                          } as React.CSSProperties
                        }
                        className="animate-reaction-float absolute text-3xl drop-shadow-lg sm:text-4xl"
                      >
                        {r.emoji}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Local Self-View with Pro Video Filters */}
                <div className="absolute right-4 top-4 z-20 h-36 w-28 overflow-hidden rounded-xl border border-white/20 bg-[#111827] shadow-2xl sm:h-44 sm:w-32 lg:static lg:h-full lg:w-full lg:rounded-2xl lg:border-[#1F2937] lg:shadow-none">
                  {localStream ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{ filter: appliedLocalFilter }}
                      className={`h-full w-full -scale-x-100 object-cover transition-opacity duration-200 ${
                        isCameraOff ? 'opacity-0' : 'opacity-100'
                      }`}
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-2 text-center text-slate-400">
                      <CameraOff className="h-6 w-6" />
                      <span className="mt-1.5 text-[11px] lg:text-xs">No camera feed</span>
                    </div>
                  )}

                  {localStream && isCameraOff && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#111827] text-slate-400">
                      <CameraOff className="h-6 w-6 lg:h-8 lg:w-8" />
                      <span className="mt-1.5 hidden text-xs lg:inline">Camera paused</span>
                    </div>
                  )}

                  {/* Pro Video Filter Picker Popover */}
                  {filtersMenuOpen && (
                    <div className="absolute bottom-12 left-3 right-3 z-20 hidden rounded-xl border border-[#1F2937] bg-[#0B0F19]/95 p-2.5 backdrop-blur-md lg:block">
                      <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1 font-medium text-white">
                          <Crown className="h-3 w-3 text-emerald-400" />
                          Pro Video Filters
                        </span>
                        <button
                          type="button"
                          onClick={() => setFiltersMenuOpen(false)}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {VIDEO_FILTERS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              if (!isPro && preset.id !== 'none') {
                                setFiltersMenuOpen(false);
                                onOpenPricing();
                                return;
                              }
                              onChangeVideoFilter(preset.id);
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                              videoFilter === preset.id
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                                : 'border-[#1F2937] bg-[#111827] text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 to-transparent px-2.5 py-2 text-[11px] font-medium text-white lg:p-3.5 lg:text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span>You {isMuted ? '· Muted' : ''}</span>
                      {isPro && (
                        <span className="hidden rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-200 lg:inline">
                          Pro
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFiltersMenuOpen((prev) => !prev)}
                      className="pointer-events-auto hidden items-center gap-1 rounded-lg bg-black/55 px-2 py-1 text-[11px] text-slate-200 backdrop-blur-md transition-colors hover:bg-black/75 lg:inline-flex"
                      title="Custom video filters (Pro)"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      <span>Filters</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {chatOpen && (
              <aside className="hidden h-full w-80 shrink-0 border-l border-[#1F2937] lg:block xl:w-96">
                {renderChatPanel()}
              </aside>
            )}
          </div>
        ) : (
          /* Text-Only Centered Workspace */
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-hidden border-x border-[#1F2937] bg-[#111827]">
            {connectionState === 'searching' && (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
                  <div className="animate-orbit-slow absolute inset-0 rounded-full border border-indigo-500/40 border-t-indigo-400" />
                  <MessageSquare className="h-7 w-7 text-indigo-400" />
                </div>
                <h2 className="text-lg font-semibold text-white">
                  {isPro
                    ? 'Priority queue matching...'
                    : activeGenderPref
                    ? `Matching with ${activeGenderPref === 'woman' ? 'Women' : 'Men'}...`
                    : 'Searching for a text partner...'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  {exactLockActive
                    ? `Pro exact lock active · ${userCountry.name}${
                        activeGenderPref ? ` · ${activeGenderPref === 'woman' ? 'Women' : 'Men'}` : ''
                      }`
                    : genderLockActive && activeGenderPref
                    ? `Subscriber preference active · Waiting for a ${
                        activeGenderPref === 'woman' ? 'woman' : 'man'
                      } match.`
                    : globalFallbackActive
                    ? 'Expanding search globally to pair you quickly.'
                    : `Matching preferences · ${userCountry.name}${
                        activeGenderPref ? ` · ${activeGenderPref === 'woman' ? 'Women' : 'Men'}` : ''
                      }`}
                </p>
                <div className="mt-3 font-mono text-xs text-slate-500 tabular-nums">
                  {searchSeconds}s elapsed
                </div>
                {activeGenderPref && searchSeconds >= 5 && (
                  <button
                    type="button"
                    onClick={onSwitchToRandom}
                    className="mt-4 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3.5 py-1.5 text-xs font-medium text-indigo-300 transition-colors hover:border-indigo-500/50 hover:text-indigo-200"
                  >
                    Switch to Random (Anyone)
                  </button>
                )}
              </div>
            )}

            {connectionState === 'disconnected' && (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                <h2 className="text-lg font-semibold text-white">Stranger disconnected</h2>
                <p className="mt-1.5 max-w-sm text-sm text-slate-400">
                  {disconnectReason?.message || 'Click Next to start another conversation.'}
                </p>
                <button
                  type="button"
                  onClick={onNext}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
                >
                  <SkipForward className="h-4 w-4" />
                  Find Next Match
                </button>
              </div>
            )}

            {(connectionState === 'connected' || connectionState === 'connecting') && (
              <div className="relative flex min-h-0 flex-1 flex-col">
                {renderChatPanel()}
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                  {floatingReactions.map((r) => (
                    <span
                      key={r.id}
                      style={
                        {
                          left: `${r.leftPercent}%`,
                          bottom: '18%',
                          '--drift-x': `${r.driftX}px`,
                        } as React.CSSProperties
                      }
                      className="animate-reaction-float absolute text-3xl"
                    >
                      {r.emoji}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {isVideoMode && mobileChatOpen && (
          <div className="fixed inset-x-0 bottom-[4.5rem] top-14 z-30 border-t border-[#1F2937] bg-[#111827] lg:hidden">
            {renderChatPanel(() => setMobileChatOpen(false))}
          </div>
        )}
      </div>

      {/* Bottom Core Controls Bar */}
      <footer className="flex h-[4.5rem] shrink-0 items-center justify-between gap-2 border-t border-[#1F2937] bg-[#0B0F19] px-3 sm:px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNext}
            className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 sm:px-5"
          >
            <SkipForward className="h-4 w-4" />
            <span>Next</span>
            <kbd className="hidden rounded bg-indigo-700/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-100 md:inline">
              Esc
            </kbd>
          </button>

          <button
            type="button"
            onClick={onStop}
            className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-[#1F2937] bg-[#111827] px-3.5 text-sm font-medium text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-300 sm:px-4"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span className="hidden sm:inline">Stop</span>
          </button>
        </div>

        {isVideoMode && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!localStream}
              onClick={onToggleMute}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
                isMuted
                  ? 'border-rose-500/60 bg-rose-600 text-white hover:bg-rose-500'
                  : 'border-[#1F2937] bg-[#111827] text-white hover:bg-slate-800'
              }`}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {isMuted ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
            </button>

            <button
              type="button"
              disabled={!localStream}
              onClick={onToggleCamera}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
                isCameraOff
                  ? 'border-rose-500/60 bg-rose-600 text-white hover:bg-rose-500'
                  : 'border-[#1F2937] bg-[#111827] text-white hover:bg-slate-800'
              }`}
              aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
            >
              {isCameraOff ? (
                <CameraOff className="h-4.5 w-4.5" />
              ) : (
                <Camera className="h-4.5 w-4.5" />
              )}
            </button>

            <button
              type="button"
              disabled={!localStream}
              onClick={onFlipCamera}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#1F2937] bg-[#111827] text-white transition-colors hover:bg-slate-800 disabled:opacity-40"
              aria-label="Flip camera"
            >
              <SwitchCamera className="h-4.5 w-4.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          {isVideoMode && (
            <>
              <button
                type="button"
                onClick={() => setChatOpen((prev) => !prev)}
                className={`hidden h-11 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 text-sm font-medium transition-colors lg:inline-flex ${
                  chatOpen
                    ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                    : 'border-[#1F2937] bg-[#111827] text-slate-300 hover:text-white'
                }`}
              >
                <MessageSquare className="h-4 w-4" />
                <span>{chatOpen ? 'Hide Chat' : 'Show Chat'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileChatOpen((prev) => !prev)}
                className={`relative inline-flex h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition-colors lg:hidden ${
                  mobileChatOpen
                    ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                    : 'border-[#1F2937] bg-[#111827] text-slate-300 hover:text-white'
                }`}
                aria-label="Toggle text chat"
              >
                <MessageSquare className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-emerald-500 px-1 font-mono text-[10px] font-bold text-[#0B0F19]">
                    {unreadCount}
                  </span>
                )}
              </button>
            </>
          )}
          {!isVideoMode && (
            <span className="hidden text-xs text-slate-500 sm:inline">
              Press <kbd className="rounded bg-[#111827] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">Esc</kbd> or{' '}
              <kbd className="rounded bg-[#111827] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">→</kbd> to skip
            </span>
          )}
        </div>
      </footer>
    </div>
  );
};
