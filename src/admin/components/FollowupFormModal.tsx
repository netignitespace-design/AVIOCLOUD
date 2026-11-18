import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { Loader2, CheckCircle2, Link2 } from 'lucide-react';
import {
  Modal,
  Button,
  Card,
  Field,
  Input,
  Select,
  Textarea,
  SearchInput,
  ErrorBanner,
  Badge,
} from '../../components/portal-ui';
import {
  AdminUserOption,
  CATEGORY_GUIDANCE,
  CATEGORY_LABELS,
  FOLLOWUP_TYPE_LABELS,
  FollowupCategory,
  FollowupPriority,
  FollowupType,
  HydratedFollowup,
  PRIORITY_LABELS,
  PrimaryRecordType,
  RECORD_TYPE_LABELS,
  toJohannesburgDateAndTimeInputs,
} from './followupUtils';

interface FollowupSearchRecord {
  recordType: PrimaryRecordType;
  id: string;
  label: string;
  secondaryLabel: string;
}

interface FollowupFormModalProps {
  mode: 'create' | 'edit';
  initialFollowup?: HydratedFollowup | null;
  lockedRecord?: {
    recordType: PrimaryRecordType;
    recordId: string;
    recordLabel: string;
    defaultCategory?: FollowupCategory;
  };
  onClose: () => void;
  onSuccess: (followup: HydratedFollowup) => void;
}

