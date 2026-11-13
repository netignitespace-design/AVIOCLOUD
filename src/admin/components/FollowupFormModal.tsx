import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { X, Loader2, Search, AlertCircle, CheckCircle2, Link2 } from 'lucide-react';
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
  const { isDark } = useTheme();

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

  // Live lookups
  const [admins, setAdmins] = useState<AdminUserOption[]>([]);
  const [adminsLoading, setAdminsLoading] = useState(false);

  const [recordSearch, setRecordSearch] = useState('');
  const [recordOptions, setRecordOptions] = useState<FollowupSearchRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRecordLocked = mode === 'edit' || Boolean(lockedRecord);

  // Fetch active administrators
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

  // Search linkable records when creating without a locked record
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

  const surface = isDark ? 'bg-[#14141A] border-[#27272A] text-[#F1F4F8]' : 'bg-white border-[#E4E4E7] text-[#18181B]';
  const inputCls = `w-full px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 ${
    isDark ? 'bg-[#0E0E13] border-[#27272A] text-[#F1F4F8]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#18181B]'
  }`;

  const guidance = CATEGORY_GUIDANCE[category];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div className={`w-full max-w-2xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${surface}`}>
        <div className="px-6 py-4 border-b border-inherit flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 block">
              {mode === 'create' ? 'Schedule Action' : 'Modify Follow-up'}
            </span>
            <h3 className="text-base font-bold">
              {mode === 'create' ? 'Create Follow-up & Reminder' : 'Edit Follow-up Details'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Title */}
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
              1. Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Confirm hosting migration window with client"
              className={inputCls}
            />
          </div>

          {/* 2. Category + 6. Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
                2. Category *
              </label>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as FollowupCategory)}
                className={inputCls}
              >
                {(Object.keys(CATEGORY_LABELS) as FollowupCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
                6. Follow-up Type *
              </label>
              <select
                value={followupType}
                onChange={(e) => setFollowupType(e.target.value as FollowupType)}
                className={inputCls}
              >
                {(Object.keys(FOLLOWUP_TYPE_LABELS) as FollowupType[]).map((ft) => (
                  <option key={ft} value={ft}>
                    {FOLLOWUP_TYPE_LABELS[ft]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] opacity-65 -mt-1">{guidance.hint}</p>

          {/* 3 & 4. Related Record Type & Live Searchable Record */}
          <div
            className={`p-4 rounded-xl border space-y-3 ${
              isDark ? 'bg-[#0E0E13] border-[#27272A]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider font-bold opacity-75 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-blue-500" />
                <span>3 &amp; 4. Primary Linked Record (Required)</span>
              </span>
              {selectedRecordLabel && (
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Linked</span>
                </span>
              )}
            </div>

            {isRecordLocked ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] font-mono opacity-60 block mb-0.5">Record Type</span>
                  <div className="font-semibold">{RECORD_TYPE_LABELS[recordType]}</div>
                </div>
                <div>
                  <span className="text-[10px] font-mono opacity-60 block mb-0.5">Linked Record</span>
                  <div className="font-semibold truncate">{selectedRecordLabel}</div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">
                      Related Record Type *
                    </label>
                    <select
                      value={recordType}
                      onChange={(e) => {
                        setRecordType(e.target.value as PrimaryRecordType);
                        setRecordId('');
                        setSelectedRecordLabel('');
                        setRecordSearch('');
                      }}
                      className={inputCls}
                    >
                      {(Object.keys(RECORD_TYPE_LABELS) as PrimaryRecordType[]).map((rt) => (
                        <option key={rt} value={rt}>
                          {RECORD_TYPE_LABELS[rt]}
                          {guidance.recommendedTypes.includes(rt) ? ' (Recommended)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">
                      Search {RECORD_TYPE_LABELS[recordType]}s
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                      <input
                        type="text"
                        value={recordSearch}
                        onChange={(e) => setRecordSearch(e.target.value)}
                        placeholder={`Filter ${RECORD_TYPE_LABELS[recordType].toLowerCase()}...`}
                        className={`${inputCls} pl-8`}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase opacity-60 mb-1">
                    Select Related Record *
                  </label>
                  {recordsLoading ? (
                    <div className="flex items-center gap-2 py-2 opacity-60 text-[11px]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Searching live records...</span>
                    </div>
                  ) : (
                    <select
                      required
                      value={recordId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRecordId(val);
                        const match = recordOptions.find((o) => o.id === val);
                        setSelectedRecordLabel(match ? match.label : '');
                      }}
                      className={inputCls}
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
                    </select>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 7. Due Date, 8. Due Time, 9. Priority, 10. Assigned Admin */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
                7. Due Date (SAST) *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
                8. Due Time (SAST) *
              </label>
              <input
                type="time"
                required
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
                9. Priority *
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as FollowupPriority)}
                className={inputCls}
              >
                {(Object.keys(PRIORITY_LABELS) as FollowupPriority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
                10. Assigned Admin
              </label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                disabled={adminsLoading}
                className={inputCls}
              >
                <option value="">{adminsLoading ? 'Loading...' : 'Auto / Current Admin'}</option>
                {admins.map((adm) => (
                  <option key={adm.id} value={adm.id}>
                    {adm.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 5. Description / Notes */}
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider opacity-70 mb-1">
              5. Description / Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Context, agenda, SLA commitments, or talking points..."
              className={inputCls}
            />
          </div>

          <div className="pt-3 border-t border-inherit flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-inherit text-xs font-semibold opacity-80 hover:opacity-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !recordId}
              className="px-5 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === 'create' ? 'Schedule Follow-up' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
