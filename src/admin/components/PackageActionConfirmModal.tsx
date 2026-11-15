import React from 'react';
import { X, AlertCircle, Trash2, Power, Loader2 } from 'lucide-react';
import type { PackagePendingAction } from '../packagePricingActions';

interface PackageActionConfirmModalProps {
  pendingAction: PackagePendingAction;
  isDark: boolean;
  isExecuting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function PackageActionConfirmModal({
  pendingAction,
  isDark,
  isExecuting,
  errorMessage,
  onCancel,
  onConfirm,
}: PackageActionConfirmModalProps) {
  const isDelete = pendingAction.type === 'delete';
  const pkg = pendingAction.pkg;
  const refs = pkg.referenceCounts;
  const refTotal = refs?.totalReferences ?? 0;

  const surfaceClass = isDark
    ? 'bg-[#18181B] border-[#27272A] text-[#F1F4F8]'
    : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]';

  const secondaryBtnClass = isDark
    ? 'border-[#27272A] hover:bg-white/5 text-[#F1F4F8]'
    : 'border-[#E2E8F0] hover:bg-zinc-50 text-[#18181B]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="package-action-modal-title"
    >
      <div className={`w-full max-w-md p-6 rounded-2xl border shadow-2xl flex flex-col gap-4 ${surfaceClass}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${
                isDelete
                  ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                  : pendingAction.targetActive
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
              }`}
            >
              {isDelete ? <Trash2 className="w-4 h-4" /> : <Power className="w-4 h-4" />}
            </div>
            <div>
              <h3 id="package-action-modal-title" className="text-base font-bold leading-tight">
                {isDelete
                  ? 'Delete Service Package'
                  : pendingAction.targetActive
                    ? 'Activate Service Package'
                    : 'Deactivate Service Package'}
              </h3>
              <p className="text-[11px] font-mono opacity-65 mt-0.5">{pkg.id}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isExecuting}
            aria-label="Close confirmation dialog"
            className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isDelete ? (
          <div className="flex flex-col gap-3 text-xs leading-relaxed">
            <p className="opacity-90">
              You are about to permanently delete <strong>{pkg.name}</strong> ({pkg.id}). Deletion is permanent, cannot be undone, and will be recorded in the append-only audit log.
            </p>
            <p className="opacity-75">
              Packages referenced by existing client services, direct orders, or invoices cannot be deleted. Use Deactivate instead if historical records depend on this package.
            </p>

            {refTotal > 0 && (
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {refTotal} existing record{refTotal === 1 ? '' : 's'} reference this package
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5 font-mono">
                    Subscriptions: {refs?.subscriptions ?? 0} · Orders: {refs?.orders ?? 0} · Invoices: {refs?.invoices ?? 0}
                  </p>
                </div>
              </div>
            )}
          </div>
        ) : pendingAction.targetActive ? (
          <p className="text-xs leading-relaxed opacity-85">
            Make <strong>{pkg.name}</strong> active again? It will immediately become visible and purchasable across public pages, onboarding checkout, and invoicing.
          </p>
        ) : (
          <p className="text-xs leading-relaxed opacity-85">
            Deactivate <strong>{pkg.name}</strong>? New checkouts and invoices will no longer accept this package, while all existing client subscriptions and historical invoices remain intact.
          </p>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 flex items-start gap-2 text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-inherit">
          <button
            type="button"
            onClick={onCancel}
            disabled={isExecuting}
            className={`px-4 py-2 rounded-xl border text-xs font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${secondaryBtnClass}`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isExecuting}
            className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              isDelete
                ? 'bg-red-600 text-white hover:bg-red-500'
                : pendingAction.targetActive
                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'bg-amber-600 text-white hover:bg-amber-500'
            }`}
          >
            {isExecuting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isDelete
                ? isExecuting
                  ? 'Deleting...'
                  : 'Delete Package'
                : pendingAction.targetActive
                  ? isExecuting
                    ? 'Activating...'
                    : 'Activate'
                  : isExecuting
                    ? 'Deactivating...'
                    : 'Deactivate'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
