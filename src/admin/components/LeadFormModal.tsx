import React, { useState, useEffect } from 'react';
import { X, Loader2, AlertCircle, DollarSign } from 'lucide-react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import type { AssignableAdminOption, ManagementLead } from '../../portal/types';
import {
  CANONICAL_PIPELINE_STAGES,
  CanonicalPipelineStage,
  STANDARD_LEAD_SOURCE_OPTIONS,
  STANDARD_SERVICE_OPTIONS,
  calculateWeightedDealCents,
  formatZarFromCents,
  getStageMeta,
  parseRandsToCents,
  resolveLeadDealValueCents,
  resolveLeadProbabilityPercent,
  resolveLeadStage,
} from '../../portal/crmPipeline';

interface LeadFormModalProps {
  mode: 'create' | 'edit';
  initialLead?: ManagementLead | null;
  admins?: AssignableAdminOption[];
  onClose: () => void;
  onSuccess: (lead: ManagementLead) => void;
}

export function LeadFormModal({
  mode,
  initialLead,
  admins: providedAdmins,
  onClose,
  onSuccess,
}: LeadFormModalProps) {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const initialStage: CanonicalPipelineStage =
    mode === 'edit' && initialLead ? resolveLeadStage(initialLead) : 'new';
  const initialDealCents =
    mode === 'edit' && initialLead ? resolveLeadDealValueCents(initialLead) : 0;
  const initialProb =
    mode === 'edit' && initialLead
      ? resolveLeadProbabilityPercent(initialLead)
      : getStageMeta('new').defaultProbability;

  const [contactName, setContactName] = useState(
    mode === 'edit' && initialLead ? initialLead.contactName || initialLead.fullName || '' : ''
  );
  const [businessName, setBusinessName] = useState(
    mode === 'edit' && initialLead ? initialLead.businessName || '' : ''
  );
  const [email, setEmail] = useState(
    mode === 'edit' && initialLead ? initialLead.email || '' : ''
  );
  const [phone, setPhone] = useState(
    mode === 'edit' && initialLead ? initialLead.phone || '' : ''
  );
  const [serviceInterested, setServiceInterested] = useState(
    mode === 'edit' && initialLead
      ? initialLead.serviceInterested || initialLead.requestedService || 'Managed Hosting'
      : 'Managed Hosting'
  );
  const [leadSource, setLeadSource] = useState(
    mode === 'edit' && initialLead
      ? (initialLead.leadSource || initialLead.source || 'website').toLowerCase()
      : 'website'
  );
  const [budgetRange, setBudgetRange] = useState(
    mode === 'edit' && initialLead ? initialLead.budgetRange || '' : ''
  );
  const [websiteUrl, setWebsiteUrl] = useState(
    mode === 'edit' && initialLead ? initialLead.websiteUrl || '' : ''
  );
  const [preferredContactMethod, setPreferredContactMethod] = useState(
    mode === 'edit' && initialLead ? initialLead.preferredContactMethod || 'Email' : 'Email'
  );
  const [pipelineStage, setPipelineStage] = useState<CanonicalPipelineStage>(initialStage);
  const [dealValueRandsInput, setDealValueRandsInput] = useState<string>(
    initialDealCents > 0 ? String(initialDealCents / 100) : ''
  );
  const [probabilityInput, setProbabilityInput] = useState<string>(String(initialProb));
  const [probabilityTouched, setProbabilityTouched] = useState(mode === 'edit');
  const [assignedAdminId, setAssignedAdminId] = useState<string>(
    mode === 'edit' && initialLead ? initialLead.assignedAdminId || initialLead.assignedTo || '' : ''
  );
  const [lostReason, setLostReason] = useState<string>(
    mode === 'edit' && initialLead ? initialLead.lostReason || '' : ''
  );
  const [requirements, setRequirements] = useState(
    mode === 'edit' && initialLead ? initialLead.requirements || '' : ''
  );
  const [internalNotes, setInternalNotes] = useState(
    mode === 'edit' && initialLead ? initialLead.internalNotes || initialLead.notes || '' : ''
  );

  const [admins, setAdmins] = useState<AssignableAdminOption[]>(providedAdmins || []);
  const [adminsLoading, setAdminsLoading] = useState(!providedAdmins);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (providedAdmins) {
      setAdmins(providedAdmins);
      setAdminsLoading(false);
      return;
    }
    if (!token) return;
    let active = true;
    setAdminsLoading(true);
    fetch('/api/portal/admin/assignable-admins', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((json) => {
        if (active && json.success && Array.isArray(json.admins)) {
          setAdmins(json.admins);
        }
      })
      .catch((err) => console.warn('Notice loading assignable admins:', err))
      .finally(() => {
        if (active) setAdminsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, providedAdmins]);

  const handleStageSelect = (nextStage: CanonicalPipelineStage) => {
    setPipelineStage(nextStage);
    if (!probabilityTouched || nextStage === 'won' || nextStage === 'lost') {
      setProbabilityInput(String(getStageMeta(nextStage).defaultProbability));
    }
  };

  const parsedDeal = parseRandsToCents(dealValueRandsInput);
  const parsedProbNum = probabilityInput.trim() === '' ? 0 : Number(probabilityInput);
  const previewWeightedCents =
    parsedDeal.valid && Number.isFinite(parsedProbNum) && parsedProbNum >= 0 && parsedProbNum <= 100
      ? calculateWeightedDealCents(parsedDeal.cents, parsedProbNum)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || isSubmitting) return;

    const cleanContact = contactName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanService = serviceInterested.trim();

    if (!cleanContact) {
      setError('Contact name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!cleanService) {
      setError('Service interested is required.');
      return;
    }

    const dealCheck = parseRandsToCents(dealValueRandsInput);
    if (!dealCheck.valid) {
      setError(dealCheck.error);
      return;
    }

    const rawProb = probabilityInput.trim() === '' ? 0 : Number(probabilityInput);
    if (!Number.isFinite(rawProb) || rawProb < 0 || rawProb > 100) {
      setError('Probability percentage must be between 0 and 100.');
      return;
    }
    const probabilityPercent = Math.round(rawProb);

    if (pipelineStage === 'won' && (mode === 'create' || initialStage !== 'won')) {
      setError('Use the Convert Lead confirmation workflow to transition a lead to Won.');
      return;
    }

    if (pipelineStage === 'lost' && mode === 'edit' && !lostReason.trim()) {
      setError('Please provide a reason when moving a lead to Lost.');
      return;
    }

    const payload: Record<string, any> = {
      contactName: cleanContact,
      fullName: cleanContact,
      businessName: businessName.trim() || cleanContact,
      email: cleanEmail,
      phone: phone.trim(),
      serviceInterested: cleanService,
      requestedService: cleanService,
      leadSource: leadSource.trim() || 'website',
      source: leadSource.trim() || 'website',
      budgetRange: budgetRange.trim() || null,
      websiteUrl: websiteUrl.trim() || '',
      preferredContactMethod,
      status: pipelineStage,
      pipelineStage,
      dealValueCents: dealCheck.cents,
      probabilityPercent,
      assignedAdminId: assignedAdminId || null,
      assignedTo: assignedAdminId || null,
      requirements: requirements.trim(),
      internalNotes: internalNotes.trim(),
      notes: internalNotes.trim(),
    };

    if (pipelineStage === 'lost' && lostReason.trim()) {
      payload.lostReason = lostReason.trim();
      payload.reason = lostReason.trim();
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const url =
        mode === 'create'
          ? '/api/portal/admin/management-leads'
          : `/api/portal/admin/management-leads/${initialLead!.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success || !json.lead) {
        throw new Error(json.error || `Failed to ${mode === 'create' ? 'create' : 'update'} lead.`);
      }

      onSuccess(json.lead);
    } catch (err: any) {
      setError(err.message || 'Unable to save lead details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const surfaceCls = isDark
    ? 'bg-[#172438] border-[#526984]/50 text-[#F1F4F8]'
    : 'bg-white border-[#DCE3EB] text-[#172438]';
  const sectionBg = isDark
    ? 'bg-[#101827]/70 border-[#526984]/35'
    : 'bg-[#F9FAFC] border-[#DCE3EB]';
  const inputCls = `w-full px-3 py-2 rounded-lg border text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-[#FF5A1F]/40 focus:border-[#FF5A1F] ${
    isDark
      ? 'bg-[#101827] border-[#526984]/50 text-[#F1F4F8] placeholder:text-[#7F91A8]'
      : 'bg-white border-[#DCE3EB] text-[#172438] placeholder:text-[#7F8DA0]'
  }`;
  const labelCls = `block text-[11px] font-semibold mb-1 ${
    isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'
  }`;

  const serviceOptions: string[] = [...STANDARD_SERVICE_OPTIONS];
  if (serviceInterested && !serviceOptions.includes(serviceInterested)) {
    serviceOptions.unshift(serviceInterested);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0C1421]/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-form-modal-title"
    >
      <div className={`w-full max-w-2xl max-h-[92vh] rounded-xl border shadow-2xl flex flex-col overflow-hidden ${surfaceCls}`}>
        <div className="px-6 py-4 border-b border-inherit flex items-center justify-between">
          <div>
            <p className={`text-[11px] font-medium uppercase tracking-wider ${isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'}`}>
              {mode === 'create' ? 'New Opportunity' : 'Edit Opportunity'}
            </p>
            <h3 id="lead-form-modal-title" className="text-base font-bold mt-0.5">
              {mode === 'create'
                ? 'Add Pipeline Lead'
                : `Update ${initialLead?.businessName || initialLead?.fullName || 'Lead'}`}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
            className="p-2 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 text-xs">
          {error && (
            <div
              className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 flex items-center gap-2"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Business & Contact Details */}
          <div className={`p-4 rounded-xl border space-y-3 ${sectionBg}`}>
            <h4 className="text-xs font-bold tracking-tight">Business & Contact Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="lead-contact-name" className={labelCls}>
                  Contact Name *
                </label>
                <input
                  id="lead-contact-name"
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="e.g. Thabo Mokoena"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="lead-business-name" className={labelCls}>
                  Business / Company Name
                </label>
                <input
                  id="lead-business-name"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Apex Logistics (Pty) Ltd"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="lead-email" className={labelCls}>
                  Email Address *
                </label>
                <input
                  id="lead-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="thabo@apexlogistics.co.za"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="lead-phone" className={labelCls}>
                  Phone / WhatsApp
                </label>
                <input
                  id="lead-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+27 82 555 0192"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="lead-website" className={labelCls}>
                  Website / Target Domain
                </label>
                <input
                  id="lead-website"
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://example.co.za"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="lead-preferred-contact" className={labelCls}>
                  Preferred Contact Method
                </label>
                <select
                  id="lead-preferred-contact"
                  value={preferredContactMethod}
                  onChange={(e) => setPreferredContactMethod(e.target.value)}
                  className={inputCls}
                >
                  <option value="Email">Email</option>
                  <option value="Phone">Phone</option>
                  <option value="WhatsApp">WhatsApp</option>
                </select>
              </div>
            </div>
          </div>

          {/* Opportunity & Commercial Sizing */}
          <div className={`p-4 rounded-xl border space-y-3 ${sectionBg}`}>
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold tracking-tight">Opportunity & Pipeline</h4>
              <span className={`text-[11px] font-mono tabular-nums ${isDark ? 'text-[#AAB7C7]' : 'text-[#526984]'}`}>
                Weighted Value: <strong className={isDark ? 'text-[#F1F4F8]' : 'text-[#172438]'}>{formatZarFromCents(previewWeightedCents)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label htmlFor="lead-service" className={labelCls}>
                  Requested Service *
                </label>
                <select
                  id="lead-service"
                  value={serviceInterested}
                  onChange={(e) => setServiceInterested(e.target.value)}
                  className={inputCls}
                >
                  {serviceOptions.map((svc) => (
                    <option key={svc} value={svc}>
                      {svc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lead-source" className={labelCls}>
                  Lead Source
                </label>
                <select
                  id="lead-source"
                  value={leadSource}
                  onChange={(e) => setLeadSource(e.target.value)}
                  className={inputCls}
                >
                  {STANDARD_LEAD_SOURCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lead-budget" className={labelCls}>
                  Budget Range
                </label>
                <input
                  id="lead-budget"
                  type="text"
                  value={budgetRange}
                  onChange={(e) => setBudgetRange(e.target.value)}
                  placeholder="e.g. R 10k - R 25k / mo"
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="lead-stage" className={labelCls}>
                  Pipeline Stage *
                </label>
                <select
                  id="lead-stage"
                  value={pipelineStage}
                  onChange={(e) => handleStageSelect(e.target.value as CanonicalPipelineStage)}
                  className={inputCls}
                >
                  {CANONICAL_PIPELINE_STAGES.map((st) => {
                    const isWonDisabled =
                      st.value === 'won' && (mode === 'create' || initialStage !== 'won');
                    return (
                      <option key={st.value} value={st.value} disabled={isWonDisabled}>
                        {st.label} {isWonDisabled ? '(Use Convert to Client)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label htmlFor="lead-deal-value" className={labelCls}>
                  Deal Value (ZAR)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[11px] opacity-60">
                    R
                  </span>
                  <input
                    id="lead-deal-value"
                    type="number"
                    min="0"
                    step="0.01"
                    value={dealValueRandsInput}
                    onChange={(e) => setDealValueRandsInput(e.target.value)}
                    placeholder="0.00"
                    className={`${inputCls} pl-7 font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lead-probability" className={labelCls}>
                  Win Probability (%)
                </label>
                <input
                  id="lead-probability"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={probabilityInput}
                  onChange={(e) => {
                    setProbabilityTouched(true);
                    setProbabilityInput(e.target.value);
                  }}
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="lead-assigned-admin" className={labelCls}>
                  Assigned Administrator
                </label>
                <select
                  id="lead-assigned-admin"
                  value={assignedAdminId}
                  onChange={(e) => setAssignedAdminId(e.target.value)}
                  disabled={adminsLoading}
                  className={inputCls}
                >
                  <option value="">
                    {adminsLoading ? 'Loading administrators...' : 'Unassigned'}
                  </option>
                  {admins.map((adm) => (
                    <option key={adm.id} value={adm.id}>
                      {adm.fullName} ({adm.role})
                    </option>
                  ))}
                </select>
              </div>

              {pipelineStage === 'lost' && (
                <div>
                  <label htmlFor="lead-lost-reason" className={labelCls}>
                    Lost Reason {mode === 'edit' ? '*' : ''}
                  </label>
                  <input
                    id="lead-lost-reason"
                    type="text"
                    required={mode === 'edit' && pipelineStage === 'lost'}
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    placeholder="Reason opportunity did not proceed"
                    className={inputCls}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Requirements & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="lead-requirements" className={labelCls}>
                Client Requirements / Scope
              </label>
              <textarea
                id="lead-requirements"
                rows={3}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="Infrastructure needs, deliverables, timeline..."
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="lead-notes" className={labelCls}>
                Internal Notes (Admin Only)
              </label>
              <textarea
                id="lead-notes"
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Internal context, pricing notes, next steps..."
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-inherit flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                if (!isSubmitting) onClose();
              }}
              className={`px-4 py-2 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                isDark
                  ? 'border-[#526984]/50 text-[#AAB7C7] hover:bg-white/5'
                  : 'border-[#DCE3EB] text-[#526984] hover:bg-[#F4F6F9]'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === 'create' ? 'Create Lead' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
