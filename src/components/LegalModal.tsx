import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Mail,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  X,
  Clock,
  Globe,
  AlertCircle,
} from 'lucide-react';
import type { LegalSection } from '../types';

interface LegalModalProps {
  open: boolean;
  activeTab: LegalSection;
  onChangeTab: (tab: LegalSection) => void;
  onClose: () => void;
}

const SUPPORT_EMAIL = 'support@vibeglobe.in';
const LAST_UPDATED = 'December 24, 2026';

const TABS: Array<{ id: LegalSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'rules', label: 'Rules', icon: ShieldAlert },
  { id: 'terms', label: 'Terms', icon: FileText },
  { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
  { id: 'refund', label: 'Refund', icon: RefreshCcw },
  { id: 'contacts', label: 'Contacts', icon: Mail },
];

export const LegalModal: React.FC<LegalModalProps> = ({
  open,
  activeTab,
  onChangeTab,
  onClose,
}) => {
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const copySupportEmail = async () => {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#1F2937] bg-[#111827] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#1F2937] px-5 py-4 sm:px-6">
          <div>
            <h2 id="legal-modal-title" className="font-display text-lg font-bold text-white sm:text-xl">
              VibeGlobe Policies & Support
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Last updated {LAST_UPDATED} · vibeglobe.in
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close policies dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#1F2937] bg-[#0B0F19]/60 px-4 py-2 sm:px-6">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:bg-[#111827] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 text-sm leading-relaxed text-slate-300 sm:px-6">
          {activeTab === 'rules' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">Community Rules</h3>
                <p className="mt-1 text-slate-400">
                  Every chat on VibeGlobe is meant to be safe, respectful, and welcoming. Breaking these rules may result in an immediate session disconnect, block, or account restriction.
                </p>
              </div>
              <ul className="space-y-2.5">
                <li className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-3.5">
                  <strong className="text-white">18+ Only:</strong> You must be at least 18 years old to use VibeGlobe. Underage use is strictly prohibited.
                </li>
                <li className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-3.5">
                  <strong className="text-white">No Explicit or Harmful Content:</strong> Nudity, sexually explicit acts, violence, self-harm, or illegal activity on video or text chat are not allowed.
                </li>
                <li className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-3.5">
                  <strong className="text-white">Respect Everyone:</strong> Harassment, hate speech, threats, bullying, or discriminatory language will not be tolerated.
                </li>
                <li className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-3.5">
                  <strong className="text-white">No Spam, Scams, or Impersonation:</strong> Do not advertise external links, solicit money, impersonate others, or run automated bots.
                </li>
                <li className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-3.5">
                  <strong className="text-white">Use Safe Mode & Report:</strong> Keep Safe Mode video blur on if preferred, and report/block any user who violates these guidelines.
                </li>
                <li className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-3.5">
                  <strong className="text-white">Protect Personal Info:</strong> Do not share private addresses, passwords, OTPs, banking information, or record others without consent.
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">Terms of Service</h3>
                <p className="mt-1 text-slate-400">
                  By accessing or using VibeGlobe (vibeglobe.in), you agree to be bound by these Terms of Service.
                </p>
              </div>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">1. Eligibility & Accounts</h4>
                <p>
                  You must be 18 years or older to use VibeGlobe. You are responsible for keeping your sign-in credentials secure and for activity occurring under your account. Guest sessions are provided for trial access only.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">2. Plans & Subscriptions</h4>
                <p>
                  New users receive a 10-minute (600-second) free trial of active chat time. Paid access is offered as 30-day plans in INR: <strong className="text-white">Monthly Plan (₹399)</strong> and <strong className="text-white">Pro Plan (₹499)</strong>. All prices are calculated and verified on our servers and processed securely via Razorpay. Features such as gender preference matching, priority queue placement, and Pro badges are enforced strictly on the server based on your verified active plan.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">3. Acceptable Use</h4>
                <p>
                  You agree to follow our Community Rules and applicable Indian and local laws. You may not attempt to bypass subscription limits, spoof matchmaking filters, reverse-engineer signaling APIs, or disrupt service for other users.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">4. User Interactions & Disclaimers</h4>
                <p>
                  VibeGlobe connects users in real time via peer-to-peer WebRTC technology. We do not pre-screen live conversations and are not responsible for user-generated speech, video, or behavior. The service is provided on an "as is" and "as available" basis without warranties of uninterrupted uptime.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">5. Suspension & Changes</h4>
                <p>
                  We reserve the right to suspend or terminate access for accounts that violate these Terms or our Community Rules. We may update these Terms periodically; continued use after updates means you accept the revised Terms. These Terms are governed by the laws of India.
                </p>
              </section>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">Privacy Policy</h3>
                <p className="mt-1 text-slate-400">
                  We collect only the minimum data needed to run matchmaking, keep users safe, and manage subscriptions.
                </p>
              </div>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">1. Information We Collect</h4>
                <p>
                  When you sign in with Google or Email, Firebase Authentication provides your unique user ID and basic account identifier. If you save preferences, we store your optional display name, country code, optional gender/match preference, interest tags, blocked user IDs, and saved favorites in Cloud Firestore.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">2. Video, Audio & Chat Privacy</h4>
                <p>
                  Live video and audio streams travel peer-to-peer using WebRTC and are <strong className="text-white">not recorded or stored</strong> on VibeGlobe servers. Text messages are relayed in real time during your active session and are not permanently archived.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">3. Payments & Third-Party Services</h4>
                <p>
                  Payments are processed directly by <strong className="text-white">Razorpay</strong>. VibeGlobe never sees or stores your card number, CVV, bank details, or UPI PIN. We use Google Firebase (Authentication & Firestore) for account security and preference storage.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">4. Safety Reports & Local Storage</h4>
                <p>
                  When you report a user, we store the reason and timestamp to help enforce blocks and prevent abuse. Your browser also stores lightweight preferences locally so your filters load quickly on your next visit.
                </p>
              </section>
              <section className="space-y-1.5">
                <h4 className="font-semibold text-white">5. Your Choices & Data Deletion</h4>
                <p>
                  You can unblock users, remove saved favorites, or update your profile anytime inside the Account menu. To request full deletion of your account and associated data, email <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-indigo-400 hover:underline">{SUPPORT_EMAIL}</a> from your registered email address.
                </p>
              </section>
            </div>
          )}

          {activeTab === 'refund' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Refund & Cancellation Policy
                </h3>
                <p className="mt-1 text-slate-400">
                  Clear, straightforward billing rules for VibeGlobe Monthly (₹399) and Pro (₹499) plans.
                </p>
              </div>
              <section className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-4">
                <h4 className="font-semibold text-white">1. Plan Billing & Cancellation</h4>
                <p className="mt-1 text-slate-300">
                  VibeGlobe paid plans (₹399 Monthly and ₹499 Pro) provide 30 days of digital access per purchase with no forced lock-in contract. You may stop using or decline to renew your plan at any time by simply not purchasing another 30-day cycle after expiry.
                </p>
              </section>
              <section className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-4">
                <h4 className="font-semibold text-white">2. Failed or Duplicate Payments</h4>
                <p className="mt-1 text-slate-300">
                  If money is deducted from your account for a failed payment or you are accidentally charged twice for the same order, the full excess amount will be refunded automatically to your original payment method via Razorpay within <strong className="text-white">5–7 business days</strong>.
                </p>
              </section>
              <section className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/70 p-4">
                <h4 className="font-semibold text-white">3. Refund Eligibility</h4>
                <p className="mt-1 text-slate-300">
                  Because VibeGlobe unlocks instant digital access immediately after payment confirmation, completed subscriptions are generally non-refundable once active—except for duplicate charges, billing errors, or verified technical outages that prevent you from using your paid plan. Eligible refund requests must be submitted within <strong className="text-white">7 days</strong> of purchase.
                </p>
              </section>
              <section className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                  <div>
                    <h4 className="font-semibold text-white">How to Request a Refund</h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      Email <a href={`mailto:${SUPPORT_EMAIL}?subject=VibeGlobe%20Refund%20Request`} className="font-semibold text-indigo-300 hover:underline">{SUPPORT_EMAIL}</a> with your registered email address, Razorpay Payment ID / Order ID, purchase date, and a short note explaining the issue. Our team responds within 24–48 business hours, and approved refunds settle in 5–7 business days.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'contacts' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">Contact Us</h3>
                <p className="mt-1 text-slate-400">
                  Need help with your account, safety reports, payments, or Pro upgrades? Reach out directly below.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/80 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                    <Mail className="h-4 w-4" />
                    <span>Support & Billing Email</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="truncate font-mono text-sm font-medium text-white hover:text-indigo-300"
                    >
                      {SUPPORT_EMAIL}
                    </a>
                    <button
                      type="button"
                      onClick={() => void copySupportEmail()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#1F2937] bg-[#111827] px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-indigo-500/50 hover:text-white"
                    >
                      {copiedEmail ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/80 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-indigo-400">
                    <Globe className="h-4 w-4" />
                    <span>Official Website</span>
                  </div>
                  <a
                    href="https://vibeglobe.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 block font-mono text-sm font-medium text-white hover:text-indigo-300"
                  >
                    https://vibeglobe.in
                  </a>
                </div>
              </div>

              <div className="rounded-xl border border-[#1F2937] bg-[#0B0F19]/80 p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <Clock className="h-4 w-4 text-emerald-400" />
                  <span>Support Hours & Response Time</span>
                </div>
                <p className="mt-2 text-sm text-slate-300">
                  Monday – Saturday · 10:00 AM – 7:00 PM IST. We aim to respond to all billing, refund, privacy, and safety emails within <strong className="text-white">24–48 business hours</strong> (Pro members receive priority support).
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  Operating entity: VibeGlobe · Country: India
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=VibeGlobe%20Support%20Request`}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
                >
                  <Mail className="h-4 w-4" />
                  Email Support
                </a>
                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=VibeGlobe%20Payment%20or%20Refund%20Inquiry`}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#1F2937] bg-[#0B0F19] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-white"
                >
                  <RefreshCcw className="h-4 w-4 text-emerald-400" />
                  Billing / Refund Help
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#1F2937] bg-[#0B0F19]/60 px-5 py-3 text-xs text-slate-500 sm:px-6">
          <span>VibeGlobe · 18+ Random Video & Text Chat</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#1F2937] bg-[#111827] px-3.5 py-1.5 font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
