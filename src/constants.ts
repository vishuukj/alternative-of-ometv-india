import type {
  CountryOption,
  Gender,
  MatchPreference,
  PaidPlanId,
  ReportReason,
  VideoFilterId,
} from './types';

export const COUNTRIES: CountryOption[] = [
  { code: 'GLOBAL', name: 'Global / Any Country', flag: '🌍' },
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱' },
  { code: 'SE', name: 'Sweden', flag: '🇸🇪' },
  { code: 'SG', name: 'Singapore', flag: '🇸🇬' },
  { code: 'PH', name: 'Philippines', flag: '🇵🇭' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'AR', name: 'Argentina', flag: '🇦🇷' },
];

export const INTEREST_TAGS: string[] = [
  'Coding',
  'Music',
  'Travel',
  'Gaming',
  'Movies',
  'Photography',
  'Fitness',
  'Art & Design',
  'Languages',
  'Books',
  'Tech',
  'Cooking',
];

export const QUICK_REACTIONS: string[] = ['👋', '😂', '🔥', '❤️', '👏', '😮'];

export const REPORT_REASONS: Array<{ value: ReportReason; label: string; description: string }> = [
  {
    value: 'inappropriate',
    label: 'Inappropriate behavior',
    description: 'Explicit, offensive, or unsafe conduct on video or chat.',
  },
  {
    value: 'spam',
    label: 'Spam or promotion',
    description: 'Unwanted links, scams, or repetitive automated messages.',
  },
  {
    value: 'abuse',
    label: 'Harassment or abuse',
    description: 'Hate speech, threats, bullying, or disrespectful remarks.',
  },
  {
    value: 'other',
    label: 'Other guideline issue',
    description: 'Something else that violates VibeGlobe community standards.',
  },
];

export const VIDEO_FILTERS: Array<{ id: VideoFilterId; label: string; cssFilter: string }> = [
  { id: 'none', label: 'Original', cssFilter: 'none' },
  { id: 'warm', label: 'Warm', cssFilter: 'sepia(0.18) saturate(1.18) contrast(1.04)' },
  { id: 'cool', label: 'Cool', cssFilter: 'hue-rotate(12deg) saturate(1.08) brightness(1.02)' },
  { id: 'noir', label: 'Noir', cssFilter: 'grayscale(1) contrast(1.15)' },
  { id: 'vivid', label: 'Vivid', cssFilter: 'saturate(1.38) contrast(1.08)' },
  { id: 'soft', label: 'Soft', cssFilter: 'brightness(1.07) contrast(0.94) saturate(0.96)' },
];

export function getVideoFilterCss(id: VideoFilterId): string {
  return VIDEO_FILTERS.find((f) => f.id === id)?.cssFilter ?? 'none';
}

export const GENDER_OPTIONS: Array<{ value: Gender; label: string }> = [
  { value: 'unspecified', label: 'Prefer not to say' },
  { value: 'man', label: 'Man' },
  { value: 'woman', label: 'Woman' },
  { value: 'other', label: 'Other' },
];

export const MATCH_PREFERENCE_OPTIONS: Array<{
  value: MatchPreference;
  label: string;
  shortLabel: string;
}> = [
  { value: 'any', label: 'Anyone (Random)', shortLabel: 'Anyone' },
  { value: 'woman', label: 'Women', shortLabel: 'Women' },
  { value: 'man', label: 'Men', shortLabel: 'Men' },
];

export function getGenderLabel(gender?: Gender): string | null {
  switch (gender) {
    case 'man':
      return 'Man';
    case 'woman':
      return 'Woman';
    case 'other':
      return 'Other';
    default:
      return null;
  }
}

export interface PlanDefinition {
  id: PaidPlanId;
  name: string;
  priceInr: number;
  amountPaise: number;
  tagline: string;
  features: string[];
  recommended?: boolean;
  ctaLabel: string;
}

export const SUBSCRIPTION_PLANS: Record<PaidPlanId, PlanDefinition> = {
  monthly: {
    id: 'monthly',
    name: 'Monthly',
    priceInr: 399,
    amountPaise: 39900,
    tagline: 'Everything you need for unlimited global conversations.',
    features: [
      'Unlimited global video & text chat',
      'Gender preference matching (Man ↔ Woman)',
      'No 10-minute session time limits',
      'Standard country & interest matching',
      'Completely ad-free experience',
    ],
    ctaLabel: 'Choose Monthly',
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceInr: 499,
    amountPaise: 49900,
    tagline: 'Faster matches, exact country locks, and exclusive tools for ₹100 more.',
    recommended: true,
    features: [
      'Everything in the Monthly Plan',
      'Priority matchmaking queue (faster pairing)',
      'Exact country & multi-interest lock (no forced fallback)',
      'Verified Pro badge on profile & partner info card',
      'Save & reconnect recent favorite partners',
      'Custom video filters & priority support',
    ],
    ctaLabel: 'Upgrade to Pro',
  },
};

export const FREE_TRIAL_SECONDS = 600;

export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const GLOBAL_FALLBACK_SECONDS = 5;
export const SOLO_TEST_OFFER_SECONDS = 10;

export function getCountryByCode(code: string): CountryOption {
  return COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];
}

export function formatTrialCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface DemoPersona {
  displayName: string;
  country: string;
  gender: Gender;
  interests: string[];
  isPro?: boolean;
  greeting: string;
  replies: string[];
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    displayName: 'Maya',
    country: 'JP',
    gender: 'woman',
    interests: ['Music', 'Travel', 'Photography', 'Coding'],
    isPro: true,
    greeting: 'Hey! Nice to meet you — I am running in Solo Test Mode since no second browser tab is in the queue yet.',
    replies: [
      'That sounds awesome! Open this app in a second browser tab anytime to test live peer-to-peer WebRTC video.',
      'Love that! You can try Safe Mode blur, flip camera, reactions, or press Escape to skip to the next match.',
      'Where are you connecting from today?',
      'Haha fair point! Have you explored any fun side projects or trips recently?',
      'Feel free to hit Next whenever you want to test re-matching or return to the live queue!',
    ],
  },
  {
    displayName: 'Lucas',
    country: 'DE',
    gender: 'man',
    interests: ['Coding', 'Gaming', 'Movies', 'Tech'],
    isPro: false,
    greeting: 'Yo! Solo Test Mode active — say hi or test out the emoji reactions and Safe Mode blur controls.',
    replies: [
      'Nice! Messages here work identically to live Socket.io and WebRTC DataChannel chats.',
      'What kind of music or movies have been on repeat for you lately?',
      'Pro tip: pressing Escape or Right Arrow skips straight to the next match.',
      'To test a real live video call, just open the same VibeGlobe URL in a second tab or another device!',
    ],
  },
  {
    displayName: 'Sofia',
    country: 'BR',
    gender: 'woman',
    interests: ['Art & Design', 'Music', 'Cooking', 'Languages'],
    isPro: true,
    greeting: 'Oi! Welcome to VibeGlobe Solo Test Mode. Everything in the chat interface is live to explore.',
    replies: [
      'That is cool! I really enjoy meeting people from different time zones.',
      'Try clicking the Report button if you want to test the safety modal and block flow too.',
      'Do you have a favorite comfort meal or coffee spot?',
      'Whenever a real friend joins from another tab, switch back to the live queue to pair instantly.',
    ],
  },
];
