import React from 'react';
import { Trash2, Power } from 'lucide-react';
import type { PackagePendingAction } from '../packagePricingActions';
import { Modal, Button, ErrorBanner, NoticeBanner } from '../../components/portal-ui';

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
  isDark: _isDark,
  isExecuting,
  errorMessage,
  onCancel,
  onConfirm,
}: PackageActionConfirmModalProps) {
  const isDelete = pendingAction.type === 'delete';
  const pkg = pendingAction.pkg;
  const refs = pkg.referenceCounts;
  const refTotal = refs?.totalReferences ?? 0;

  return (
    <Modal
      open={true}
      onClose={() => {
        if (!isExecuting) onCancel();
      }}
      preventClose={isExecuting}
      size="sm"
      title={
        <span className="inline-flex items-center gap-2.5">
          <span
            className={`w-7 h-7 rounded-md inline-flex items-center justify-center border shrink-0 ${
              isDelete
                ? 'bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400'
                : pendingAction.targetActive
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400'
            }`}
          >
            {isDelete ? <Trash2 className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
          </span>
          <span>
            {isDelete
              ? 'Delete Service Package'
              : pendingAction.targetActive
                ? 'Activate Service Package'
                : 'Deactivate Service Package'}
          </span>
        </span>
      }
      description={<span className="font-mono text-[11px]">{pkg.id}</span>}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isExecuting}>
            Cancel
          </Button>
          <Button
            variant={isDelete ? 'danger' : 'primary'}
            onClick={onConfirm}
            isLoading={isExecuting}
            disabled={isExecuting}
          >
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
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-xs leading-relaxed">
        {isDelete ? (
          <>
            <p className="text-[var(--portal-text)]">
              You are about to permanently delete <strong>{pkg.name}</strong> ({pkg.id}). Deletion
              is permanent, cannot be undone, and will be recorded in the append-only audit log.
            </p>
            <p className="text-[var(--portal-text-secondary)]">
              Packages referenced by existing client services, direct orders, or invoices cannot be
              deleted. Use Deactivate instead if historical records depend on this package.
            </p>

            {refTotal > 0 && (
              <NoticeBanner
                tone="warning"
                title={`${refTotal} existing record${refTotal === 1 ? '' : 's'} reference this package`}
                message={
                  <span className="font-mono text-[11px]">
                    Subscriptions: {refs?.subscriptions ?? 0} · Orders: {refs?.orders ?? 0} ·
                    Invoices: {refs?.invoices ?? 0}
                  </span>
                }
              />
            )}
          </>
        ) : pendingAction.targetActive ? (
          <p className="text-[var(--portal-text-secondary)]">
            Make <strong className="text-[var(--portal-text)]">{pkg.name}</strong> active again? It
            will immediately become visible and purchasable across public pages, onboarding
            checkout, and invoicing.
          </p>
        ) : (
          <p className="text-[var(--portal-text-secondary)]">
            Deactivate <strong className="text-[var(--portal-text)]">{pkg.name}</strong>? New
            checkouts and invoices will no longer accept this package, while all existing client
            subscriptions and historical invoices remain intact.
          </p>
        )}

        {errorMessage && <ErrorBanner message={errorMessage} />}
      </div>
    </Modal>
  );
}
