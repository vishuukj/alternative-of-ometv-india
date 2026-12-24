import React from 'react';
import type { User } from 'firebase/auth';
import {
  Crown,
  Heart,
  LogOut,
  ShieldBan,
  Trash2,
  UserCheck,
  X,
  ArrowUpRight,
  Clock,
} from 'lucide-react';
import { formatTrialCountdown, getCountryByCode } from '../constants';
import type { BlockedUserRecord, FavoritePartnerRecord, SubscriptionState } from '../types';

interface AccountModalProps {
  open: boolean;
  user: User | null;
  subscription: SubscriptionState;
  blockedUsers: BlockedUserRecord[];
  favorites: FavoritePartnerRecord[];
  onClose: () => void;
  onUnblock: (blockedUserId: string) => void;
  onRemoveFavorite: (partnerId: string) => void;
  onReconnectFavorite: (countryCode: string, sharedInterests: string[]) => void;
  onOpenPricing: () => void;
  onSignOut: () => void;
  onOpenAuthUpgrade: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  user,
  subscription,
  blockedUsers,
  favorites,
  onClose,
  onUnblock,
  onRemoveFavorite,
  onReconnectFavorite,
  onOpenPricing,
  onSignOut,
  onOpenAuthUpgrade,
}) => {
  if (!open || !user) return null;

  const isGuest = user.isAnonymous;
  const isPro = subscription.isSubscribed && subscription.tier === 'pro';
  const isMonthly = subscription.isSubscribed && subscription.tier === 'monthly';
  const label = isGuest
    ? 'Guest Account'
    : user.email || user.displayName || 'VibeGlobe Member';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-lg rounded-2xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isPro
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-indigo-500/15 text-indigo-400'
              }`}
            >
              {isPro ? <Crown className="h-5 w-5" /> : <UserCheck className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="account-modal-title" className="truncate text-lg font-semibold text-white">
                  {label}
                </h2>
                {isPro && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                    Pro
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {isGuest
                  ? 'Guest profile · Sign in to sync across devices'
                  : 'Synced profile · Preferences & blocks follow you across devices'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close account modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Subscription Status & Upgrade Card */}
        <div
          className={`mt-5 rounded-xl border p-4 ${
            isPro
              ? 'border-emerald-500/40 bg-emerald-950/20'
              : isMonthly
              ? 'border-indigo-500/40 bg-indigo-950/20'
              : 'border-[#1F2937] bg-[#0B0F19]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                {isPro ? (
                  <>
                    <Crown className="h-4 w-4 text-emerald-400" />
                    <span>Pro Plan · ₹499/month</span>
                  </>
                ) : isMonthly ? (
                  <span>Monthly Plan · ₹399/month</span>
                ) : (
                  <>
                    <Clock className="h-4 w-4 text-amber-400" />
                    <span>Free Trial</span>
                  </>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                {subscription.isSubscribed && subscription.subscriptionExpiresAt
                  ? `Active until ${formatDate(subscription.subscriptionExpiresAt)}`
                  : subscription.trialExpired
                  ? '10-minute free trial expired — upgrade to continue chatting'
                  : `${formatTrialCountdown(subscription.freeSecondsRemaining)} remaining of your 10-minute free trial`}
              </p>
            </div>

            {!isPro && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPricing();
                }}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-[#0B0F19] transition-colors hover:bg-emerald-400"
              >
                <Crown className="h-3.5 w-3.5" />
                {isMonthly ? 'Upgrade to Pro' : 'View Plans'}
              </button>
            )}
          </div>
        </div>

        {/* Favorites / Saved Recent Partners (Pro Feature) */}
        <div className="mt-5">
          <div className="flex items-center justify-between border-b border-[#1F2937] pb-2">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <Heart className="h-4 w-4 text-emerald-400" />
              Saved Partners
              {!isPro && (
                <span className="text-[11px] font-normal text-indigo-400">· Pro feature</span>
              )}
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {favorites.length}
            </span>
          </div>

          {!isPro ? (
            <div className="flex items-center justify-between gap-3 py-3 text-xs text-slate-400">
              <span>Upgrade to Pro (₹499/mo) to save favorite chat partners and reconnect faster.</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPricing();
                }}
                className="shrink-0 whitespace-nowrap font-medium text-emerald-400 hover:text-emerald-300"
              >
                Upgrade
              </button>
            </div>
          ) : favorites.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              Tap the heart icon during any chat to save a partner here.
            </p>
          ) : (
            <div className="mt-2.5 max-h-40 space-y-2 overflow-y-auto pr-1">
              {favorites.map((fav) => {
                const country = getCountryByCode(fav.country);
                return (
                  <div
                    key={fav.partnerId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#1F2937] bg-[#0B0F19] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-medium text-white">
                        <span className="truncate">
                          {country.flag} {fav.displayName}
                        </span>
                        {fav.isPro && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                            Pro
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {country.name} · {formatDate(fav.savedAt)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onReconnectFavorite(fav.country, fav.sharedInterests);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600/20 px-2.5 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-600/35"
                        title="Apply filters & search for this partner's region/interests"
                      >
                        <ArrowUpRight className="h-3 w-3" />
                        Match
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFavorite(fav.partnerId)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                        aria-label={`Remove ${fav.displayName} from favorites`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Blocked Users Section */}
        <div className="mt-5">
          <div className="flex items-center justify-between border-b border-[#1F2937] pb-2">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <ShieldBan className="h-4 w-4 text-rose-400" />
              Blocked Users
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {blockedUsers.length}
            </span>
          </div>

          {blockedUsers.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              No blocked users yet. Reported users stay blocked across sessions and devices.
            </p>
          ) : (
            <div className="mt-2.5 max-h-40 space-y-2 overflow-y-auto pr-1">
              {blockedUsers.map((entry) => (
                <div
                  key={entry.blockedUserId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#1F2937] bg-[#0B0F19] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-white">
                      {entry.displayName}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                      <span className="capitalize">{entry.reason}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDate(entry.createdAt)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnblock(entry.blockedUserId)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1F2937] bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#1F2937] pt-4">
          {isGuest ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuthUpgrade();
              }}
              className="whitespace-nowrap rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
            >
              Sign in to sync
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              {isPro ? 'Priority support enabled' : 'Signed in with Firebase Auth'}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              onSignOut();
              onClose();
            }}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#1F2937] bg-[#0B0F19] px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-rose-500/50 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </button>
        </div>
      </div>
    </div>
  );
};
