import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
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
import {
  Modal,
  Button,
  Field,
  Input,
  Select,
  Textarea,
  ErrorBanner,
  Card,
} from '../../components/portal-ui';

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

  const serviceOptions: string[] = [...STANDARD_SERVICE_OPTIONS];
  if (serviceInterested && !serviceOptions.includes(serviceInterested)) {
    serviceOptions.unshift(serviceInterested);
  }

  return (
    <Modal
      open={true}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      preventClose={isSubmitting}
      size="lg"
      title={
        mode === 'create'
          ? 'Add Pipeline Lead'
          : `Update ${initialLead?.businessName || initialLead?.fullName || 'Lead'}`
      }
      description={mode === 'create' ? 'New commercial opportunity' : 'Edit opportunity details'}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="lead-form-modal-form"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting}
          >
            {mode === 'create' ? 'Create Lead' : 'Save Changes'}
          </Button>
        </>
      }
    >
      <form id="lead-form-modal-form" onSubmit={handleSubmit} className="space-y-5 text-xs">
        {error && <ErrorBanner message={error} />}

        {/* Business & Contact Details */}
        <Card padding="sm" surface="subtle" className="space-y-3">
          <h4 className="text-xs font-semibold tracking-tight text-[var(--portal-text)]">
            Business & Contact Details
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Contact Name" htmlFor="lead-contact-name" required>
              <Input
                id="lead-contact-name"
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="e.g. Thabo Mokoena"
              />
            </Field>

            <Field label="Business / Company Name" htmlFor="lead-business-name">
              <Input
                id="lead-business-name"
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Apex Logistics (Pty) Ltd"
              />
            </Field>

            <Field label="Email Address" htmlFor="lead-email" required>
              <Input
                id="lead-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="thabo@apexlogistics.co.za"
              />
            </Field>

            <Field label="Phone / WhatsApp" htmlFor="lead-phone">
              <Input
                id="lead-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+27 82 555 0192"
              />
            </Field>

            <Field label="Website / Target Domain" htmlFor="lead-website">
              <Input
                id="lead-website"
                type="text"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.co.za"
              />
            </Field>

            <Field label="Preferred Contact Method" htmlFor="lead-preferred-contact">
              <Select
                id="lead-preferred-contact"
                value={preferredContactMethod}
                onChange={(e) => setPreferredContactMethod(e.target.value)}
              >
                <option value="Email">Email</option>
                <option value="Phone">Phone</option>
                <option value="WhatsApp">WhatsApp</option>
              </Select>
            </Field>
          </div>
        </Card>

        {/* Opportunity & Commercial Sizing */}
        <Card padding="sm" surface="subtle" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold tracking-tight text-[var(--portal-text)]">
              Opportunity & Pipeline
            </h4>
            <span className="text-[11px] font-mono tabular-nums text-[var(--portal-text-secondary)]">
              Weighted Value:{' '}
              <strong className="text-[var(--portal-text)]">
                {formatZarFromCents(previewWeightedCents)}
              </strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Field label="Requested Service" htmlFor="lead-service" required>
              <Select
                id="lead-service"
                value={serviceInterested}
                onChange={(e) => setServiceInterested(e.target.value)}
              >
                {serviceOptions.map((svc) => (
                  <option key={svc} value={svc}>
                    {svc}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Lead Source" htmlFor="lead-source">
              <Select
                id="lead-source"
                value={leadSource}
                onChange={(e) => setLeadSource(e.target.value)}
              >
                {STANDARD_LEAD_SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Budget Range" htmlFor="lead-budget">
              <Input
                id="lead-budget"
                type="text"
                value={budgetRange}
                onChange={(e) => setBudgetRange(e.target.value)}
                placeholder="e.g. R 10k - R 25k / mo"
              />
            </Field>

            <Field label="Pipeline Stage" htmlFor="lead-stage" required>
              <Select
                id="lead-stage"
                value={pipelineStage}
                onChange={(e) => handleStageSelect(e.target.value as CanonicalPipelineStage)}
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
              </Select>
            </Field>

            <Field label="Deal Value (ZAR)" htmlFor="lead-deal-value">
              <Input
                id="lead-deal-value"
                type="number"
                min="0"
                step="0.01"
                value={dealValueRandsInput}
                onChange={(e) => setDealValueRandsInput(e.target.value)}
                placeholder="0.00"
                leftIcon={<span className="font-mono text-[11px]">R</span>}
                className="font-mono tabular-nums"
              />
            </Field>

            <Field label="Win Probability (%)" htmlFor="lead-probability">
              <Input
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
                className="font-mono tabular-nums"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <Field label="Assigned Administrator" htmlFor="lead-assigned-admin">
              <Select
                id="lead-assigned-admin"
                value={assignedAdminId}
                onChange={(e) => setAssignedAdminId(e.target.value)}
                disabled={adminsLoading}
              >
                <option value="">
                  {adminsLoading ? 'Loading administrators...' : 'Unassigned'}
                </option>
                {admins.map((adm) => (
                  <option key={adm.id} value={adm.id}>
                    {adm.fullName} ({adm.role})
                  </option>
                ))}
              </Select>
            </Field>

            {pipelineStage === 'lost' && (
              <Field label="Lost Reason" htmlFor="lead-lost-reason" required={mode === 'edit'}>
                <Input
                  id="lead-lost-reason"
                  type="text"
                  required={mode === 'edit' && pipelineStage === 'lost'}
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder="Reason opportunity did not proceed"
                />
              </Field>
            )}
          </div>
        </Card>

        {/* Requirements & Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Client Requirements / Scope" htmlFor="lead-requirements">
            <Textarea
              id="lead-requirements"
              rows={3}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="Infrastructure needs, deliverables, timeline..."
            />
          </Field>

          <Field label="Internal Notes (Admin Only)" htmlFor="lead-notes">
            <Textarea
              id="lead-notes"
              rows={3}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Internal context, pricing notes, next steps..."
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
