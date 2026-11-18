import React, { useState } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { ClientRecord } from '../../portal/types';
import { CheckCircle2 } from 'lucide-react';
import {
  Modal,
  Button,
  Field,
  Input,
  Select,
  Textarea,
  ErrorBanner,
} from '../../components/portal-ui';

interface ClientFormModalProps {
  initialClient?: ClientRecord | null;
  onClose: () => void;
  onSuccess: (client: ClientRecord) => void;
}

export function ClientFormModal({ initialClient, onClose, onSuccess }: ClientFormModalProps) {
  const { token } = usePortalAuth();

  const isEditing = Boolean(initialClient);

  const [businessName, setBusinessName] = useState(initialClient?.businessName || '');
  const [contactName, setContactName] = useState(initialClient?.contactName || '');
  const [email, setEmail] = useState(initialClient?.email || '');
  const [billingEmail, setBillingEmail] = useState(initialClient?.billingEmail || '');
  const [phone, setPhone] = useState(initialClient?.phone || '');
  const [address, setAddress] = useState(initialClient?.address || '');
  const [vatNumber, setVatNumber] = useState(initialClient?.vatNumber || '');
  const [status, setStatus] = useState<ClientRecord['status']>(initialClient?.status || 'Active');
  const [internalNotes, setInternalNotes] = useState(initialClient?.internalNotes || '');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!businessName.trim() || !contactName.trim() || !email.trim()) {
      setError('Business name, contact person, and email address are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      const url = isEditing
        ? `/api/portal/admin/clients/${initialClient!.id}`
        : '/api/portal/admin/clients';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          businessName: businessName.trim(),
          contactName: contactName.trim(),
          email: email.trim(),
          billingEmail: billingEmail.trim() || email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          vatNumber: vatNumber.trim(),
          status,
          internalNotes: internalNotes.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save client record');
      }

      onSuccess(json.client);
    } catch (err: any) {
      setError(err.message || 'Error processing client');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      preventClose={isSubmitting}
      size="md"
      title={isEditing ? 'Edit Client Record' : 'Create New Client Profile'}
      description={
        isEditing
          ? `Update account information for ${initialClient?.businessName}`
          : 'Register a business profile in the AVIO CLOUD client directory'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="client-form-modal-form"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting}
            leftIcon={!isSubmitting ? <CheckCircle2 className="w-3.5 h-3.5" /> : undefined}
          >
            {isSubmitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Client'}
          </Button>
        </>
      }
    >
      <form id="client-form-modal-form" onSubmit={handleSubmit} className="flex flex-col gap-4 text-xs">
        {error && <ErrorBanner message={error} />}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Business / Entity Name" htmlFor="client-business-name" required>
            <Input
              id="client-business-name"
              type="text"
              placeholder="e.g. Apex Law & Advisory"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
            />
          </Field>

          <Field label="Primary Contact Person" htmlFor="client-contact-name" required>
            <Input
              id="client-contact-name"
              type="text"
              placeholder="e.g. Michael Vance"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              required
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Primary Email" htmlFor="client-email" required>
            <Input
              id="client-email"
              type="email"
              placeholder="client@apexlaw.co.za"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="font-mono"
            />
          </Field>

          <Field label="Billing / Invoicing Email" htmlFor="client-billing-email">
            <Input
              id="client-billing-email"
              type="email"
              placeholder="accounts@apexlaw.co.za (optional)"
              value={billingEmail}
              onChange={(e) => setBillingEmail(e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Contact Phone / WhatsApp" htmlFor="client-phone">
            <Input
              id="client-phone"
              type="tel"
              placeholder="+27 82 000 0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="font-mono"
            />
          </Field>

          <Field label="Account Status" htmlFor="client-status">
            <Select
              id="client-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
            >
              <option value="Active">Active Client</option>
              <option value="Lead">Lead / Prospect</option>
              <option value="Suspended">Suspended</option>
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Physical / Corporate Address" htmlFor="client-address">
            <Input
              id="client-address"
              type="text"
              placeholder="Street address, Suburb, City, Postal Code"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </Field>

          <Field label="Tax / VAT Registration Number" htmlFor="client-vat-number">
            <Input
              id="client-vat-number"
              type="text"
              placeholder="e.g. ZA4920192841"
              value={vatNumber}
              onChange={(e) => setVatNumber(e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>

        <Field label="Staff Internal Notes (Confidential)" htmlFor="client-internal-notes">
          <Textarea
            id="client-internal-notes"
            rows={2}
            placeholder="e.g. Key client preferences, preferred payment terms, SLA requirements."
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
