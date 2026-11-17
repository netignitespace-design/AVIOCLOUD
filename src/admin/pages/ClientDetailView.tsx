import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from '../../router/RouterContext';
import {
  ClientRecord,
  ClientProject,
  ClientWebsite,
  ClientInvoice,
  PaymentRecord,
  SupportTicket,
  ClientDocument,
  ClientActivity,
} from '../../portal/types';
import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  MapPin,
  Hash,
  Send,
  Plus,
  Receipt,
  Globe,
  LifeBuoy,
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Edit,
  ExternalLink,
  Printer,
  Copy,
  Share2,
  CalendarClock,
} from 'lucide-react';
import { PrintableInvoiceModal } from '../components/PrintableInvoiceModal';
import { PrintableReceiptModal } from '../components/PrintableReceiptModal';
import { RecordEftModal } from '../components/RecordEftModal';
import { InvoiceBuilderModal } from '../components/InvoiceBuilderModal';
import { ClientFormModal } from '../components/ClientFormModal';
import { RecordFollowupsPanel } from '../components/RecordFollowupsPanel';

interface ClientDetailViewProps {
  clientId: string;
  onBack: () => void;
}

export function ClientDetailView({ clientId, onBack }: ClientDetailViewProps) {
  const { token, user } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'activity' | 'services' | 'finance' | 'projects' | 'support' | 'affiliate' | 'followups' | 'billing' | 'websites' | 'documents'
  >('overview');

  const [data, setData] = useState<{
    client: ClientRecord;
    projects: ClientProject[];
    websites: ClientWebsite[];
    invoices: ClientInvoice[];
    payments: PaymentRecord[];
    tickets: SupportTicket[];
    documents: ClientDocument[];
    activities: ClientActivity[];
    metrics: {
      totalInvoicedCents: number;
      totalPaidCents: number;
      outstandingBalanceCents: number;
      activeProjectsCount: number;
      managedWebsitesCount: number;
      openTicketsCount: number;
    };
    affiliate?: any;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [showEditClient, setShowEditClient] = useState(false);
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [reconcilingInvoice, setReconcilingInvoice] = useState<ClientInvoice | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<ClientInvoice | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<PaymentRecord | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [documentType, setDocumentType] = useState<ClientDocument['type']>('Agreement');
  const [isUploadingDocument, setIsUploadingDocument] = useState(false);
  const [documentUploadError, setDocumentUploadError] = useState<string | null>(null);
  const [documentUploadSuccess, setDocumentUploadSuccess] = useState<string | null>(null);

  // Staff internal notes
  const [internalNotes, setInternalNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [notesSavedAlert, setNotesSavedAlert] = useState(false);

  const loadClientDetail = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const res = await fetch(`/api/portal/admin/clients/${clientId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load client profile');
      const json = await res.json();
      if (json.success && json.data) {
        setData(json.data);
        setInternalNotes(json.data.client.internalNotes || '');
      }
    } catch (err: any) {
      setError(err.message || 'Error loading client');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadClientDetail();
  }, [clientId, token]);

  const handleSaveNotes = async () => {
    if (!token || !data) return;
    try {
      setIsSavingNotes(true);
      const res = await fetch(`/api/portal/admin/clients/${data.client.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ internalNotes }),
      });
      if (res.ok) {
        setNotesSavedAlert(true);
        setTimeout(() => setNotesSavedAlert(false), 2500);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleDocumentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !token || !data) return;
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      setDocumentUploadError('Choose a file smaller than 10 MB.');
      event.target.value = '';
      return;
    }

    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    const mimeByExtension: Record<string, string> = {
      pdf: 'application/pdf',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      csv: 'text/csv',
      txt: 'text/plain',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
    };
    const mimeType = file.type && file.type !== 'application/octet-stream' ? file.type : mimeByExtension[extension];
    if (!mimeType) {
      setDocumentUploadError('This file type is not supported.');
      event.target.value = '';
      return;
    }

    try {
      setIsUploadingDocument(true);
      setDocumentUploadError(null);
      setDocumentUploadSuccess(null);
      const response = await fetch(`/api/portal/admin/clients/${clientId}/documents`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
          'X-Document-Title': encodeURIComponent(file.name),
          'X-Document-Type': documentType,
          'X-Document-Mime-Type': mimeType,
        },
        body: file,
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json.success || !json.document) {
        throw new Error(json.error || 'The document could not be uploaded.');
      }
      setData((current) => current ? { ...current, documents: [json.document, ...current.documents] } : current);
      setDocumentUploadSuccess('Document uploaded and made available to the client.');
      event.target.value = '';
    } catch (uploadError: any) {
      setDocumentUploadError(uploadError.message || 'Document upload failed.');
    } finally {
      setIsUploadingDocument(false);
    }
  };

  const handleInviteToPortal = async () => {
    if (!token || !data) return;
    try {
      setInviteFeedback('Generating secure invitation token...');
      const res = await fetch(`/api/portal/admin/clients/${data.client.id}/invite`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success) {
        setInviteFeedback(`Portal access link generated: ${json.inviteLink}`);
        loadClientDetail();
      } else {
        setInviteFeedback(json.error || 'Failed to issue invitation');
      }
    } catch (err: any) {
      setInviteFeedback('Error inviting client to portal');
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading client dossier...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 rounded-2xl border border-red-500/20 bg-red-500/5 text-center flex flex-col items-center gap-4">
        <AlertCircle className="w-8 h-8 text-red-500" />
        <p className="text-sm font-semibold text-red-500">{error || 'Client record not found'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl text-xs font-semibold border border-inherit hover:bg-neutral-500/10"
        >
          Return to Client Directory
        </button>
      </div>
    );
  }

  const { client, projects, websites, invoices, payments, tickets, documents, activities, metrics } = data;

  const outstandingRands = metrics.outstandingBalanceCents / 100;
  const invoicedRands = metrics.totalInvoicedCents / 100;
  const paidRands = metrics.totalPaidCents / 100;

  return (
    <div className="flex flex-col gap-6">
      {/* Top Header Card */}
      <div
        className={`p-6 rounded-2xl border flex flex-col gap-5 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs font-semibold opacity-70 hover:opacity-100 transition-opacity"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Client Directory</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEditClient(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-inherit hover:bg-neutral-500/10 flex items-center gap-1.5 transition-colors"
            >
              <Edit className="w-3.5 h-3.5" />
              <span>Edit Details</span>
            </button>

            {client.portalStatus !== 'Active' && (
              <button
                type="button"
                onClick={handleInviteToPortal}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-inherit hover:bg-neutral-500/10 flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Invite to Portal</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCreateInvoice(true)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Invoice</span>
            </button>
          </div>
        </div>

        {/* Client Identity & Badges */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{client.businessName}</h2>
              <span
                className={`px-2.5 py-0.5 rounded text-[11px] font-mono font-semibold uppercase ${
                  client.status === 'Active'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : client.status === 'Lead'
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                    : 'bg-red-500/15 text-red-600 dark:text-red-400'
                }`}
              >
                {client.status}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                  client.portalStatus === 'Active'
                    ? 'bg-emerald-500/10 text-emerald-500'
                    : client.portalStatus === 'Invited'
                    ? 'bg-amber-500/10 text-amber-500'
                    : 'bg-neutral-500/10 opacity-70'
                }`}
              >
                Portal: {client.portalStatus}
              </span>
            </div>

            <p className="text-xs opacity-80 mt-1 flex flex-wrap items-center gap-4">
              <span>Contact: <strong className="font-semibold">{client.contactName}</strong></span>
              <span>&bull;</span>
              <span className="font-mono">{client.email}</span>
              {client.phone && (
                <>
                  <span>&bull;</span>
                  <span className="font-mono">{client.phone}</span>
                </>
              )}
            </p>
          </div>

          {/* Quick Balance Stat in Header */}
          <div className="sm:text-right font-mono">
            <span className="text-[10px] uppercase opacity-60 block">Outstanding Balance</span>
            <span
              className={`text-xl font-bold ${
                outstandingRands > 0 ? 'text-amber-500' : 'text-emerald-500'
              }`}
            >
              R {outstandingRands.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {inviteFeedback && (
          <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{inviteFeedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setInviteFeedback(null)}
              className="text-[10px] opacity-70 hover:opacity-100 uppercase font-mono"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1.5 border-b border-inherit overflow-x-auto pb-2 scrollbar-none text-xs font-semibold">
        {[
          { key: 'overview', label: '1. Overview', icon: Building2 },
          { key: 'activity', label: '2. Activity', icon: Clock },
          { key: 'services', label: `3. Services (${websites.length})`, icon: Globe },
          { key: 'finance', label: `4. Finance (${invoices.length})`, icon: Receipt },
          { key: 'projects', label: `5. Projects (${projects.length})`, icon: FileText },
          { key: 'support', label: `6. Support (${tickets.length})`, icon: LifeBuoy },
          { key: 'affiliate', label: '7. Affiliate', icon: Share2 },
          { key: 'followups', label: '8. Follow-ups', icon: CalendarClock },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive =
            activeTab === tab.key ||
            (tab.key === 'services' && activeTab === 'websites') ||
            (tab.key === 'finance' && activeTab === 'billing');
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as any)}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? isDark
                    ? 'bg-[#27272A] text-white'
                    : 'bg-[#F4F4F5] text-neutral-900'
                  : 'opacity-70 hover:opacity-100 hover:bg-neutral-500/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================================================== */}
      {/* TAB 1: OVERVIEW */}
      {/* ==================================================== */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-6">
          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div
              className={`p-4 rounded-xl border flex flex-col gap-1 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Active Projects</span>
              <span className="text-2xl font-bold">{metrics.activeProjectsCount}</span>
            </div>
            <div
              className={`p-4 rounded-xl border flex flex-col gap-1 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Managed Websites</span>
              <span className="text-2xl font-bold">{metrics.managedWebsitesCount}</span>
            </div>
            <div
              className={`p-4 rounded-xl border flex flex-col gap-1 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Total Invoiced</span>
              <span className="text-2xl font-bold font-mono">
                R {invoicedRands.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </span>
            </div>
            <div
              className={`p-4 rounded-xl border flex flex-col gap-1 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60">Total Collected</span>
              <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                R {paidRands.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </span>
            </div>
          </div>

          {/* Account Details & Internal Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Account Details */}
            <div
              className={`p-5 rounded-2xl border lg:col-span-1 flex flex-col gap-4 text-xs ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h3 className="font-bold text-sm">Account Specification</h3>
              <div className="divide-y divide-inherit">
                <div className="py-2 flex justify-between">
                  <span className="opacity-60">Primary Contact:</span>
                  <span className="font-semibold">{client.contactName}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="opacity-60">Primary Email:</span>
                  <span className="font-mono">{client.email}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="opacity-60">Billing Email:</span>
                  <span className="font-mono">{client.billingEmail || client.email}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="opacity-60">Phone:</span>
                  <span className="font-mono">{client.phone || '-'}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="opacity-60">Tax / VAT No:</span>
                  <span className="font-mono font-semibold">{client.vatNumber || '-'}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="opacity-60">Address:</span>
                  <span className="text-right max-w-[180px]">{client.address || '-'}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="opacity-60">Client Since:</span>
                  <span className="font-mono">{new Date(client.createdAt).toLocaleDateString('en-ZA')}</span>
                </div>
              </div>
            </div>

            {/* Staff Internal Notes (Confidential) */}
            <div
              className={`p-5 rounded-2xl border lg:col-span-2 flex flex-col gap-3 text-xs ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    <span>Staff Internal Notes</span>
                  </h3>
                  <p className="text-[11px] opacity-60">
                    Restricted internal dossier. Never exposed or visible to client in their portal.
                  </p>
                </div>
                {notesSavedAlert && (
                  <span className="text-[10px] font-mono text-emerald-500 flex items-center gap-1 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Saved to Ledger</span>
                  </span>
                )}
              </div>

              <textarea
                rows={5}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Record client communication preferences, SLA provisions, payment terms, or project context..."
                className={`w-full p-3 rounded-xl border text-xs focus:outline-hidden transition-colors ${
                  isDark ? 'bg-[#141416] border-[#27272A]' : 'bg-[#F8F9FA] border-[#E4E4E7]'
                }`}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  disabled={isSavingNotes}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-neutral-800 hover:bg-neutral-700 dark:bg-neutral-200 dark:hover:bg-white dark:text-neutral-900 text-white transition-colors disabled:opacity-50"
                >
                  {isSavingNotes ? 'Saving...' : 'Update Internal Notes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 2: PROJECTS */}
      {/* ==================================================== */}
      {activeTab === 'projects' && (
        <div className="flex flex-col gap-4">
          {projects.length === 0 ? (
            <div
              className={`p-8 rounded-2xl border text-center opacity-70 text-xs ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              No active projects associated with this client.
            </div>
          ) : (
            projects.map((proj) => (
              <div
                key={proj.id}
                className={`p-5 rounded-2xl border flex flex-col gap-4 ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                }`}
              >
                <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                  <div>
                    <span className="text-xs font-mono uppercase tracking-wider opacity-60">{proj.category}</span>
                    <h3 className="text-base font-bold mt-0.5">{proj.title}</h3>
                    <p className="text-xs opacity-70 mt-1 max-w-xl">{proj.description}</p>
                  </div>
                  <div className="sm:text-right">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                        proj.stage === 'Completed'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {proj.stage}
                    </span>
                    <span className="text-xs font-mono opacity-60 block mt-1">
                      Est. Completion: {proj.estimatedCompletion}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex justify-between text-[11px] font-mono opacity-80 mb-1">
                    <span>Engineering Progress</span>
                    <span>{proj.progressPercent}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-neutral-500/10 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${proj.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Milestones count */}
                <div className="text-xs opacity-70 border-t border-inherit pt-3 flex items-center justify-between">
                  <span>
                    {proj.milestones.length} Milestones &bull;{' '}
                    {proj.milestones.filter((m) => m.status === 'completed').length} completed
                  </span>
                  <span>{proj.deliverables.length} Deliverables linked</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 4: FINANCE / INVOICES & PAYMENTS */}
      {/* ==================================================== */}
      {(activeTab === 'finance' || activeTab === 'billing') && (
        <div className="flex flex-col gap-6">
          {/* Action Row */}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Issued Tax Invoices ({invoices.length})</h3>
            <button
              type="button"
              onClick={() => setShowCreateInvoice(true)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Invoice</span>
            </button>
          </div>

          {/* Invoices Table */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-inherit bg-neutral-500/5 font-mono text-[10px] uppercase opacity-70">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Issued</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-right">Total Amount</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Remaining</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-inherit">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center opacity-60">
                        No invoices generated for this client yet.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => {
                      const totalR = (inv.totalAmountCents ?? Math.round(inv.totalAmount * 100)) / 100;
                      const paidR = (inv.amountPaidCents ?? (inv.status === 'Paid' ? Math.round(inv.totalAmount * 100) : 0)) / 100;
                      const remR = (inv.remainingBalanceCents ?? (inv.status === 'Paid' ? 0 : Math.round(inv.totalAmount * 100))) / 100;

                      return (
                        <tr
                          key={inv.id}
                          className={`transition-colors ${
                            isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                          <td className="py-3.5 px-4 font-mono opacity-80">{inv.issueDate}</td>
                          <td className="py-3.5 px-4 font-mono opacity-80">{inv.dueDate}</td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold">
                            R {totalR.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400">
                            R {paidR.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold">
                            R {remR.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono ${
                                inv.status === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : inv.status === 'Partially Paid'
                                  ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {remR > 0 && inv.status !== 'Void' && (
                                <button
                                  type="button"
                                  onClick={() => setReconcilingInvoice(inv)}
                                  className="px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                                >
                                  Record EFT
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setViewingInvoice(inv)}
                                className="px-2 py-1 rounded border border-inherit hover:bg-neutral-500/10 text-[11px] font-semibold transition-colors"
                              >
                                View
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment History Table */}
          <div className="flex flex-col gap-3 mt-4">
            <h3 className="text-sm font-bold">Payment Reconciliation History ({payments.length})</h3>
            <div
              className={`rounded-2xl border overflow-hidden ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-inherit bg-neutral-500/5 font-mono text-[10px] uppercase opacity-70">
                      <th className="py-3 px-4">Receipt #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Reference / Txn</th>
                      <th className="py-3 px-4 text-right">Amount (ZAR)</th>
                      <th className="py-3 px-4 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-inherit font-mono">
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center opacity-60 font-sans">
                          No payments recorded yet for this client.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p) => (
                        <tr
                          key={p.id}
                          className={`transition-colors ${
                            isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                          }`}
                        >
                          <td className="py-3 px-4 font-bold text-emerald-600 dark:text-emerald-400">
                            {p.receiptNumber}
                          </td>
                          <td className="py-3 px-4 opacity-70">
                            {new Date(p.recordedAt).toLocaleDateString('en-ZA')}
                          </td>
                          <td className="py-3 px-4">{p.invoiceNumber}</td>
                          <td className="py-3 px-4 font-sans">{p.paymentMethod}</td>
                          <td className="py-3 px-4 opacity-80">{p.bankReference || p.gatewayTransactionId || '-'}</td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                            R {(p.amountCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setViewingReceipt(p)}
                              className="px-2 py-1 rounded border border-inherit hover:bg-neutral-500/10 text-[11px] font-sans font-semibold transition-colors"
                            >
                              Print Receipt
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 3: SERVICES & MANAGED ENVIRONMENTS */}
      {/* ==================================================== */}
      {(activeTab === 'services' || activeTab === 'websites') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {websites.length === 0 ? (
            <div
              className={`p-8 rounded-2xl border text-center opacity-70 text-xs col-span-2 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              No websites currently managed for this client.
            </div>
          ) : (
            websites.map((web) => (
              <div
                key={web.id}
                className={`p-5 rounded-2xl border flex flex-col gap-4 ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                }`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-base font-bold">{web.domain}</h3>
                    <p className="text-xs opacity-70 mt-0.5">{web.websiteName}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    {web.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs divide-y sm:divide-y-0 sm:divide-x divide-inherit">
                  <div className="flex flex-col gap-1">
                    <span className="opacity-60 text-[10px] font-mono uppercase">Hosting Plan</span>
                    <span className="font-semibold">{web.hostingPlan}</span>
                    <span className="opacity-60 text-[10px] font-mono uppercase mt-2">SSL Status</span>
                    <span className="font-semibold text-emerald-500">{web.sslStatus}</span>
                  </div>
                  <div className="flex flex-col gap-1 sm:pl-3">
                    <span className="opacity-60 text-[10px] font-mono uppercase">Backup Frequency</span>
                    <span className="font-semibold">{web.backupFrequency}</span>
                    <span className="opacity-60 text-[10px] font-mono uppercase mt-2">Next Renewal</span>
                    <span className="font-mono font-semibold">{web.nextRenewalDate}</span>
                  </div>
                </div>

                {web.maintenanceNotes && (
                  <p className="text-[11px] opacity-70 border-t border-inherit pt-3 leading-relaxed">
                    {web.maintenanceNotes}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 5: SUPPORT DESK */}
      {/* ==================================================== */}
      {activeTab === 'support' && (
        <div className="flex flex-col gap-4">
          {tickets.length === 0 ? (
            <div
              className={`p-8 rounded-2xl border text-center opacity-70 text-xs ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              No support tickets logged for this account.
            </div>
          ) : (
            tickets.map((tkt) => (
              <div
                key={tkt.id}
                className={`p-5 rounded-2xl border flex flex-col gap-3 ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                }`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] font-mono font-bold opacity-60">#{tkt.ticketNumber} &bull; {tkt.category}</span>
                    <h3 className="text-sm font-bold mt-0.5">{tkt.subject}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-500/10">
                      {tkt.priority}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-500/15 text-blue-500">
                      {tkt.status}
                    </span>
                  </div>
                </div>

                <p className="text-xs opacity-80 leading-relaxed">{tkt.description}</p>

                <div className="text-[11px] opacity-60 border-t border-inherit pt-2 flex justify-between">
                  <span>{tkt.messages.length} messages in thread</span>
                  <span>Updated {new Date(tkt.updatedAt).toLocaleDateString('en-ZA')}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 6: DOCUMENTS */}
      {/* ==================================================== */}
      {activeTab === 'documents' && (
        <div className="flex flex-col gap-4">
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <div>
              <h3 className="text-sm font-bold">Client documents</h3>
              <p className="text-[11px] opacity-65 mt-1">Upload a private document. The client can download it from their Billing area.</p>
              {documentUploadError && <p className="text-[11px] text-red-500 mt-2">{documentUploadError}</p>}
              {documentUploadSuccess && <p className="text-[11px] text-emerald-500 mt-2">{documentUploadSuccess}</p>}
            </div>
            <div className="flex items-center gap-2">
              <select value={documentType} onChange={(event) => setDocumentType(event.target.value as ClientDocument['type'])} className={`rounded-lg border px-2.5 py-2 text-xs ${isDark ? 'bg-[#111827] border-[#3F3F46]' : 'bg-white border-[#D4D4D8]'}`}>
                <option value="Agreement">Agreement</option>
                <option value="Proposal">Proposal</option>
                <option value="SLA">SLA</option>
                <option value="Specification">Specification</option>
                <option value="Asset">Asset</option>
                <option value="Receipt">Receipt</option>
              </select>
              <label className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer bg-[#35577D] text-white ${isUploadingDocument ? 'opacity-50 pointer-events-none' : ''}`}>
                {isUploadingDocument ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                {isUploadingDocument ? 'Uploading...' : 'Upload document'}
                <input type="file" className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png" disabled={isUploadingDocument} onChange={handleDocumentUpload} />
              </label>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {documents.length === 0 ? (
            <div
              className={`p-8 rounded-2xl border text-center opacity-70 text-xs col-span-2 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              No contracts or legal documents uploaded for this client.
            </div>
          ) : (
            documents.map((doc) => (
              <div
                key={doc.id}
                className={`p-4 rounded-xl border flex items-center justify-between text-xs ${
                  isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-lg bg-neutral-500/10">
                    <FileText className="w-4 h-4 opacity-70" />
                  </div>
                  <div>
                    <h4 className="font-semibold">{doc.title}</h4>
                    <p className="text-[10px] font-mono opacity-60">
                      {doc.type} &bull; {doc.fileFormat} &bull; {doc.fileSize}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[10px] opacity-60">{new Date(doc.uploadDate).toLocaleDateString('en-ZA')}</span>
                  {doc.downloadUrl ? (
                    <a href={doc.downloadUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#6FA0D8] hover:underline">Download</a>
                  ) : (
                    <span className="text-[10px] opacity-50">Unavailable</span>
                  )}
                </div>
              </div>
            ))
          )}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 7: ACTIVITY & AUDIT */}
      {/* ==================================================== */}
      {activeTab === 'activity' && (
        <div
          className={`p-5 rounded-2xl border flex flex-col gap-4 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <h3 className="text-sm font-bold">Chronological Activity Ledger</h3>
          <div className="flex flex-col gap-3 divide-y divide-inherit">
            {activities.length === 0 ? (
              <p className="py-4 text-center opacity-60 text-xs">No activity logged yet.</p>
            ) : (
              activities.map((act) => (
                <div key={act.id} className="pt-3 first:pt-0 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <span className="font-semibold">{act.action}</span>
                    <p className="opacity-70 mt-0.5">{act.description}</p>
                  </div>
                  <span className="font-mono text-[10px] opacity-50 shrink-0">
                    {new Date(act.timestamp).toLocaleString('en-ZA')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 7: AFFILIATE PARTNER ATTRIBUTION */}
      {/* ==================================================== */}
      {activeTab === 'affiliate' && (
        <div
          className={`p-6 rounded-2xl border flex flex-col gap-6 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Share2 className="w-4 h-4 text-purple-500" />
              <span>Affiliate Partner Attribution & Commissions</span>
            </h3>
            <span className="text-[10px] font-mono opacity-50">Authoritative Ledger</span>
          </div>

          {data.affiliate ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div
                className={`p-5 rounded-xl border flex flex-col gap-3 ${
                  isDark ? 'bg-[#14141A] border-white/5' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className="text-xs font-mono uppercase tracking-wider text-purple-500 font-bold">
                  Attributed Partner Profile
                </span>
                <div className="flex flex-col gap-2 text-xs">
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Partner Name</span>
                    <span className="font-bold text-sm">{data.affiliate.full_name || data.affiliate.fullName}</span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Referral Code</span>
                    <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                      {data.affiliate.referral_code || data.affiliate.referralCode || 'Partner Link'}
                    </span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Partner Email</span>
                    <span className="font-mono">{data.affiliate.email}</span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Affiliate ID</span>
                    <span className="font-mono text-[11px] opacity-70">{data.affiliate.id}</span>
                  </div>
                </div>
              </div>

              <div
                className={`p-5 rounded-xl border flex flex-col gap-3 ${
                  isDark ? 'bg-[#14141A] border-white/5' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <span className="text-xs font-mono uppercase tracking-wider text-emerald-500 font-bold">
                  Commission History & Status
                </span>
                <div className="flex flex-col gap-2 text-xs">
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Commission Rate</span>
                    <span className="font-bold">
                      {data.affiliate.commission_rate_percent || data.affiliate.commissionRatePercent || 10}% Recurring
                    </span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Settlement Status</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      Active (Accrues on verified invoice settlements)
                    </span>
                  </div>
                  <div>
                    <span className="opacity-50 block text-[10px] font-mono">Lifetime Commissionable Invoices</span>
                    <span className="font-mono">
                      {invoices.filter((i) => i.status === 'Paid').length} Paid Invoices
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-xl border border-dashed border-inherit text-center flex flex-col items-center gap-2">
              <span className="text-xs font-bold">Direct Customer — No Affiliate Referral</span>
              <p className="text-xs opacity-50 max-w-sm">
                This customer account was registered directly without an associated affiliate referral code.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 8: CLIENT FOLLOW-UPS & REMINDERS */}
      {/* ==================================================== */}
      {activeTab === 'followups' && (
        <RecordFollowupsPanel
          recordType="client"
          recordId={client.id}
          recordLabel={client.businessName || client.contactName}
          defaultCategory="client"
          title="Client Follow-ups & Account Check-ins"
          onChanged={loadClientDetail}
        />
      )}

      {/* Sub-Modals */}
      {showEditClient && (
        <ClientFormModal
          initialClient={client}
          onClose={() => setShowEditClient(false)}
          onSuccess={(updated) => {
            setShowEditClient(false);
            loadClientDetail();
          }}
        />
      )}

      {showCreateInvoice && (
        <InvoiceBuilderModal
          preselectedClientId={client.id}
          clients={[client]}
          onClose={() => setShowCreateInvoice(false)}
          onSuccess={(newInv) => {
            setShowCreateInvoice(false);
            loadClientDetail();
          }}
        />
      )}

      {reconcilingInvoice && (
        <RecordEftModal
          invoice={reconcilingInvoice}
          onClose={() => setReconcilingInvoice(null)}
          onSuccess={(payment, updatedInv) => {
            setReconcilingInvoice(null);
            setViewingReceipt(payment);
            loadClientDetail();
          }}
        />
      )}

      {viewingInvoice && (
        <PrintableInvoiceModal
          invoice={viewingInvoice}
          onClose={() => setViewingInvoice(null)}
          onRecordPayment={(inv) => setReconcilingInvoice(inv)}
        />
      )}

      {viewingReceipt && (
        <PrintableReceiptModal
          payment={viewingReceipt}
          invoice={invoices.find((i) => i.id === viewingReceipt.invoiceId)}
          client={client}
          onClose={() => setViewingReceipt(null)}
        />
      )}
    </div>
  );
}
