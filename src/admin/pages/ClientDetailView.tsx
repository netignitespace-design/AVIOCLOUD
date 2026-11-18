import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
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
  Send,
  Plus,
  Receipt,
  Globe,
  LifeBuoy,
  FileText,
  Clock,
  CheckCircle2,
  Edit,
  Share2,
  CalendarClock,
  Upload,
  Download,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardTitle,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  MetricCard,
  NoticeBanner,
  Select,
  SkeletonCard,
  Tabs,
  Textarea,
  cn,
} from '../../components/portal-ui';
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
  const { token } = usePortalAuth();
  const { navigate } = useRouter();

  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'activity'
    | 'services'
    | 'finance'
    | 'projects'
    | 'support'
    | 'affiliate'
    | 'followups'
    | 'billing'
    | 'websites'
    | 'documents'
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
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentType, setDocumentType] = useState('Agreement');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [isUploadingDocument, setIsUploadingDocument] = useState(false);
  const [documentFeedback, setDocumentFeedback] = useState<string | null>(null);

  // Staff internal notes
  const [internalNotes, setInternalNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [notesSavedAlert, setNotesSavedAlert] = useState(false);

  const loadClientDetail = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      setError(null);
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

  const handleUploadDocument = async () => {
    if (!token || !data || !documentFile) return;
    if (documentFile.size > 15 * 1024 * 1024) {
      setDocumentFeedback('File is larger than the 15 MB limit.');
      return;
    }
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(documentFile.type)) {
      setDocumentFeedback('Only PDF, PNG and JPG files are accepted.');
      return;
    }
    try {
      setIsUploadingDocument(true);
      setDocumentFeedback(null);
      const res = await fetch(`/api/portal/admin/clients/${data.client.id}/documents`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': documentFile.type,
          'X-Document-Title': encodeURIComponent(documentTitle.trim() || documentFile.name),
          'X-Document-Type': documentType,
          'X-Document-Filename': encodeURIComponent(documentFile.name),
        },
        body: documentFile,
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Document upload failed.');
      setDocumentTitle('');
      setDocumentFile(null);
      const input = document.getElementById('client-document-file') as HTMLInputElement | null;
      if (input) input.value = '';
      setDocumentFeedback('Document uploaded and made available in the client portal.');
      await loadClientDetail();
    } catch (err: any) {
      setDocumentFeedback(err.message || 'Unable to upload document.');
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
    } catch {
      setInviteFeedback('Error inviting client to portal');
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-5">
        <SkeletonCard rows={3} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
          <SkeletonCard rows={2} />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-xl mx-auto mt-6 space-y-3">
        <ErrorBanner
          title="Unable to load client dossier"
          message={error || 'Client record not found'}
          onRetry={loadClientDetail}
        />
        <div className="flex justify-center">
          <Button variant="secondary" size="sm" onClick={onBack}>
            Return to Client Directory
          </Button>
        </div>
      </div>
    );
  }

  const { client, projects, websites, invoices, payments, tickets, documents, activities, metrics } =
    data;

  const outstandingRands = metrics.outstandingBalanceCents / 100;
  const invoicedRands = metrics.totalInvoicedCents / 100;
  const paidRands = metrics.totalPaidCents / 100;

  const normalizedActiveTab =
    activeTab === 'websites' ? 'services' : activeTab === 'billing' ? 'finance' : activeTab;

  const statusTone =
    client.status === 'Active' ? 'success' : client.status === 'Lead' ? 'info' : 'danger';
  const portalStatusTone =
    client.portalStatus === 'Active'
      ? 'success'
      : client.portalStatus === 'Invited'
      ? 'warning'
      : 'neutral';

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* Top Header Card */}
      <Card padding="lg" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            Client Directory
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowEditClient(true)}
              leftIcon={<Edit className="w-3.5 h-3.5" />}
            >
              Edit Details
            </Button>

            {client.portalStatus !== 'Active' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleInviteToPortal}
                leftIcon={<Send className="w-3.5 h-3.5" />}
              >
                Invite to Portal
              </Button>
            )}

            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowCreateInvoice(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Create Invoice
            </Button>
          </div>
        </div>

        {/* Client Identity & Badges */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--portal-text)]">
                {client.businessName}
              </h2>
              <Badge tone={statusTone}>{client.status}</Badge>
              <Badge tone={portalStatusTone}>Portal: {client.portalStatus}</Badge>
            </div>

            <p className="text-xs text-[var(--portal-text-secondary)] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Contact: <strong className="font-semibold text-[var(--portal-text)]">{client.contactName}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{client.email}</span>
              {client.phone && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{client.phone}</span>
                </>
              )}
            </p>
          </div>

          <div className="sm:text-right font-mono">
            <span className="text-[11px] font-sans font-medium uppercase tracking-wider text-[var(--portal-text-muted)] block">
              Outstanding Balance
            </span>
            <span
              className={cn(
                'text-xl font-bold tabular-nums',
                outstandingRands > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              R{' '}
              {outstandingRands.toLocaleString('en-ZA', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
        </div>

        {inviteFeedback && (
          <NoticeBanner
            tone="info"
            message={inviteFeedback}
            onDismiss={() => setInviteFeedback(null)}
          />
        )}
      </Card>

      {/* Tabs Navigation */}
      <Tabs
        variant="underline"
        ariaLabel="Client dossier sections"
        value={normalizedActiveTab}
        onChange={(val) => setActiveTab(val)}
        items={[
          { id: 'overview', label: '1. Overview', icon: <Building2 className="w-3.5 h-3.5" /> },
          { id: 'activity', label: '2. Activity', icon: <Clock className="w-3.5 h-3.5" /> },
          {
            id: 'services',
            label: `3. Services (${websites.length})`,
            icon: <Globe className="w-3.5 h-3.5" />,
          },
          {
            id: 'finance',
            label: `4. Finance (${invoices.length})`,
            icon: <Receipt className="w-3.5 h-3.5" />,
          },
          {
            id: 'projects',
            label: `5. Projects (${projects.length})`,
            icon: <FileText className="w-3.5 h-3.5" />,
          },
          {
            id: 'support',
            label: `6. Support (${tickets.length})`,
            icon: <LifeBuoy className="w-3.5 h-3.5" />,
          },
          { id: 'affiliate', label: '7. Affiliate', icon: <Share2 className="w-3.5 h-3.5" /> },
          {
            id: 'followups',
            label: '8. Follow-ups',
            icon: <CalendarClock className="w-3.5 h-3.5" />,
          },
          {
            id: 'documents',
            label: `9. Documents (${documents.length})`,
            icon: <FileText className="w-3.5 h-3.5" />,
          },
        ]}
      />

      {/* TAB 1: OVERVIEW */}
      {normalizedActiveTab === 'overview' && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <MetricCard label="Active Projects" value={metrics.activeProjectsCount} />
            <MetricCard label="Managed Websites" value={metrics.managedWebsitesCount} />
            <MetricCard
              label="Total Invoiced"
              value={`R ${invoicedRands.toLocaleString('en-ZA', { maximumFractionDigits: 0 })}`}
            />
            <MetricCard
              label="Total Collected"
              value={`R ${paidRands.toLocaleString('en-ZA', { maximumFractionDigits: 0 })}`}
              tone="success"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card padding="md" className="lg:col-span-1 flex flex-col gap-3 text-xs">
              <CardTitle>Account Specification</CardTitle>
              <div className="divide-y divide-[var(--portal-border)]">
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-[var(--portal-text-muted)]">Primary Contact</span>
                  <span className="font-semibold text-[var(--portal-text)]">{client.contactName}</span>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-[var(--portal-text-muted)]">Primary Email</span>
                  <span className="font-mono text-[var(--portal-text)] break-all">{client.email}</span>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-[var(--portal-text-muted)]">Billing Email</span>
                  <span className="font-mono text-[var(--portal-text)] break-all">
                    {client.billingEmail || client.email}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-[var(--portal-text-muted)]">Phone</span>
                  <span className="font-mono text-[var(--portal-text)]">{client.phone || '—'}</span>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-[var(--portal-text-muted)]">Tax / VAT No</span>
                  <span className="font-mono font-semibold text-[var(--portal-text)]">
                    {client.vatNumber || '—'}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-[var(--portal-text-muted)]">Address</span>
                  <span className="text-right max-w-[180px] text-[var(--portal-text)]">
                    {client.address || '—'}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <span className="text-[var(--portal-text-muted)]">Client Since</span>
                  <span className="font-mono text-[var(--portal-text-secondary)]">
                    {new Date(client.createdAt).toLocaleDateString('en-ZA')}
                  </span>
                </div>
              </div>
            </Card>

            <Card padding="md" className="lg:col-span-2 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-xs bg-amber-500" aria-hidden="true" />
                    <span>Staff Internal Notes</span>
                  </CardTitle>
                  <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
                    Restricted internal dossier. Never exposed or visible to client in their portal.
                  </p>
                </div>
                {notesSavedAlert && (
                  <Badge tone="success">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Saved to Ledger</span>
                  </Badge>
                )}
              </div>

              <Textarea
                rows={5}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Record client communication preferences, SLA provisions, payment terms, or project context..."
              />

              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveNotes}
                  isLoading={isSavingNotes}
                >
                  Update Internal Notes
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 5: PROJECTS */}
      {normalizedActiveTab === 'projects' && (
        <div className="flex flex-col gap-4">
          {projects.length === 0 ? (
            <Card padding="none">
              <EmptyState
                icon={<FileText className="w-5 h-5" />}
                title="No projects associated"
                description="No active projects are currently linked to this client account."
              />
            </Card>
          ) : (
            projects.map((proj) => (
              <Card key={proj.id} padding="md" className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                      {proj.category}
                    </span>
                    <h3 className="text-base font-semibold text-[var(--portal-text)] mt-0.5">
                      {proj.title}
                    </h3>
                    <p className="text-xs text-[var(--portal-text-secondary)] mt-1 max-w-xl">
                      {proj.description}
                    </p>
                  </div>
                  <div className="sm:text-right flex flex-col sm:items-end gap-1">
                    <Badge tone={proj.stage === 'Completed' ? 'success' : 'info'}>
                      {proj.stage}
                    </Badge>
                    <span className="text-xs font-mono text-[var(--portal-text-muted)]">
                      Est. Completion: {proj.estimatedCompletion}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-mono text-[var(--portal-text-secondary)] mb-1.5">
                    <span>Engineering Progress</span>
                    <span>{proj.progressPercent}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-sm bg-[var(--portal-surface-subtle)] border border-[var(--portal-border)] overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${proj.progressPercent}%` }}
                    />
                  </div>
                </div>

                <div className="text-xs text-[var(--portal-text-secondary)] border-t border-[var(--portal-border)] pt-3 flex items-center justify-between">
                  <span>
                    {proj.milestones.length} Milestones ·{' '}
                    {proj.milestones.filter((m) => m.status === 'completed').length} completed
                  </span>
                  <span>{proj.deliverables.length} Deliverables linked</span>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 4: FINANCE / INVOICES & PAYMENTS */}
      {normalizedActiveTab === 'finance' && (
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">
              Issued Tax Invoices ({invoices.length})
            </h3>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowCreateInvoice(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Create Invoice
            </Button>
          </div>

          <Card padding="none" className="overflow-hidden">
            {invoices.length === 0 ? (
              <EmptyState
                icon={<Receipt className="w-5 h-5" />}
                title="No invoices generated"
                description="No tax invoices have been generated for this client yet."
              />
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] font-mono text-[10px] uppercase text-[var(--portal-text-muted)]">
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
                    <tbody className="divide-y divide-[var(--portal-border)]">
                      {invoices.map((inv) => {
                        const totalR =
                          (inv.totalAmountCents ?? Math.round(inv.totalAmount * 100)) / 100;
                        const paidR =
                          (inv.amountPaidCents ??
                            (inv.status === 'Paid' ? Math.round(inv.totalAmount * 100) : 0)) / 100;
                        const remR =
                          (inv.remainingBalanceCents ??
                            (inv.status === 'Paid' ? 0 : Math.round(inv.totalAmount * 100))) /
                          100;

                        const invTone =
                          inv.status === 'Paid'
                            ? 'success'
                            : inv.status === 'Partially Paid'
                            ? 'info'
                            : inv.status === 'Void'
                            ? 'neutral'
                            : 'warning';

                        return (
                          <tr
                            key={inv.id}
                            className="transition-colors hover:bg-[var(--portal-surface-hover)]/45"
                          >
                            <td className="py-3.5 px-4 font-mono font-semibold text-[var(--portal-text)]">
                              {inv.invoiceNumber}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[var(--portal-text-secondary)]">
                              {inv.issueDate}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[var(--portal-text-secondary)]">
                              {inv.dueDate}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                              R {totalR.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              R {paidR.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-[var(--portal-text)]">
                              R {remR.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <Badge tone={invTone}>{inv.status}</Badge>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {remR > 0 && inv.status !== 'Void' && (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setReconcilingInvoice(inv)}
                                  >
                                    Record EFT
                                  </Button>
                                )}
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setViewingInvoice(inv)}
                                >
                                  View
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Invoices List */}
                <div className="md:hidden divide-y divide-[var(--portal-border)]">
                  {invoices.map((inv) => {
                    const totalR =
                      (inv.totalAmountCents ?? Math.round(inv.totalAmount * 100)) / 100;
                    const remR =
                      (inv.remainingBalanceCents ??
                        (inv.status === 'Paid' ? 0 : Math.round(inv.totalAmount * 100))) / 100;
                    const invTone =
                      inv.status === 'Paid'
                        ? 'success'
                        : inv.status === 'Partially Paid'
                        ? 'info'
                        : inv.status === 'Void'
                        ? 'neutral'
                        : 'warning';

                    return (
                      <div key={inv.id} className="p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-xs text-[var(--portal-text)]">
                            {inv.invoiceNumber}
                          </span>
                          <Badge tone={invTone}>{inv.status}</Badge>
                        </div>
                        <div className="flex items-center justify-between text-xs text-[var(--portal-text-secondary)]">
                          <span>Due {inv.dueDate}</span>
                          <span className="font-mono font-semibold text-[var(--portal-text)]">
                            R {totalR.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          {remR > 0 && inv.status !== 'Void' && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => setReconcilingInvoice(inv)}
                            >
                              Record EFT
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setViewingInvoice(inv)}
                          >
                            View
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Card>

          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-[var(--portal-text)]">
              Payment Reconciliation History ({payments.length})
            </h3>
            <Card padding="none" className="overflow-hidden">
              {payments.length === 0 ? (
                <EmptyState
                  icon={<Receipt className="w-5 h-5" />}
                  title="No payments recorded"
                  description="No payments have been recorded yet for this client."
                />
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] font-mono text-[10px] uppercase text-[var(--portal-text-muted)]">
                          <th className="py-3 px-4">Receipt #</th>
                          <th className="py-3 px-4">Date</th>
                          <th className="py-3 px-4">Invoice #</th>
                          <th className="py-3 px-4">Method</th>
                          <th className="py-3 px-4">Reference / Txn</th>
                          <th className="py-3 px-4 text-right">Amount (ZAR)</th>
                          <th className="py-3 px-4 text-right">Receipt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--portal-border)] font-mono">
                        {payments.map((p) => (
                          <tr
                            key={p.id}
                            className="transition-colors hover:bg-[var(--portal-surface-hover)]/45"
                          >
                            <td className="py-3 px-4 font-semibold text-emerald-600 dark:text-emerald-400">
                              {p.receiptNumber}
                            </td>
                            <td className="py-3 px-4 text-[var(--portal-text-secondary)]">
                              {new Date(p.recordedAt).toLocaleDateString('en-ZA')}
                            </td>
                            <td className="py-3 px-4 text-[var(--portal-text)]">{p.invoiceNumber}</td>
                            <td className="py-3 px-4 font-sans text-[var(--portal-text)]">
                              {p.paymentMethod}
                            </td>
                            <td className="py-3 px-4 text-[var(--portal-text-secondary)]">
                              {p.bankReference || p.gatewayTransactionId || '—'}
                            </td>
                            <td className="py-3 px-4 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                              R {(p.amountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-3 px-4 text-right font-sans">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setViewingReceipt(p)}
                              >
                                Print Receipt
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="md:hidden divide-y divide-[var(--portal-border)]">
                    {payments.map((p) => (
                      <div key={p.id} className="p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {p.receiptNumber}
                          </span>
                          <span className="font-mono font-semibold text-[var(--portal-text)]">
                            R {(p.amountCents / 100).toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[var(--portal-text-secondary)]">
                          <span>
                            {p.invoiceNumber} · {p.paymentMethod}
                          </span>
                          <span>{new Date(p.recordedAt).toLocaleDateString('en-ZA')}</span>
                        </div>
                        <div className="flex justify-end">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setViewingReceipt(p)}
                          >
                            Print Receipt
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: SERVICES & MANAGED ENVIRONMENTS */}
      {normalizedActiveTab === 'services' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {websites.length === 0 ? (
            <Card padding="none" className="md:col-span-2">
              <EmptyState
                icon={<Globe className="w-5 h-5" />}
                title="No managed websites"
                description="No websites are currently managed for this client."
              />
            </Card>
          ) : (
            websites.map((web) => (
              <Card key={web.id} padding="md" className="flex flex-col gap-4">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[var(--portal-text)]">{web.domain}</h3>
                    <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
                      {web.websiteName}
                    </p>
                  </div>
                  <Badge tone="success">{web.status}</Badge>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[var(--portal-border)]">
                  <div className="flex flex-col gap-1">
                    <span className="text-[var(--portal-text-muted)] text-[10px] font-mono uppercase">
                      Hosting Plan
                    </span>
                    <span className="font-semibold text-[var(--portal-text)]">{web.hostingPlan}</span>
                    <span className="text-[var(--portal-text-muted)] text-[10px] font-mono uppercase mt-2">
                      SSL Status
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {web.sslStatus}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[var(--portal-text-muted)] text-[10px] font-mono uppercase">
                      Backup Frequency
                    </span>
                    <span className="font-semibold text-[var(--portal-text)]">
                      {web.backupFrequency}
                    </span>
                    <span className="text-[var(--portal-text-muted)] text-[10px] font-mono uppercase mt-2">
                      Next Renewal
                    </span>
                    <span className="font-mono font-semibold text-[var(--portal-text)]">
                      {web.nextRenewalDate}
                    </span>
                  </div>
                </div>

                {web.maintenanceNotes && (
                  <p className="text-[11px] text-[var(--portal-text-secondary)] border-t border-[var(--portal-border)] pt-3 leading-relaxed">
                    {web.maintenanceNotes}
                  </p>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 6: SUPPORT DESK */}
      {normalizedActiveTab === 'support' && (
        <div className="flex flex-col gap-3.5">
          {tickets.length === 0 ? (
            <Card padding="none">
              <EmptyState
                icon={<LifeBuoy className="w-5 h-5" />}
                title="No support tickets"
                description="No support tickets have been logged for this account."
              />
            </Card>
          ) : (
            tickets.map((tkt) => (
              <Card key={tkt.id} padding="md" className="flex flex-col gap-3">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <span className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                      #{tkt.ticketNumber} · {tkt.category}
                    </span>
                    <h3 className="text-sm font-semibold text-[var(--portal-text)] mt-0.5">
                      {tkt.subject}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="neutral">{tkt.priority}</Badge>
                    <Badge tone="info">{tkt.status}</Badge>
                  </div>
                </div>

                <p className="text-xs text-[var(--portal-text-secondary)] leading-relaxed">
                  {tkt.description}
                </p>

                <div className="text-[11px] text-[var(--portal-text-muted)] border-t border-[var(--portal-border)] pt-2.5 flex justify-between">
                  <span>{tkt.messages.length} messages in thread</span>
                  <span>Updated {new Date(tkt.updatedAt).toLocaleDateString('en-ZA')}</span>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 9: DOCUMENTS */}
      {normalizedActiveTab === 'documents' && (
        <div className="flex flex-col gap-4">
          <Card padding="md" className="flex flex-col gap-4">
            <div>
              <CardTitle>Upload client document</CardTitle>
              <p className="text-xs text-[var(--portal-text-secondary)] mt-0.5">
                Private storage. PDF, PNG or JPG only, up to 15 MB. The client can access uploaded documents from Billing &amp; Documents.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Document title">
                <Input
                  value={documentTitle}
                  onChange={(e) => setDocumentTitle(e.target.value)}
                  maxLength={180}
                  placeholder="e.g. Signed Service Agreement"
                />
              </Field>
              <Field label="Category">
                <Select
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                >
                  {['Agreement', 'Proposal', 'SLA', 'Specification', 'Asset', 'Receipt'].map(
                    (type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    )
                  )}
                </Select>
              </Field>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                id="client-document-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                onChange={(e) => setDocumentFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-[var(--portal-text-secondary)] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[var(--portal-border)] file:bg-[var(--portal-surface-subtle)] file:text-xs file:font-medium file:text-[var(--portal-text)] cursor-pointer"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={handleUploadDocument}
                isLoading={isUploadingDocument}
                disabled={!documentFile}
                leftIcon={<Upload className="w-3.5 h-3.5" />}
                className="shrink-0"
              >
                {isUploadingDocument ? 'Uploading…' : 'Upload document'}
              </Button>
            </div>
            {documentFeedback && (
              <NoticeBanner
                tone="info"
                message={documentFeedback}
                onDismiss={() => setDocumentFeedback(null)}
              />
            )}
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {documents.length === 0 ? (
              <Card padding="none" className="md:col-span-2">
                <EmptyState
                  icon={<FileText className="w-5 h-5" />}
                  title="No documents uploaded"
                  description="No contracts or legal documents uploaded for this client."
                />
              </Card>
            ) : (
              documents.map((doc) => (
                <Card
                  key={doc.id}
                  padding="sm"
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] text-[var(--portal-text-muted)] shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-semibold text-[var(--portal-text)] truncate">{doc.title}</h4>
                      <p className="text-[11px] font-mono text-[var(--portal-text-muted)] truncate">
                        {doc.type} · {doc.fileFormat} · {doc.fileSize}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono text-[10px] text-[var(--portal-text-muted)] hidden sm:inline">
                      {doc.uploadDate}
                    </span>
                    {doc.downloadUrl && (
                      <a
                        href={doc.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] text-[var(--portal-text)] font-medium hover:bg-[var(--portal-surface-hover)] transition-colors"
                      >
                        <Download className="w-3 h-3" />
                        Download
                      </a>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVITY & AUDIT */}
      {normalizedActiveTab === 'activity' && (
        <Card padding="md" className="flex flex-col gap-4">
          <CardTitle>Chronological Activity Ledger</CardTitle>
          {activities.length === 0 ? (
            <EmptyState
              icon={<Clock className="w-5 h-5" />}
              title="No activity logged"
              description="Account events and audit activity will appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {activities.map((act) => (
                <div
                  key={act.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[var(--portal-text)]">{act.action}</span>
                    <p className="text-[var(--portal-text-secondary)] mt-0.5">{act.description}</p>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--portal-text-muted)] shrink-0">
                    {new Date(act.timestamp).toLocaleString('en-ZA')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 7: AFFILIATE PARTNER ATTRIBUTION */}
      {normalizedActiveTab === 'affiliate' && (
        <Card padding="md" className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[var(--portal-text-muted)]" />
              <span>Affiliate Partner Attribution &amp; Commissions</span>
            </CardTitle>
            <Badge tone="neutral">Authoritative Ledger</Badge>
          </div>

          {data.affiliate ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card padding="sm" surface="subtle" className="flex flex-col gap-2.5 text-xs">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Attributed Partner Profile
                </span>
                <div>
                  <span className="text-[var(--portal-text-muted)] block text-[11px]">
                    Partner Name
                  </span>
                  <span className="font-semibold text-sm text-[var(--portal-text)]">
                    {data.affiliate.full_name || data.affiliate.fullName}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--portal-text-muted)] block text-[11px]">
                    Referral Code
                  </span>
                  <span className="font-mono font-semibold text-[var(--portal-accent-text)]">
                    {data.affiliate.referral_code || data.affiliate.referralCode || 'Partner Link'}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--portal-text-muted)] block text-[11px]">
                    Partner Email
                  </span>
                  <span className="font-mono text-[var(--portal-text)]">
                    {data.affiliate.email}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--portal-text-muted)] block text-[11px]">
                    Affiliate ID
                  </span>
                  <span className="font-mono text-[11px] text-[var(--portal-text-secondary)]">
                    {data.affiliate.id}
                  </span>
                </div>
              </Card>

              <Card padding="sm" surface="subtle" className="flex flex-col gap-2.5 text-xs">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--portal-text-muted)]">
                  Commission History &amp; Status
                </span>
                <div>
                  <span className="text-[var(--portal-text-muted)] block text-[11px]">
                    Commission Rate
                  </span>
                  <span className="font-semibold text-[var(--portal-text)]">
                    {data.affiliate.commission_rate_percent ||
                      data.affiliate.commissionRatePercent ||
                      10}
                    % Recurring
                  </span>
                </div>
                <div>
                  <span className="text-[var(--portal-text-muted)] block text-[11px]">
                    Settlement Status
                  </span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Active (Accrues on verified invoice settlements)
                  </span>
                </div>
                <div>
                  <span className="text-[var(--portal-text-muted)] block text-[11px]">
                    Lifetime Commissionable Invoices
                  </span>
                  <span className="font-mono text-[var(--portal-text)]">
                    {invoices.filter((i) => i.status === 'Paid').length} Paid Invoices
                  </span>
                </div>
              </Card>
            </div>
          ) : (
            <EmptyState
              icon={<Share2 className="w-5 h-5" />}
              title="Direct Customer — No Affiliate Referral"
              description="This customer account was registered directly without an associated affiliate referral code."
            />
          )}
        </Card>
      )}

      {/* TAB 8: CLIENT FOLLOW-UPS & REMINDERS */}
      {normalizedActiveTab === 'followups' && (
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
          onSuccess={() => {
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
          onSuccess={() => {
            setShowCreateInvoice(false);
            loadClientDetail();
          }}
        />
      )}

      {reconcilingInvoice && (
        <RecordEftModal
          invoice={reconcilingInvoice}
          onClose={() => setReconcilingInvoice(null)}
          onSuccess={(payment) => {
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
