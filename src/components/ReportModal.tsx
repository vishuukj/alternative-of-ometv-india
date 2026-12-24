import React, { useState } from 'react';
import { Flag, X, ShieldAlert } from 'lucide-react';
import { REPORT_REASONS } from '../constants';
import type { ReportReason } from '../types';

interface ReportModalProps {
  open: boolean;
  partnerName: string;
  onClose: () => void;
  onSubmit: (reason: ReportReason, note: string) => Promise<{ ok: boolean; error?: string }>;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  open,
  partnerName,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState<ReportReason>('inappropriate');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const result = await onSubmit(reason, note.trim());
    setSubmitting(false);
    if (result.ok) {
      setNote('');
      setReason('inappropriate');
      onClose();
    } else {
      setError(result.error || 'Could not send report. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#1F2937] bg-[#111827] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 id="report-modal-title" className="text-lg font-semibold text-white">
                Report & Block
              </h2>
              <p className="text-xs text-slate-400">
                Ends session with {partnerName} and prevents re-matching
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close report modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-xs font-medium text-slate-400">Select a reason</legend>
            {REPORT_REASONS.map((option) => {
              const selected = reason === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                    selected
                      ? 'border-rose-500/60 bg-rose-500/10'
                      : 'border-[#1F2937] bg-[#0B0F19]/60 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={option.value}
                    checked={selected}
                    onChange={() => setReason(option.value)}
                    className="mt-1 h-4 w-4 accent-rose-500"
                  />
                  <div>
                    <div className="text-sm font-medium text-white">{option.label}</div>
                    <div className="text-xs text-slate-400">{option.description}</div>
                  </div>
                </label>
              );
            })}
          </fieldset>

          <div>
            <label htmlFor="report-note" className="mb-1.5 block text-xs font-medium text-slate-400">
              Additional details (optional)
            </label>
            <textarea
              id="report-note"
              rows={2}
              maxLength={280}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Briefly describe what happened..."
              className="w-full resize-none rounded-xl border border-[#1F2937] bg-[#0B0F19] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-rose-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-60"
            >
              <Flag className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Report & Disconnect'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