export function FollowupFormModal({
  mode,
  initialFollowup,
  lockedRecord,
  onClose,
  onSuccess,
}: FollowupFormModalProps) {
  const { token } = usePortalAuth();

  const defaultDt = toJohannesburgDateAndTimeInputs(
    mode === 'edit' && initialFollowup ? initialFollowup.scheduledAt : null
  );

  const [title, setTitle] = useState(mode === 'edit' && initialFollowup ? initialFollowup.title : '');
  const [category, setCategory] = useState<FollowupCategory>(
    mode === 'edit' && initialFollowup
      ? initialFollowup.category
      : lockedRecord?.defaultCategory || 'sales'
  );
  const [recordType, setRecordType] = useState<PrimaryRecordType>(
    mode === 'edit' && initialFollowup
      ? initialFollowup.recordType
      : lockedRecord?.recordType || 'lead'
  );
  const [recordId, setRecordId] = useState<string>(
    mode === 'edit' && initialFollowup
      ? initialFollowup.recordId
      : lockedRecord?.recordId || ''
  );
  const [selectedRecordLabel, setSelectedRecordLabel] = useState<string>(
    mode === 'edit' && initialFollowup
      ? `${initialFollowup.recordReference} (${initialFollowup.contactOrBusinessName})`
      : lockedRecord?.recordLabel || ''
  );

  const [notes, setNotes] = useState(
    mode === 'edit' && initialFollowup ? initialFollowup.notes || '' : ''
  );
  const [followupType, setFollowupType] = useState<FollowupType>(
    mode === 'edit' && initialFollowup ? initialFollowup.followupType : 'call'
  );
  const [dueDate, setDueDate] = useState(defaultDt.date);
  const [dueTime, setDueTime] = useState(defaultDt.time);
  const [priority, setPriority] = useState<FollowupPriority>(
    mode === 'edit' && initialFollowup ? initialFollowup.priority : 'normal'
  );
  const [assignedTo, setAssignedTo] = useState<string>(
    mode === 'edit' && initialFollowup ? initialFollowup.assignedTo || '' : ''
  );

  const [admins, setAdmins] = useState<AdminUserOption[]>([]);
  const [adminsLoading, setAdminsLoading] = useState(false);

  const [recordSearch, setRecordSearch] = useState('');
  const [recordOptions, setRecordOptions] = useState<FollowupSearchRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRecordLocked = mode === 'edit' || Boolean(lockedRecord);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setAdminsLoading(true);
    fetch('/api/portal/admin/followups/administrators', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((json) => {
        if (active && json.success && Array.isArray(json.administrators)) {
          setAdmins(json.administrators);
        }
      })
      .catch((err) => console.warn('Notice loading admins:', err))
      .finally(() => {
        if (active) setAdminsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token || isRecordLocked) return;
    let active = true;
    const timer = setTimeout(() => {
      setRecordsLoading(true);
      const params = new URLSearchParams({ type: recordType, q: recordSearch.trim() });
      fetch(`/api/portal/admin/followups/records/search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => res.json())
        .then((json) => {
          if (active && json.success && Array.isArray(json.records)) {
            setRecordOptions(json.records);
          }
        })
        .catch((err) => console.warn('Notice searching linkable records:', err))
        .finally(() => {
          if (active) setRecordsLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [token, isRecordLocked, recordType, recordSearch]);

  const handleCategoryChange = (nextCategory: FollowupCategory) => {
    setCategory(nextCategory);
    if (!isRecordLocked) {
      const recommended = CATEGORY_GUIDANCE[nextCategory].recommendedTypes;
      if (!recommended.includes(recordType)) {
        setRecordType(recommended[0]);
        setRecordId('');
        setSelectedRecordLabel('');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Follow-up title is required.');
      return;
    }
    if (!recordId) {
      setError('Please select a valid related record before creating this follow-up.');
      return;
    }
    if (!dueDate || !dueTime) {
      setError('Due date and due time are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      if (mode === 'create') {
        const res = await fetch('/api/portal/admin/followups', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: cleanTitle,
            category,
            recordType,
            recordId,
            notes: notes.trim() || null,
            followupType,
            dueDate,
            dueTime,
            priority,
            assignedTo: assignedTo || null,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Failed to create follow-up.');
        }
        onSuccess(json.followup);
      } else if (initialFollowup) {
        const res = await fetch(`/api/portal/admin/followups/${initialFollowup.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: cleanTitle,
            category,
            followupType,
            notes: notes.trim() || null,
            dueDate,
            dueTime,
            priority,
            assignedTo: assignedTo || null,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Failed to update follow-up.');
        }
        onSuccess(json.followup);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to save follow-up.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const guidance = CATEGORY_GUIDANCE[category];

  return (
    <Modal
      open={true}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      preventClose={isSubmitting}
      size="lg"
      title={mode === 'create' ? 'Create Follow-up & Reminder' : 'Edit Follow-up Details'}
      description={mode === 'create' ? 'Schedule action (Africa/Johannesburg)' : 'Modify follow-up details'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="followup-form-modal-form"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting || !recordId}
          >
            {mode === 'create' ? 'Schedule Follow-up' : 'Save Changes'}
          </Button>
        </>
      }
    >
      <form id="followup-form-modal-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        {error && <ErrorBanner message={error} />}

        <Field label="Title" htmlFor="fol-title" required>
          <Input
            id="fol-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Confirm hosting migration window with client"
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Category" htmlFor="fol-category" required>
            <Select
              id="fol-category"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as FollowupCategory)}
            >
              {(Object.keys(CATEGORY_LABELS) as FollowupCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Follow-up Type" htmlFor="fol-type" required>
            <Select
              id="fol-type"
              value={followupType}
              onChange={(e) => setFollowupType(e.target.value as FollowupType)}
            >
              {(Object.keys(FOLLOWUP_TYPE_LABELS) as FollowupType[]).map((ft) => (
                <option key={ft} value={ft}>
                  {FOLLOWUP_TYPE_LABELS[ft]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <p className="text-[11px] text-[var(--portal-text-muted)] -mt-1">{guidance.hint}</p>

        {/* Related Record Linking */}
        <Card padding="sm" surface="subtle" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[var(--portal-text-secondary)] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[var(--portal-text-muted)]" />
              <span>Primary Linked Record (Required)</span>
            </span>
            {selectedRecordLabel && (
              <Badge tone="success" size="sm">
                <CheckCircle2 className="w-3 h-3" />
                <span>Linked</span>
              </Badge>
            )}
          </div>

          {isRecordLocked ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-[10px] font-mono text-[var(--portal-text-muted)] block mb-0.5">
                  Record Type
                </span>
                <div className="font-semibold text-[var(--portal-text)]">
                  {RECORD_TYPE_LABELS[recordType]}
                </div>
              </div>
              <div>
                <span className="text-[10px] font-mono text-[var(--portal-text-muted)] block mb-0.5">
                  Linked Record
                </span>
                <div className="font-semibold text-[var(--portal-text)] truncate">
                  {selectedRecordLabel}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Related Record Type" htmlFor="fol-record-type" required>
                  <Select
                    id="fol-record-type"
                    value={recordType}
                    onChange={(e) => {
                      setRecordType(e.target.value as PrimaryRecordType);
                      setRecordId('');
                      setSelectedRecordLabel('');
                      setRecordSearch('');
                    }}
                  >
                    {(Object.keys(RECORD_TYPE_LABELS) as PrimaryRecordType[]).map((rt) => (
                      <option key={rt} value={rt}>
                        {RECORD_TYPE_LABELS[rt]}
                        {guidance.recommendedTypes.includes(rt) ? ' (Recommended)' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field
                  label={`Search ${RECORD_TYPE_LABELS[recordType]}s`}
                  htmlFor="fol-record-search"
                >
                  <SearchInput
                    id="fol-record-search"
                    value={recordSearch}
                    onChange={setRecordSearch}
                    placeholder={`Filter ${RECORD_TYPE_LABELS[recordType].toLowerCase()}...`}
                  />
                </Field>
              </div>

              <Field label="Select Related Record" htmlFor="fol-record-id" required>
                {recordsLoading ? (
                  <div className="flex items-center gap-2 py-2 text-[var(--portal-text-muted)] text-[11px]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching live records...</span>
                  </div>
                ) : (
                  <Select
                    id="fol-record-id"
                    required
                    value={recordId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRecordId(val);
                      const match = recordOptions.find((o) => o.id === val);
                      setSelectedRecordLabel(match ? match.label : '');
                    }}
                  >
                    <option value="">
                      {recordOptions.length === 0
                        ? `No ${RECORD_TYPE_LABELS[recordType].toLowerCase()} records found`
                        : `-- Choose ${RECORD_TYPE_LABELS[recordType]} --`}
                    </option>
                    {recordOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({opt.secondaryLabel})
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
          )}
        </Card>

        {/* Due Date, Time, Priority, Assigned */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label="Due Date (SAST)" htmlFor="fol-due-date" required>
            <Input
              id="fol-due-date"
              type="date"
              required
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </Field>

          <Field label="Due Time (SAST)" htmlFor="fol-due-time" required>
            <Input
              id="fol-due-time"
              type="time"
              required
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
            />
          </Field>

          <Field label="Priority" htmlFor="fol-priority" required>
            <Select
              id="fol-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as FollowupPriority)}
            >
              {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Assigned Admin" htmlFor="fol-assigned">
            <Select
              id="fol-assigned"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              disabled={adminsLoading}
            >
              <option value="">{adminsLoading ? 'Loading...' : 'Auto / Current Admin'}</option>
              {admins.map((adm) => (
                <option key={adm.id} value={adm.id}>
                  {adm.fullName}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Description / Notes" htmlFor="fol-notes">
          <Textarea
            id="fol-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Context, agenda, SLA commitments, or talking points..."
          />
        </Field>
      </form>
    </Modal>
  );
}
