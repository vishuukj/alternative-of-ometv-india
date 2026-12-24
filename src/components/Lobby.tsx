import React from 'react';
import {
  Globe,
  Video,
  MessageSquare,
  ShieldCheck,
  Users,
  Sparkles,
  ArrowRight,
  Lock,
  UserRound,
  UserCheck,
  CheckCircle2,
  Crown,
  Clock,
} from 'lucide-react';
import {
  COUNTRIES,
  formatTrialCountdown,
  GENDER_OPTIONS,
  INTEREST_TAGS,
  MATCH_PREFERENCE_OPTIONS,
} from '../constants';
import type { ChatMode, Gender, LegalSection, SubscriptionState, UserPreferences } from '../types';

interface LobbyProps {
  preferences: UserPreferences;
  onChangePreferences: (next: Partial<UserPreferences>) => void;
  guidelinesAccepted: boolean;
  onToggleGuidelinesAccepted: (checked: boolean) => void;
  onlineCount: number;
  socketConnected: boolean;
  subscription: SubscriptionState;
  onStartClick: (mode: ChatMode) => void;
  onOpenGuidelines: () => void;
  onOpenLegalSection: (section: LegalSection) => void;
  authReady: boolean;
  userLabel: string | null;
  isGuestUser: boolean;
  profileSyncing: boolean;
  blockedCount: number;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onOpenPricing: () => void;
  onSaveProfile: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  preferences,
  onChangePreferences,
  guidelinesAccepted,
  onToggleGuidelinesAccepted,
  onlineCount,
  socketConnected,
  subscription,
  onStartClick,
  onOpenGuidelines,
  onOpenLegalSection,
  authReady,
  userLabel,
  isGuestUser,
  profileSyncing,
  blockedCount,
  onOpenAuth,
  onOpenAccount,
  onOpenPricing,
  onSaveProfile,
}) => {
  const isPro = subscription.isSubscribed && subscription.tier === 'pro';
  const isMonthly = subscription.isSubscribed && subscription.tier === 'monthly';
  const isPaidSubscriber = subscription.isSubscribed;

  const toggleInterest = (tag: string) => {
    const exists = preferences.interests.includes(tag);
    if (exists) {
      onChangePreferences({
        interests: preferences.interests.filter((item) => item !== tag),
      });
    } else if (preferences.interests.length < 6) {
      onChangePreferences({
        interests: [...preferences.interests, tag],
      });
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#0B0F19] text-[#F3F4F6]">
      {/* Subtle atmospheric hero backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <img
          src="/src/assets/images/vibeglobe_hero_orb_1798085045326.jpg"
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-28 mix-blend-screen"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0F19]/65 via-[#0B0F19]/82 to-[#0B0F19]" />
      </div>

      {/* Minimal 3-Zone Top Navigation Bar */}
      <header className="relative z-10 border-b border-[#1F2937]/80 bg-[#0B0F19]/70 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
          {/* Zone 1: Brand */}
          <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Globe className="h-4.5 w-4.5" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-white">
              VibeGlobe
            </span>
          </div>

          {/* Zone 2: Clean Nav Links */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-400 md:flex">
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              How it works
            </a>
            <button
              type="button"
              onClick={onOpenGuidelines}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Guidelines
            </button>
            <button
              type="button"
              onClick={onOpenPricing}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Plans
            </button>
          </nav>

          {/* Zone 3: Live count, Upgrade CTA, and Account */}
          <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            <div className="hidden items-center gap-1.5 pr-1 text-xs font-medium text-slate-300 lg:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  socketConnected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span className="font-mono tabular-nums text-white">{onlineCount}</span>
              <span className="text-slate-400">online</span>
            </div>

            {!isPro && (
              <button
                type="button"
                onClick={onOpenPricing}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25"
              >
                <Crown className="h-3.5 w-3.5" />
                <span>{isMonthly ? 'Upgrade' : 'Plans'}</span>
              </button>
            )}

            {authReady && userLabel ? (
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:border-indigo-500/60"
              >
                {isPro ? (
                  <Crown className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5 text-indigo-400" />
                )}
                <span className="max-w-[110px] truncate">{userLabel}</span>
                {isPro && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                    Pro
                  </span>
                )}
                {!isPro && blockedCount > 0 && (
                  <span className="font-mono text-[10px] text-rose-300 tabular-nums">
                    ({blockedCount})
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1F2937] bg-[#111827] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:border-indigo-500/60"
              >
                <UserRound className="h-3.5 w-3.5 text-indigo-400" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Hero & Lobby Controls */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 py-10 sm:px-8 lg:py-14">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Hero Column */}
          <div className="flex flex-col justify-center lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-400">
              <span>Live peer-to-peer chat</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              {subscription.isSubscribed ? (
                <span className="text-indigo-300">
                  {isPro ? 'Pro Plan active (₹499/mo)' : 'Monthly Plan active (₹399/mo)'}
                </span>
              ) : subscription.trialExpired ? (
                <span className="text-amber-300">Free trial ended · Choose a plan</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-mono text-slate-300 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-emerald-400" />
                  {formatTrialCountdown(subscription.freeSecondsRemaining)} free trial left
                </span>
              )}
            </div>

            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
              Meet the World. Anytime. Anywhere.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              Instant one-on-one video and text conversations matched by region and shared interests. Powered by direct WebRTC video with built-in Safe Mode blur protection.
            </p>

            {/* Live presence readout — unboxed tabular metadata */}
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#1F2937] pt-6 text-sm text-slate-400">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-emerald-400" />
                <span className="font-mono font-semibold text-white tabular-nums">
                  {onlineCount}
                </span>
                <span>{onlineCount === 1 ? 'user online' : 'users online'}</span>
              </div>
              <span aria-hidden="true" className="hidden text-slate-700 sm:inline">
                /
              </span>
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-indigo-400" />
                <span>Direct peer-to-peer media</span>
              </div>
              <span aria-hidden="true" className="hidden text-slate-700 sm:inline">
                /
              </span>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-400" />
                <span>Safe Mode built in</span>
              </div>
            </div>
          </div>

          {/* Right Matchmaking Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-[#1F2937] bg-[#111827]/95 p-6 shadow-2xl backdrop-blur-sm sm:p-7">
              {/* Mode Segmented Toggle */}
              <div className="flex items-center rounded-xl bg-[#0B0F19] p-1">
                <button
                  type="button"
                  onClick={() => onChangePreferences({ mode: 'video' })}
                  className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    preferences.mode === 'video'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Video className="h-4 w-4" />
                  Video Chat
                </button>
                <button
                  type="button"
                  onClick={() => onChangePreferences({ mode: 'text' })}
                  className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    preferences.mode === 'text'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" />
                  Text-Only Chat
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Display Name */}
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    Display Name <span className="text-slate-500">(optional)</span>
                  </span>
                  <input
                    type="text"
                    maxLength={24}
                    value={preferences.displayName}
                    onChange={(e) => onChangePreferences({ displayName: e.target.value })}
                    placeholder="Stranger"
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </label>

                {/* Country / Region */}
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    Country / Region
                  </span>
                  <select
                    value={preferences.country}
                    onChange={(e) => onChangePreferences({ country: e.target.value })}
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    {COUNTRIES.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.flag} {country.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Gender & Subscriber-Only Match Preference */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-slate-300">
                    I am <span className="text-slate-500">(optional)</span>
                  </span>
                  <select
                    value={preferences.gender}
                    onChange={(e) => onChangePreferences({ gender: e.target.value as Gender })}
                    className="w-full rounded-xl border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2.5 text-sm text-white transition-colors focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    {GENDER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-300">Match with</span>
                    {!isPaidSubscriber && (
                      <button
                        type="button"
                        onClick={onOpenPricing}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-400 hover:text-emerald-300"
                      >
                        <Lock className="h-2.5 w-2.5" />
                        Subscribers
                      </button>
                    )}
                  </div>
                  <div className="flex rounded-xl border border-[#1F2937] bg-[#0B0F19] p-1">
                    {MATCH_PREFERENCE_OPTIONS.map((option) => {
                      const lockedOption = !isPaidSubscriber && option.value !== 'any';
                      const effectivePref = isPaidSubscriber ? preferences.matchPreference : 'any';
                      const active = effectivePref === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => {
                            if (lockedOption) {
                              onOpenPricing();
                              return;
                            }
                            onChangePreferences({ matchPreference: option.value });
                          }}
                          className={`flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : lockedOption
                              ? 'text-slate-500 hover:text-emerald-300'
                              : 'text-slate-400 hover:text-white'
                          }`}
                          title={
                            lockedOption
                              ? 'Subscribe to Monthly (₹399) or Pro (₹499) to match by gender'
                              : `Match with ${option.label}`
                          }
                        >
                          {lockedOption && <Lock className="h-2.5 w-2.5 shrink-0" />}
                          <span>{option.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                  {!isPaidSubscriber && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Free users connect randomly. Subscribe to choose Men or Women.
                    </p>
                  )}
                </div>
              </div>

              {/* Interest Tags */}
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">
                    Interests <span className="text-slate-500">(optional, up to 6)</span>
                  </span>
                  {preferences.interests.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangePreferences({ interests: [] })}
                      className="text-xs text-slate-400 transition-colors hover:text-indigo-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_TAGS.map((tag) => {
                    const active = preferences.interests.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleInterest(tag)}
                        aria-pressed={active}
                        className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-indigo-500/80 bg-indigo-500/20 text-indigo-200'
                            : 'border-[#1F2937] bg-[#0B0F19] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles: Safe Mode & Pro Exact Country/Interest Lock */}
              <div className="mt-5 space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-[#1F2937] bg-[#0B0F19]/80 px-4 py-3">
                  <div className="pr-3">
                    <div className="text-sm font-medium text-white">Safe Mode blur</div>
                    <div className="text-xs text-slate-400">
                      Blur incoming video until you click Reveal
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={preferences.safeMode}
                    onClick={() => onChangePreferences({ safeMode: !preferences.safeMode })}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      preferences.safeMode ? 'bg-emerald-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                        preferences.safeMode ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#1F2937] bg-[#0B0F19]/80 px-4 py-3">
                  <div className="pr-3">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-white">
                      <span>Exact country & interest lock</span>
                      <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                        <Crown className="h-2.5 w-2.5" />
                        Pro
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Skip 5s global fallback and match strictly by your filters
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPro && preferences.exactMatchOnly}
                    onClick={() => {
                      if (!isPro) {
                        onOpenPricing();
                        return;
                      }
                      onChangePreferences({ exactMatchOnly: !preferences.exactMatchOnly });
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isPro && preferences.exactMatchOnly ? 'bg-indigo-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                        isPro && preferences.exactMatchOnly ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Account Sync Status & Quick Save */}
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#1F2937] pt-3.5 text-xs">
                {userLabel && !isGuestUser ? (
                  <>
                    <div className="flex min-w-0 items-center gap-1.5 text-slate-400">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="truncate">
                        {profileSyncing ? 'Saving profile...' : 'Synced to your account'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={profileSyncing}
                      onClick={onSaveProfile}
                      className="shrink-0 whitespace-nowrap font-medium text-indigo-400 transition-colors hover:text-indigo-300 disabled:opacity-50"
                    >
                      Save now
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-slate-400">
                      {isGuestUser ? 'Guest mode active' : 'No account required'}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="shrink-0 whitespace-nowrap font-medium text-indigo-400 transition-colors hover:text-indigo-300"
                    >
                      Sign in to save preferences
                    </button>
                  </>
                )}
              </div>

              {/* 18+ Community Guidelines Checkbox */}
              <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-400">
                <input
                  type="checkbox"
                  checked={guidelinesAccepted}
                  onChange={(e) => onToggleGuidelinesAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#0B0F19] accent-indigo-600"
                />
                <span>
                  I confirm I am <strong className="text-slate-200">18+</strong> and agree to the{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenGuidelines();
                    }}
                    className="font-medium text-indigo-400 underline underline-offset-2 hover:text-indigo-300"
                  >
                    Community Guidelines
                  </button>{' '}
                  for respectful behavior.
                </span>
              </label>

              {/* Primary CTA */}
              <button
                type="button"
                disabled={!guidelinesAccepted}
                onClick={() => {
                  if (subscription.trialExpired && !subscription.isSubscribed) {
                    onOpenPricing();
                    return;
                  }
                  onStartClick(preferences.mode);
                }}
                className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-xl bg-indigo-600 px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {subscription.trialExpired && !subscription.isSubscribed ? (
                  <>
                    <Crown className="h-5 w-5" />
                    Choose a Plan to Continue
                  </>
                ) : preferences.mode === 'video' ? (
                  <>
                    <Video className="h-5 w-5" />
                    Start Video Chat
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-5 w-5" />
                    Start Text Chat
                  </>
                )}
                <ArrowRight className="h-4 w-4" />
              </button>

              {!guidelinesAccepted && (
                <p className="mt-2.5 text-center text-xs text-slate-500">
                  Accept the 18+ community guidelines above to start matching.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Clean 3-column feature row below hero */}
        <section
          id="how-it-works"
          className="mt-16 grid grid-cols-1 gap-8 border-t border-[#1F2937] pt-10 md:grid-cols-3"
        >
          <div>
            <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-base font-semibold text-white">Smart interest matching</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Standard plans widen globally after 5 seconds; Pro members unlock priority queue placement and exact country & interest locking.
            </p>
          </div>
          <div>
            <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Video className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-base font-semibold text-white">Live peer-to-peer streams</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Built on WebRTC with direct video, audio, and DataChannel messaging. Press Escape or Right Arrow anytime to skip to the next person.
            </p>
          </div>
          <div id="safety">
            <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-base font-semibold text-white">Safe Mode & instant report</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Keep incoming video blurred until you choose to reveal it, and persist blocked users across sessions and devices.
            </p>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#1F2937]/80 bg-[#0B0F19]/75 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-slate-400 sm:flex-row sm:px-8">
          <div className="text-center sm:text-left">
            <span className="font-display font-semibold text-white">VibeGlobe</span>
            <span className="mx-2 text-slate-600">·</span>
            <span className="text-slate-500">Meet the World. Anytime. Anywhere.</span>
          </div>

          <nav
            aria-label="Legal and support links"
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2"
          >
            {(
              [
                { id: 'rules', label: 'Rules' },
                { id: 'terms', label: 'Terms' },
                { id: 'privacy', label: 'Privacy' },
                { id: 'refund', label: 'Refund' },
                { id: 'contacts', label: 'Contacts' },
              ] as Array<{ id: LegalSection; label: string }>
            ).map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenLegalSection(item.id);
                }}
                className="font-medium text-slate-400 transition-colors hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
};
