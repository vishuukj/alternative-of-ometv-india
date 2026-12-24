import React from 'react';
import { Globe, ShieldCheck, CheckCircle2, X } from 'lucide-react';

interface GuidelinesModalProps {
  open: boolean;
  onClose: () => void;
  accepted?: boolean;
  onAccept?: () => void;
}

export const GuidelinesModal: React.FC<GuidelinesModalProps> = ({
  open,
  onClose,
  accepted,
  onAccept,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guidelines-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="guidelines-title" className="text-lg font-semibold text-white">
                Community Guidelines
              </h2>
              <p className="text-xs text-slate-400">Keep VibeGlobe safe, welcoming, and respectful</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            aria-label="Close guidelines"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-300">
          <div className="flex gap-3 border-b border-[#1F2937] pb-4">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p>
              <strong className="font-medium text-white">18+ only.</strong> VibeGlobe is designed strictly for adults. Do not use the platform if you are under 18 years of age.
            </p>
          </div>
          <div className="flex gap-3 border-b border-[#1F2937] pb-4">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p>
              <strong className="font-medium text-white">Be respectful.</strong> No harassment, hate speech, explicit content, threats, or bullying. Treat strangers the way you would want to be treated.
            </p>
          </div>
          <div className="flex gap-3 border-b border-[#1F2937] pb-4">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p>
              <strong className="font-medium text-white">No spam or scams.</strong> Keep conversations genuine. Advertising, phishing links, and automated bots are prohibited.
            </p>
          </div>
          <div className="flex gap-3">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
            <p>
              <strong className="font-medium text-white">Protect your privacy.</strong> Avoid sharing your full name, home address, financial details, or passwords. Use Safe Mode blur and one-click Report anytime.
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            Close
          </button>
          {onAccept && !accepted && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="whitespace-nowrap rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              I Agree (18+)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
