import React, { useState } from 'react';
import { Ban } from 'lucide-react';
import { LOST_REASON_PRESETS } from '../../portal/crmPipeline';
import { Modal, Button, Field, Select, Textarea, ErrorBanner } from '../../components/portal-ui';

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
    <Modal
      open={true}
      onClose={() => {
        if (!isSubmitting) onCancel();
      }}
      preventClose={isSubmitting}
      size="sm"
      title={
        <span className="inline-flex items-center gap-2">
          <span className="w-7 h-7 rounded-md bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center shrink-0">
            <Ban className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span>Mark Lead as Lost</span>
        </span>
      }
      description={leadName}
      footer={
        <>
          <Button variant="secondary" disabled={isSubmitting} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="lost-lead-modal-form"
            variant="danger"
            isLoading={isSubmitting}
            disabled={isSubmitting || !finalReason}
          >
            Confirm Mark as Lost
          </Button>
        </>
      }
    >
      <form id="lost-lead-modal-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        <p className="text-[var(--portal-text-secondary)] leading-relaxed">
          Specify why this opportunity is closing as Lost. The record and full timeline remain
          preserved for pipeline reporting and audit history.
        </p>

        {validationError && <ErrorBanner message={validationError} />}

        <Field label="Primary Reason" htmlFor="lost-reason-select" required>
          <Select
            id="lost-reason-select"
            value={selectedPreset}
            onChange={(e) => {
              setSelectedPreset(e.target.value);
              setValidationError(null);
            }}
          >
            {LOST_REASON_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {preset}
              </option>
            ))}
            <option value="Other">Other (specify below)</option>
          </Select>
        </Field>

        {isOther && (
          <Field label="Specify Reason" htmlFor="lost-reason-custom" required>
            <Textarea
              id="lost-reason-custom"
              rows={2}
              required
              value={customReason}
              onChange={(e) => {
                setCustomReason(e.target.value);
                setValidationError(null);
              }}
              placeholder="Enter detailed reason..."
            />
          </Field>
        )}
      </form>
    </Modal>
  );
}
