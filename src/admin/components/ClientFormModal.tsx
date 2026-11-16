import React, { useState } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientRecord } from '../../portal/types';
import { X, Building2, User, Mail, Phone, MapPin, Hash, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

interface ClientFormModalProps {
  initialClient?: ClientRecord | null;
  onClose: () => void;
  onSuccess: (client: ClientRecord) => void;
}

export function ClientFormModal({ initialClient, onClose, onSuccess }: ClientFormModalProps) {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden my-auto flex flex-col ${
          isDark ? 'bg-[#18181B] border-[#27272A] text-[#FAFAFA]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#18181B]'
        }`}
      >
        <div
          className={`px-6 py-4 border-b flex items-center justify-between ${
            isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
          }`}
        >
          <div>
            <h3 className="text-sm font-bold">{isEditing ? 'Edit Client Record' : 'Create New Client Profile'}</h3>
            <p className="text-[11px] opacity-70 mt-0.5">
              {isEditing
                ? `Update account information for ${initialClient?.businessName}`
                : 'Register a business profile in the AVIO CLOUD client directory'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-neutral-500/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4 text-xs overflow-y-auto max-h-[80vh]">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Business / Entity Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Apex Law & Advisory"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                required
                className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Primary Contact Person <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Michael Vance"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                required
                className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Primary Email <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                placeholder="client@apexlaw.co.za"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Billing / Invoicing Email
              </label>
              <input
                type="email"
                placeholder="accounts@apexlaw.co.za (optional)"
                value={billingEmail}
                onChange={(e) => setBillingEmail(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Contact Phone / WhatsApp
              </label>
              <input
                type="tel"
                placeholder="+27 82 000 0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Account Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              >
                <option value="Active">Active Client</option>
                <option value="Lead">Lead / Prospect</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Physical / Corporate Address
              </label>
              <input
                type="text"
                placeholder="Street address, Suburb, City, Postal Code"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl border text-xs focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono">
                Tax / VAT Registration Number
              </label>
              <input
                type="text"
                placeholder="e.g. ZA4920192841"
                value={vatNumber}
                onChange={(e) => setVatNumber(e.target.value)}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-hidden ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-semibold text-[11px] opacity-80 uppercase tracking-wider font-mono text-amber-500">
              Staff Internal Notes (Confidential)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Key client preferences, preferred payment terms, SLA requirements."
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              className={`w-full p-2.5 rounded-xl border text-xs focus:outline-hidden ${
                isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
              }`}
            />
          </div>

          <div className="pt-3 border-t border-inherit flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl border border-inherit font-semibold hover:bg-neutral-500/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isEditing ? 'Save Changes' : 'Create Client'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
