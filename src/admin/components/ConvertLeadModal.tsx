import React from 'react';
import { UserCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import { formatZarFromCents } from '../../portal/crmPipeline';
import { Modal, Button, Card } from '../../components/portal-ui';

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
  return (
    <Modal
      open={true}
      onClose={() => {
        if (!isSubmitting) onCancel();
      }}
      preventClose={isSubmitting}
      size="sm"
      title={
        <span className="inline-flex items-center gap-2">
          <span className="w-7 h-7 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center shrink-0">
            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span>Convert Lead to Client Account</span>
        </span>
      }
      description={`${leadName} (${email})`}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) onCancel();
            }}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting}
            onClick={onConfirm}
          >
            Confirm & Convert
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-xs">
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/8 text-rose-700 dark:text-rose-300 flex items-start gap-2.5 text-xs leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <Card padding="sm" surface="subtle" className="space-y-2.5">
          <p className="font-semibold text-[var(--portal-text)]">
            Confirming this conversion will atomically:
          </p>
          <ul className="space-y-2 text-[11px] text-[var(--portal-text-secondary)]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Move pipeline stage to <strong className="text-[var(--portal-text)]">Won</strong>{' '}
                (100% probability) and log stage history.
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
            <div className="pt-2.5 border-t border-[var(--portal-border)] flex items-center justify-between text-[11px]">
              <span className="text-[var(--portal-text-muted)]">Recorded Deal Value</span>
              <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatZarFromCents(dealValueCents)}
              </span>
            </div>
          )}
        </Card>

        <p className="text-[11px] text-[var(--portal-text-muted)] leading-relaxed">
          Services and invoices are not activated automatically — configure them after conversion
          from the client profile or Quotes & Invoices tab.
        </p>
      </div>
    </Modal>
  );
}
