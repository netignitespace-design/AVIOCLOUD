import React from 'react';
import { X, UserCheck, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { formatZarFromCents } from '../../portal/crmPipeline';

interface ConvertLeadModalProps {
  leadName: string;
  email: string;
  dealValueCents?: number;
  hasExistingClient?: boolean;
  isSubmitting?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

export function ConvertLeadModal({
  leadName,
  email,
  dealValueCents = 0,
  hasExistingClient = false,
  isSubmitting = false,
  error = null,
  onCancel,
  onConfirm,
}: ConvertLeadModalProps) {
  const { isDark } = useTheme();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0C1421]/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="convert-lead-modal-title"
    >
      <div
        className={`max-w-md w-full p-6 rounded-xl border shadow-2xl flex flex-col gap-4 ${
          isDark
            ? 'bg-[#172438] border-[#526984]/50 text-[#F1F4F8]'
            : 'bg-white border-[#DCE3EB] text-[#172438]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 id="convert-lead-modal-title" className="text-sm font-bold">
                Convert Lead to Client Account
              </h3>
              <p className={`text-[11px] truncate max-w-[260px] ${isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'}`}>
                {leadName} ({email})
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) onCancel();
            }}
            className="p-1.5 rounded-lg opacity-65 hover:opacity-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div
          className={`p-3.5 rounded-lg border text-xs space-y-2 ${
            isDark ? 'bg-[#101827] border-[#526984]/35' : 'bg-[#F9FAFC] border-[#DCE3EB]'
          }`}
        >
          <p className="font-semibold">Confirming this conversion will atomically:</p>
          <ul className={`space-y-1.5 text-[11px] ${isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'}`}>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Move pipeline stage to <strong>Won</strong> (100% probability) and log stage history.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                {hasExistingClient
                  ? 'Link this lead to its existing Client Profile without creating duplicates.'
                  : 'Create or match an active Client Profile idempotently by email.'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Preserve all existing lead follow-ups, audit logs, and affiliate attribution.
              </span>
            </li>
          </ul>
          {dealValueCents > 0 && (
            <div className="pt-2 border-t border-inherit flex items-center justify-between text-[11px]">
              <span className="opacity-70">Recorded Deal Value</span>
              <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatZarFromCents(dealValueCents)}
              </span>
            </div>
          )}
        </div>

        <p className={`text-[11px] ${isDark ? 'text-[#7F91A8]' : 'text-[#7F8DA0]'}`}>
          Services and invoices are not activated automatically — configure them after conversion from the client or Quotes & Invoices tab.
        </p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-inherit">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) onCancel();
            }}
            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isDark
                ? 'border-[#526984]/50 text-[#AAB7C7] hover:bg-white/5'
                : 'border-[#DCE3EB] text-[#526984] hover:bg-[#F4F6F9]'
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Confirm & Convert</span>
          </button>
        </div>
      </div>
    </div>
  );
}
