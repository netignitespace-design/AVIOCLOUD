import React, { useState } from 'react';
import { X, Ban, Loader2 } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { LOST_REASON_PRESETS } from '../../portal/crmPipeline';

interface LostLeadModalProps {
  leadName: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
}

export function LostLeadModal({
  leadName,
  isSubmitting = false,
  onCancel,
  onConfirm,
}: LostLeadModalProps) {
  const { isDark } = useTheme();
  const [selectedPreset, setSelectedPreset] = useState<string>(LOST_REASON_PRESETS[0]);
  const [customReason, setCustomReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const isOther = selectedPreset === 'Other';
  const finalReason = isOther ? customReason.trim() : selectedPreset.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalReason) {
      setValidationError('Please specify a lost reason before continuing.');
      return;
    }
    setValidationError(null);
    onConfirm(finalReason);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0C1421]/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lost-lead-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className={`max-w-md w-full p-6 rounded-xl border shadow-2xl flex flex-col gap-4 ${
          isDark
            ? 'bg-[#172438] border-[#526984]/50 text-[#F1F4F8]'
            : 'bg-white border-[#DCE3EB] text-[#172438]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/12 border border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Ban className="w-4 h-4" />
            </div>
            <div>
              <h3 id="lost-lead-modal-title" className="text-sm font-bold">
                Mark Lead as Lost
              </h3>
              <p className={`text-[11px] truncate max-w-[260px] ${isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'}`}>
                {leadName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className={`text-xs leading-relaxed ${isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'}`}>
          Specify why this opportunity is closing as Lost. The record and full timeline remain preserved for pipeline reporting and audit history.
        </p>

        <div className="space-y-2.5 text-xs">
          <div>
            <label
              htmlFor="lost-reason-select"
              className={`block text-[11px] font-semibold mb-1 ${
                isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'
              }`}
            >
              Primary Reason *
            </label>
            <select
              id="lost-reason-select"
              value={selectedPreset}
              onChange={(e) => {
                setSelectedPreset(e.target.value);
                setValidationError(null);
              }}
              className={`w-full px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-[#FF5A1F]/40 focus:border-[#FF5A1F] ${
                isDark
                  ? 'bg-[#101827] border-[#526984]/50 text-[#F1F4F8]'
                  : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#172438]'
              }`}
            >
              {LOST_REASON_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
              <option value="Other">Other (specify below)</option>
            </select>
          </div>

          {isOther && (
            <div>
              <label
                htmlFor="lost-reason-custom"
                className={`block text-[11px] font-semibold mb-1 ${
                  isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'
                }`}
              >
                Specify Reason *
              </label>
              <textarea
                id="lost-reason-custom"
                rows={2}
                required
                value={customReason}
                onChange={(e) => {
                  setCustomReason(e.target.value);
                  setValidationError(null);
                }}
                placeholder="Enter detailed reason..."
                className={`w-full px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-[#FF5A1F]/40 focus:border-[#FF5A1F] ${
                  isDark
                    ? 'bg-[#101827] border-[#526984]/50 text-[#F1F4F8]'
                    : 'bg-[#F9FAFC] border-[#DCE3EB] text-[#172438]'
                }`}
              />
            </div>
          )}

          {validationError && (
            <p className="text-[11px] text-rose-500 font-medium">{validationError}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-inherit">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className={`px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
              isDark
                ? 'border-[#526984]/50 text-[#AAB7C7] hover:bg-white/5'
                : 'border-[#DCE3EB] text-[#526984] hover:bg-[#F4F6F9]'
            }`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !finalReason}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Confirm Mark as Lost</span>
          </button>
        </div>
      </form>
    </div>
  );
}
