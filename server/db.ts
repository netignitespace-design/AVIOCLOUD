import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'portal-db.json');

// --- Types ---

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
  phone: string;
  role: 'client' | 'admin' | 'pending';
  avatarInitials: string;
  notificationsEnabled: {
    projectMilestones: boolean;
    supportReplies: boolean;
    invoices: boolean;
    maintenanceNotices: boolean;
  };
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
}

export interface ClientRecord {
  id: string; // e.g. 'cli_apex_law'
  userId?: string; // links to UserProfile.id when client account is activated
  businessName: string;
  contactName: string;
  email: string;
  billingEmail?: string;
  phone: string;
  address?: string;
  vatNumber?: string;
  status: 'Active' | 'Lead' | 'Suspended';
  portalStatus: 'Active' | 'Invited' | 'Not Invited';
  portalInviteToken?: string;
  portalInviteSentAt?: string;
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  status: 'completed' | 'in_progress' | 'upcoming';
}

export interface ProjectDeliverable {
  id: string;
  title: string;
  type: string;
  previewUrl?: string;
  status: 'pending_review' | 'approved' | 'revisions_requested';
  submittedAt: string;
  approvedAt?: string;
  feedback?: string;
}

export interface ProjectUpdate {
  id: string;
  date: string;
  stage: string;
  title: string;
  description: string;
  author: string;
}

export interface ClientProject {
  id: string;
  clientId: string; // links to UserProfile.id or ClientRecord.id
  title: string;
  category: string;
  description: string;
  stage: 'Planning' | 'Design' | 'Development' | 'Client Review' | 'Revisions' | 'Completed' | 'On Hold';
  estimatedCompletion: string;
  startDate: string;
  progressPercent: number;
  milestones: ProjectMilestone[];
  deliverables: ProjectDeliverable[];
  updates: ProjectUpdate[];
}

export interface TicketMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'support';
  message: string;
  attachments?: { name: string; url: string; size: string }[];
  timestamp: string;
}

export interface SupportTicket {
  id: string;
  clientId: string;
  ticketNumber: string;
  category: 'Website Update' | 'Technical Issue' | 'Email / DNS' | 'Billing / Plan' | 'General Question';
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  status: 'Submitted' | 'In Progress' | 'Waiting for Client' | 'Completed';
  subject: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  messages: TicketMessage[];
}

export interface ClientWebsite {
  id: string;
  clientId: string;
  domain: string;
  websiteName: string;
  url: string;
  hostingPlan: string;
  maintenancePlan: string;
  status: 'Active' | 'Under Maintenance' | 'Pending Migration';
  sslStatus: 'Active & Verified' | 'Expiring Soon' | 'Not Configured';
  sslProvider: string;
  backupFrequency: 'Daily Automated (Offsite)' | 'Weekly Automated' | 'Manual';
  lastBackupDate: string;
  phpOrRuntimeVersion: string;
  nextRenewalDate: string;
  maintenanceNotes: string;
  isMonitoredManually: boolean;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number; // Stored in integer cents to prevent IEEE-754 precision issues
  totalCents: number;
  // Legacy compatibility:
  unitPrice?: number;
  total?: number;
}

export interface ClientInvoice {
  id: string;
  clientId: string;
  clientBusiness: string;
  clientContact: string;
  recipientEmail: string;
  invoiceNumber: string; // e.g. "INV-2026-102"
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  currency: 'ZAR';
  items: InvoiceLineItem[];
  subtotalCents: number;
  vatRatePercent: number; // e.g. 15 for 15% VAT
  vatAmountCents: number;
  totalAmountCents: number;
  amountPaidCents: number;
  remainingBalanceCents: number;
  status: 'Draft' | 'Sent' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Void';
  paymentTerms: string;
  bankingDetails: {
    bankName: string;
    accountHolder: string;
    accountNumber: string;
    branchCode: string;
    accountType: string;
    paymentReference: string;
  };
  sentAt?: string;
  sentBy?: string;
  paidAt?: string;
  paymentMethod?: string;
  notes?: string;
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;

  // Legacy compatibility fields (in Rands):
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
}

export interface PaymentRecord {
  id: string; // e.g. 'pay_xxx'
  receiptNumber: string; // e.g. 'RCT-2026-001'
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  clientBusiness: string;
  amountCents: number;
  currency: 'ZAR';
  paymentMethod: 'EFT' | 'Online Gateway';
  bankReference?: string;
  gatewayProvider?: 'Paystack' | 'Stripe' | 'Yoco' | 'Standard';
  gatewayTransactionId?: string;
  status: 'Completed' | 'Refunded';
  notes?: string;
  recordedBy: string; // Administrator name or 'Gateway Webhook'
  recordedAt: string;
  previousBalanceCents: number;
  newBalanceCents: number;
}

export interface ClientDocument {
  id: string;
  clientId: string;
  title: string;
  type: 'Agreement' | 'Proposal' | 'SLA' | 'Specification' | 'Asset' | 'Receipt';
  fileFormat: string;
  fileSize: string;
  uploadDate: string;
  downloadUrl: string;
}

export interface ClientNotification {
  id: string;
  clientId: string;
  title: string;
  message: string;
  type: 'info' | 'action_required' | 'success' | 'alert';
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface ClientActivity {
  id: string;
  clientId: string;
  action: string;
  description: string;
  timestamp: string;
  type: 'project' | 'ticket' | 'invoice' | 'website' | 'payment';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'client' | 'system';
  targetType: 'client' | 'invoice' | 'payment' | 'portal';
  targetId: string;
  action: string;
  description: string;
  metadata?: Record<string, any>;
}

export interface WebhookEventLog {
  id: string;
  provider: string;
  eventId: string;
  receivedAt: string;
  status: 'processed' | 'failed' | 'ignored';
  invoiceId?: string;
  amountCents?: number;
  error?: string;
}

export type ManagementLeadStatus =
  | 'new'
  | 'contacted'
  | 'discussion'
  | 'awaiting_agreement'
  | 'approved'
  | 'invitation_sent'
  | 'active_client'
  | 'not_proceeding';

export type AgreementStatus = 'none' | 'drafted' | 'sent' | 'signed';
export type PaymentStatus = 'none' | 'deposit_pending' | 'paid' | 'waived';

export interface ManagementLead {
  id: string;
  fullName: string;
  email: string;
  normalizedEmail: string;
  phone: string;
  businessName?: string;
  requestedService: string;
  websiteUrl?: string;
  requirements: string;
  preferredContactMethod?: string;
  status: ManagementLeadStatus;
  sourcePage: string;
  leadType?: 'management' | 'design' | 'project' | 'general';
  assignedAdminId?: string;
  assignedAdminName?: string;
  internalNotes?: string;
  agreementStatus: AgreementStatus;
  paymentStatus: PaymentStatus;
  contactedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  invitationSentAt?: string;
  convertedClientId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientManagementService {
  id: string;
  clientId: string;
  leadId?: string;
  serviceType: 'Managed Hosting' | 'Website Care' | 'Systems Management' | string;
  serviceStatus: 'pending_activation' | 'active' | 'suspended' | 'cancelled';
  agreedPriceCents: number;
  billingInterval: 'monthly' | 'annual';
  domain?: string;
  scopeNotes?: string;
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientInvitation {
  id: string;
  leadId?: string;
  clientId: string;
  email: string;
  inviteToken: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  expiresAt: string;
  acceptedAt?: string;
  createdBy: string;
  createdAt: string;
}

interface DatabaseSchema {
  users: UserProfile[];
  clients: ClientRecord[];
  managementLeads: ManagementLead[];
  managementServices: ClientManagementService[];
  invitations: ClientInvitation[];
  projects: ClientProject[];
  tickets: SupportTicket[];
  websites: ClientWebsite[];
  invoices: ClientInvoice[];
  payments: PaymentRecord[];
  documents: ClientDocument[];
  notifications: ClientNotification[];
  activities: ClientActivity[];
  auditLogs: AuditLogEntry[];
  webhookLogs: WebhookEventLog[];
  sessions: { token: string; userId: string; expiresAt: number }[];
}

// Password hashing utilities using Node.js crypto
function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

function verifyPassword(password: string, salt: string, hash: string): boolean {
  try {
    const verifyHash = hashPassword(password, salt);
    return crypto.timingSafeEqual(Buffer.from(verifyHash, 'hex'), Buffer.from(hash, 'hex'));
  } catch {
    return false;
  }
}

// Standard banking details for AVIO CLOUD
export const DEFAULT_BANKING_DETAILS = {
  bankName: 'First National Bank (FNB)',
  accountHolder: 'AVIO CLOUD (PTY) LTD',
  accountNumber: '62849102914',
  branchCode: '250655',
  accountType: 'Commercial Cheque Account',
  paymentReference: 'INV-XXXXXX',
};

export class DatabaseManager {
  private data: DatabaseSchema;

  constructor() {
    this.ensureDataDirectory();
    this.data = this.loadDatabase();
  }

  private ensureDataDirectory() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
    } catch (err) {
      console.warn('Notice: Data directory creation skipped (read-only environment):', err);
    }
  }

  private loadDatabase(): DatabaseSchema {
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        return this.migrateAndSanitize(parsed);
      } catch (err) {
        console.error('Error reading portal-db.json, recreating with initial seed:', err);
      }
    }
    const seed = this.getInitialSeedData();
    this.saveData(seed);
    return seed;
  }

  private migrateAndSanitize(data: any): DatabaseSchema {
    const schema: DatabaseSchema = {
      users: Array.isArray(data.users) ? data.users : [],
      clients: Array.isArray(data.clients) ? data.clients : [],
      managementLeads: Array.isArray(data.managementLeads) ? data.managementLeads : [],
      managementServices: Array.isArray(data.managementServices) ? data.managementServices : [],
      invitations: Array.isArray(data.invitations) ? data.invitations : [],
      projects: Array.isArray(data.projects) ? data.projects : [],
      tickets: Array.isArray(data.tickets) ? data.tickets : [],
      websites: Array.isArray(data.websites) ? data.websites : [],
      invoices: Array.isArray(data.invoices) ? data.invoices : [],
      payments: Array.isArray(data.payments) ? data.payments : [],
      documents: Array.isArray(data.documents) ? data.documents : [],
      notifications: Array.isArray(data.notifications) ? data.notifications : [],
      activities: Array.isArray(data.activities) ? data.activities : [],
      auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
      webhookLogs: Array.isArray(data.webhookLogs) ? data.webhookLogs : [],
      sessions: Array.isArray(data.sessions) ? data.sessions : [],
    };

    // Auto-seed management leads if empty
    if (schema.managementLeads.length === 0) {
      schema.managementLeads = [
        {
          id: 'lead_vanguard_01',
          fullName: 'David Mokoena',
          email: 'david@vanguardlogistics.co.za',
          normalizedEmail: 'david@vanguardlogistics.co.za',
          phone: '+27 31 566 4320',
          businessName: 'Vanguard Supply Chain Solutions',
          requestedService: 'Systems Management',
          websiteUrl: 'https://vanguardlogistics.co.za',
          requirements: 'We operate a multi-facility distribution dashboard and require 24/7 server monitoring, monthly patch cycles, and priority technical support under SLA.',
          preferredContactMethod: 'Email',
          status: 'discussion',
          sourcePage: '/managed-hosting',
          assignedAdminId: 'usr_admin_1',
          assignedAdminName: 'Alexander Wright',
          internalNotes: 'Client interested in Tier-2 systems maintenance. Waiting for tech stack architecture assessment.',
          agreementStatus: 'drafted',
          paymentStatus: 'none',
          contactedAt: '2026-10-20T14:30:00Z',
          createdAt: '2026-10-18T10:00:00Z',
          updatedAt: '2026-10-22T08:00:00Z',
        },
        {
          id: 'lead_nordic_02',
          fullName: 'Elena Rostova',
          email: 'elena@nordicartisan.co.za',
          normalizedEmail: 'elena@nordicartisan.co.za',
          phone: '+27 83 290 1198',
          businessName: 'Nordic Artisan Bakery & Cafe',
          requestedService: 'Website Care',
          websiteUrl: 'https://nordicartisan.co.za',
          requirements: 'We need monthly menu updates, seasonal notices, routine WordPress and plugin updates, plus automated offsite backups.',
          preferredContactMethod: 'WhatsApp',
          status: 'new',
          sourcePage: '/managed-hosting',
          internalNotes: 'Inquiry received via website funnel. High conversion probability.',
          agreementStatus: 'none',
          paymentStatus: 'none',
          createdAt: '2026-10-23T11:15:00Z',
          updatedAt: '2026-10-23T11:15:00Z',
        },
        {
          id: 'lead_pendelton_03',
          fullName: 'Arthur Pendelton',
          email: 'arthur@pendeltoncapital.co.za',
          normalizedEmail: 'arthur@pendeltoncapital.co.za',
          phone: '+27 11 940 3300',
          businessName: 'Pendelton Capital Advisors',
          requestedService: 'Managed Hosting',
          websiteUrl: 'https://pendeltoncapital.co.za',
          requirements: 'Dedicated managed hosting with strict SSL, daily backups, and 99.9% uptime for investor relations landing page.',
          preferredContactMethod: 'Email',
          status: 'approved',
          sourcePage: '/managed-hosting',
          assignedAdminId: 'usr_admin_1',
          assignedAdminName: 'Alexander Wright',
          internalNotes: 'Approved after preliminary call. Agreement signed. Ready for portal invitation.',
          agreementStatus: 'signed',
          paymentStatus: 'paid',
          approvedAt: '2026-10-24T09:00:00Z',
          approvedBy: 'Alexander Wright',
          createdAt: '2026-10-21T08:45:00Z',
          updatedAt: '2026-10-24T09:00:00Z',
        },
      ];
    }

    // Auto-seed management services if empty
    if (schema.managementServices.length === 0) {
      schema.managementServices = [
        {
          id: 'srv_apex_hosting',
          clientId: 'cli_apex_law',
          serviceType: 'Managed Hosting',
          serviceStatus: 'active',
          agreedPriceCents: 20000,
          billingInterval: 'monthly',
          domain: 'apexlaw.co.za',
          scopeNotes: 'High-availability containerized hosting with automated offsite snapshots.',
          startDate: '2026-02-01',
          createdAt: '2026-02-01T08:00:00Z',
          updatedAt: '2026-10-22T08:00:00Z',
        },
        {
          id: 'srv_apex_care',
          clientId: 'cli_apex_law',
          serviceType: 'Website Care',
          serviceStatus: 'active',
          agreedPriceCents: 50000,
          billingInterval: 'monthly',
          domain: 'apexlaw.co.za',
          scopeNotes: 'Agreed routine upkeep, staff profile updates, and quarterly security audits.',
          startDate: '2026-02-01',
          createdAt: '2026-02-01T08:00:00Z',
          updatedAt: '2026-10-22T08:00:00Z',
        },
        {
          id: 'srv_lumina_sys',
          clientId: 'cli_lumina',
          serviceType: 'Systems Management',
          serviceStatus: 'active',
          agreedPriceCents: 250000,
          billingInterval: 'monthly',
          domain: 'luminaestates.co.za',
          scopeNotes: 'Property listings API integration, database index tuning, and priority support.',
          startDate: '2026-03-01',
          createdAt: '2026-03-01T09:00:00Z',
          updatedAt: '2026-10-22T08:00:00Z',
        },
      ];
    }

    // Auto-seed clients if empty or missing
    if (schema.clients.length === 0) {
      schema.clients = [
        {
          id: 'cli_apex_law',
          userId: 'usr_apex_law',
          businessName: 'Apex Law & Advisory',
          contactName: 'Michael Vance',
          email: 'client@apexlaw.co.za',
          billingEmail: 'accounts@apexlaw.co.za',
          phone: '+27 82 455 9012',
          address: '140 West Street, Sandton, Johannesburg, 2196',
          vatNumber: 'ZA4920192841',
          status: 'Active',
          portalStatus: 'Active',
          internalNotes: 'Tier 1 Corporate Law Client. Prefer Net 15 terms. All invoices CC billing department.',
          createdAt: '2026-01-15T08:00:00Z',
          updatedAt: '2026-10-22T08:00:00Z',
        },
        {
          id: 'cli_lumina',
          userId: 'usr_lumina',
          businessName: 'Lumina Real Estate',
          contactName: 'Sarah Jenkins',
          email: 'sarah@luminaestates.co.za',
          billingEmail: 'finance@luminaestates.co.za',
          phone: '+27 71 398 2210',
          address: 'Victoria & Alfred Waterfront, Cape Town, 8001',
          vatNumber: 'ZA4182910283',
          status: 'Active',
          portalStatus: 'Active',
          internalNotes: 'Luxury Property portfolio. Requires automated monthly maintenance invoices.',
          createdAt: '2026-02-01T09:30:00Z',
          updatedAt: '2026-10-22T08:00:00Z',
        },
        {
          id: 'cli_vanguard',
          businessName: 'Vanguard Supply Chain Solutions',
          contactName: 'David Mokoena',
          email: 'david@vanguardlogistics.co.za',
          billingEmail: 'ap@vanguardlogistics.co.za',
          phone: '+27 31 566 4320',
          address: 'Port of Durban Logistics Park, Durban, 4001',
          vatNumber: 'ZA4582910394',
          status: 'Lead',
          portalStatus: 'Not Invited',
          internalNotes: 'Prospective logistics portal client. Proposal submitted. Initial deposit invoice pending.',
          createdAt: '2026-10-18T10:00:00Z',
          updatedAt: '2026-10-22T08:00:00Z',
        },
      ];
    }

    // Sanitize and enhance invoices with integer cents arithmetic
    schema.invoices = schema.invoices.map((inv: any) => {
      const isPaid = inv.status === 'Paid';
      const totalAmount = inv.totalAmount || 0;
      const totalAmountCents = inv.totalAmountCents ?? Math.round(totalAmount * 100);
      const amountPaidCents = inv.amountPaidCents ?? (isPaid ? totalAmountCents : 0);
      const remainingBalanceCents = inv.remainingBalanceCents ?? (isPaid ? 0 : totalAmountCents);

      const items: InvoiceLineItem[] = Array.isArray(inv.items)
        ? inv.items.map((it: any, idx: number) => {
            const unitPrice = it.unitPrice || 0;
            const quantity = it.quantity || 1;
            const total = it.total || unitPrice * quantity;
            return {
              id: it.id || `item_${idx + 1}`,
              description: it.description || 'Service',
              quantity,
              unitPriceCents: it.unitPriceCents ?? Math.round(unitPrice * 100),
              totalCents: it.totalCents ?? Math.round(total * 100),
              unitPrice,
              total,
            };
          })
        : [];

      const subtotalCents =
        inv.subtotalCents ?? (items.length > 0 ? items.reduce((s, it) => s + it.totalCents, 0) : totalAmountCents);
      const vatRatePercent = inv.vatRatePercent ?? 15;
      const vatAmountCents = inv.vatAmountCents ?? (inv.vatAmount ? Math.round(inv.vatAmount * 100) : 0);

      // Determine accurate lifecycle status
      let status = inv.status;
      if (!status || status === 'Outstanding') {
        status = amountPaidCents > 0 ? 'Partially Paid' : 'Sent';
      }

      return {
        id: inv.id,
        clientId: inv.clientId,
        clientBusiness: inv.clientBusiness || (inv.clientId === 'usr_apex_law' || inv.clientId === 'cli_apex_law' ? 'Apex Law & Advisory' : 'Lumina Real Estate'),
        clientContact: inv.clientContact || (inv.clientId === 'usr_apex_law' || inv.clientId === 'cli_apex_law' ? 'Michael Vance' : 'Sarah Jenkins'),
        recipientEmail: inv.recipientEmail || (inv.clientId === 'usr_apex_law' || inv.clientId === 'cli_apex_law' ? 'client@apexlaw.co.za' : 'sarah@luminaestates.co.za'),
        invoiceNumber: inv.invoiceNumber,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        currency: 'ZAR',
        items,
        subtotalCents,
        vatRatePercent,
        vatAmountCents,
        totalAmountCents,
        amountPaidCents,
        remainingBalanceCents,
        status,
        paymentTerms: inv.paymentTerms || 'Net 15 Days',
        bankingDetails: inv.bankingDetails || {
          ...DEFAULT_BANKING_DETAILS,
          paymentReference: inv.invoiceNumber,
        },
        sentAt: inv.sentAt || `${inv.issueDate}T09:00:00Z`,
        sentBy: inv.sentBy || 'Alexander Wright',
        paidAt: inv.paidAt,
        paymentMethod: inv.paymentMethod,
        notes: inv.notes || 'Payment due within invoice terms via EFT transfer.',
        internalNotes: inv.internalNotes,
        createdAt: inv.createdAt || `${inv.issueDate}T09:00:00Z`,
        updatedAt: inv.updatedAt || new Date().toISOString(),
        // Legacy fields in Rands:
        subtotal: subtotalCents / 100,
        vatAmount: vatAmountCents / 100,
        totalAmount: totalAmountCents / 100,
      };
    });

    // Seed initial payments if empty
    if (schema.payments.length === 0) {
      schema.payments = [
        {
          id: 'pay_apex_084',
          receiptNumber: 'RCT-2026-001',
          invoiceId: 'inv_apex_084',
          invoiceNumber: 'INV-2026-084',
          clientId: 'usr_apex_law',
          clientBusiness: 'Apex Law & Advisory',
          amountCents: 1250000,
          currency: 'ZAR',
          paymentMethod: 'EFT',
          bankReference: 'FNB-EFT-991823',
          status: 'Completed',
          notes: 'Full deposit settlement cleared on FNB commercial account.',
          recordedBy: 'Alexander Wright',
          recordedAt: '2026-09-20T10:14:00Z',
          previousBalanceCents: 1250000,
          newBalanceCents: 0,
        },
      ];
    }

    // Seed initial audit log if empty
    if (schema.auditLogs.length === 0) {
      schema.auditLogs = [
        {
          id: 'aud_1',
          timestamp: '2026-09-15T09:00:00Z',
          actorId: 'usr_admin_1',
          actorName: 'Alexander Wright',
          actorRole: 'admin',
          targetType: 'invoice',
          targetId: 'inv_apex_084',
          action: 'INVOICE_SENT',
          description: 'Invoice INV-2026-084 sent to client@apexlaw.co.za (R 12,500.00)',
        },
        {
          id: 'aud_2',
          timestamp: '2026-09-20T10:14:00Z',
          actorId: 'usr_admin_1',
          actorName: 'Alexander Wright',
          actorRole: 'admin',
          targetType: 'payment',
          targetId: 'pay_apex_084',
          action: 'EFT_PAYMENT_RECONCILED',
          description: 'Reconciled EFT payment of R 12,500.00 for INV-2026-084 (Ref: FNB-EFT-991823)',
          metadata: { receiptNumber: 'RCT-2026-001', amountCents: 1250000 },
        },
        {
          id: 'aud_3',
          timestamp: '2026-10-15T09:00:00Z',
          actorId: 'usr_admin_1',
          actorName: 'Alexander Wright',
          actorRole: 'admin',
          targetType: 'invoice',
          targetId: 'inv_apex_102',
          action: 'INVOICE_SENT',
          description: 'Invoice INV-2026-102 dispatched to accounts@apexlaw.co.za (R 8,750.00)',
        },
      ];
    }

    return schema;
  }

  private saveData(data: DatabaseSchema) {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving portal-db.json:', err);
    }
  }

  public save() {
    this.saveData(this.data);
  }

  private getInitialSeedData(): DatabaseSchema {
    const salt1 = generateSalt();
    const hash1 = hashPassword('Password123!', salt1);

    const salt2 = generateSalt();
    const hash2 = hashPassword('Password123!', salt2);

    const saltAdmin = generateSalt();
    const hashAdmin = hashPassword('Admin2026!', saltAdmin);

    const user1: UserProfile = {
      id: 'usr_apex_law',
      email: 'client@apexlaw.co.za',
      fullName: 'Michael Vance',
      businessName: 'Apex Law & Advisory',
      phone: '+27 82 455 9012',
      role: 'client',
      avatarInitials: 'MV',
      notificationsEnabled: {
        projectMilestones: true,
        supportReplies: true,
        invoices: true,
        maintenanceNotices: true,
      },
      passwordHash: hash1,
      passwordSalt: salt1,
      createdAt: '2026-01-15T08:00:00Z',
    };

    const user2: UserProfile = {
      id: 'usr_lumina',
      email: 'sarah@luminaestates.co.za',
      fullName: 'Sarah Jenkins',
      businessName: 'Lumina Real Estate',
      phone: '+27 71 398 2210',
      role: 'client',
      avatarInitials: 'SJ',
      notificationsEnabled: {
        projectMilestones: true,
        supportReplies: true,
        invoices: true,
        maintenanceNotices: false,
      },
      passwordHash: hash2,
      passwordSalt: salt2,
      createdAt: '2026-02-01T09:30:00Z',
    };

    const adminUser: UserProfile = {
      id: 'usr_admin_1',
      email: 'admin@aviocloud.co.za',
      fullName: 'Alexander Wright',
      businessName: 'AVIO CLOUD Operations',
      phone: '+27 11 083 9100',
      role: 'admin',
      avatarInitials: 'AW',
      notificationsEnabled: {
        projectMilestones: true,
        supportReplies: true,
        invoices: true,
        maintenanceNotices: true,
      },
      passwordHash: hashAdmin,
      passwordSalt: saltAdmin,
      createdAt: '2026-01-01T00:00:00Z',
    };

    return this.migrateAndSanitize({
      users: [user1, user2, adminUser],
      clients: [],
      projects: [],
      tickets: [],
      websites: [],
      invoices: [],
      payments: [],
      documents: [],
      notifications: [],
      activities: [],
      auditLogs: [],
      webhookLogs: [],
      sessions: [],
    });
  }

  // --- Auth & Session Management ---

  public authenticate(email: string, password: string): { user: Omit<UserProfile, 'passwordHash' | 'passwordSalt'>; token: string } | null {
    const user = this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user) return null;

    if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      return null;
    }

    const token = `tok_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    this.data.sessions.push({ token, userId: user.id, expiresAt });
    this.save();

    const { passwordHash, passwordSalt, ...sanitized } = user;
    return { user: sanitized, token };
  }

  public createDevPreviewSession(email: string, targetRole: 'client' | 'admin' = 'client'): { user: Omit<UserProfile, 'passwordHash' | 'passwordSalt'>; token: string } | null {
    let matchedUser = this.data.users.find(
      (u) => u.email.toLowerCase() === email.toLowerCase() || (targetRole === 'admin' ? u.role === 'admin' : u.role === 'client')
    );

    if (!matchedUser) {
      matchedUser = this.data.users.find((u) => u.role === targetRole) || this.data.users[0];
    }

    if (!matchedUser) return null;

    const token = `dev_${crypto.randomBytes(24).toString('hex')}`;
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
    this.data.sessions.push({ token, userId: matchedUser.id, expiresAt });
    this.save();

    const { passwordHash, passwordSalt, ...sanitized } = matchedUser;
    return { user: sanitized, token };
  }

  public getUserByToken(token: string): Omit<UserProfile, 'passwordHash' | 'passwordSalt'> | null {
    const session = this.data.sessions.find((s) => s.token === token);
    if (!session || session.expiresAt < Date.now()) return null;

    const user = this.data.users.find((u) => u.id === session.userId);
    if (!user) return null;

    const { passwordHash, passwordSalt, ...sanitized } = user;
    return sanitized;
  }

  public logout(token: string): void {
    this.data.sessions = this.data.sessions.filter((s) => s.token !== token);
    this.save();
  }

  public updatePassword(userId: string, currentPass: string, newPass: string): { success: boolean; error?: string } {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return { success: false, error: 'User not found' };

    if (!verifyPassword(currentPass, user.passwordSalt, user.passwordHash)) {
      return { success: false, error: 'Current password is incorrect' };
    }

    const salt = generateSalt();
    user.passwordSalt = salt;
    user.passwordHash = hashPassword(newPass, salt);
    this.save();
    return { success: true };
  }

  public updateProfile(
    userId: string,
    updates: {
      fullName?: string;
      businessName?: string;
      phone?: string;
      notificationsEnabled?: UserProfile['notificationsEnabled'];
    }
  ): Omit<UserProfile, 'passwordHash' | 'passwordSalt'> | null {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return null;

    if (updates.fullName) user.fullName = updates.fullName.trim();
    if (updates.businessName) user.businessName = updates.businessName.trim();
    if (updates.phone) user.phone = updates.phone.trim();
    if (updates.notificationsEnabled) user.notificationsEnabled = updates.notificationsEnabled;

    this.save();
    const { passwordHash, passwordSalt, ...sanitized } = user;
    return sanitized;
  }

  public upsertAdminUser(email: string, fullName: string = 'AVIO Operations Admin', password?: string): UserProfile {
    const cleanEmail = email.toLowerCase().trim();
    let existing = this.data.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      existing.role = 'admin';
      existing.fullName = fullName.trim() || existing.fullName;
      if (password) {
        const salt = generateSalt();
        existing.passwordSalt = salt;
        existing.passwordHash = hashPassword(password, salt);
      }
      this.save();
      return existing;
    }

    const salt = generateSalt();
    const hash = hashPassword(password || 'Admin2026!Secure', salt);
    const newAdmin: UserProfile = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email: cleanEmail,
      fullName: fullName.trim() || 'AVIO Operations Admin',
      businessName: 'AVIO CLOUD Operations',
      phone: '+27 (0) 11 000 0000',
      role: 'admin',
      avatarInitials: fullName
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'AC',
      notificationsEnabled: {
        projectMilestones: true,
        supportReplies: true,
        invoices: true,
        maintenanceNotices: true,
      },
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: new Date().toISOString(),
    };
    this.data.users.push(newAdmin);
    this.save();
    return newAdmin;
  }

  // --- Client Directory (Admin) ---

  public getAllClientsDirectory(query?: {
    search?: string;
    status?: string;
    hasBalance?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) {
    let clients = [...this.data.clients];

    // Compute live stats for each client
    const enriched = clients.map((c) => {
      // Find matching projects & websites using either clientRecord.id or clientRecord.userId
      const matchingIds = [c.id, c.userId].filter(Boolean) as string[];

      const clientProjects = this.data.projects.filter((p) => matchingIds.includes(p.clientId));
      const activeProjects = clientProjects.filter((p) => p.stage !== 'Completed');

      const clientWebsites = this.data.websites.filter((w) => matchingIds.includes(w.clientId));

      const clientInvoices = this.data.invoices.filter((i) => matchingIds.includes(i.clientId) && i.status !== 'Void');
      const outstandingBalanceCents = clientInvoices.reduce((sum, inv) => sum + (inv.remainingBalanceCents || 0), 0);

      const clientActivities = this.data.activities.filter((a) => matchingIds.includes(a.clientId));
      const lastActivity = clientActivities[0]?.timestamp || c.updatedAt || c.createdAt;

      return {
        ...c,
        activeProjectsCount: activeProjects.length,
        totalProjectsCount: clientProjects.length,
        managedWebsitesCount: clientWebsites.length,
        outstandingBalanceCents,
        outstandingBalanceRands: outstandingBalanceCents / 100,
        lastActivityDate: lastActivity,
      };
    });

    let filtered = enriched;

    // Search filter (name, business, email, phone)
    if (query?.search && query.search.trim()) {
      const q = query.search.toLowerCase().trim();
      filtered = filtered.filter(
        (c) =>
          c.businessName.toLowerCase().includes(q) ||
          c.contactName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          (c.phone && c.phone.toLowerCase().includes(q))
      );
    }

    // Status filter
    if (query?.status && query.status !== 'all') {
      filtered = filtered.filter((c) => c.status.toLowerCase() === query.status?.toLowerCase());
    }

    // Balance filter
    if (query?.hasBalance === 'with_balance') {
      filtered = filtered.filter((c) => c.outstandingBalanceCents > 0);
    } else if (query?.hasBalance === 'settled') {
      filtered = filtered.filter((c) => c.outstandingBalanceCents === 0);
    }

    // Sorting
    const sortBy = query?.sortBy || 'updatedAt';
    const sortOrder = query?.sortOrder === 'asc' ? 1 : -1;

    filtered.sort((a: any, b: any) => {
      if (sortBy === 'businessName') return a.businessName.localeCompare(b.businessName) * sortOrder;
      if (sortBy === 'contactName') return a.contactName.localeCompare(b.contactName) * sortOrder;
      if (sortBy === 'outstandingBalance') return (a.outstandingBalanceCents - b.outstandingBalanceCents) * sortOrder;
      if (sortBy === 'lastActivity') return (new Date(a.lastActivityDate).getTime() - new Date(b.lastActivityDate).getTime()) * sortOrder;
      return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * sortOrder;
    });

    const page = Math.max(1, query?.page || 1);
    const limit = Math.max(1, query?.limit || 15);
    const totalCount = filtered.length;
    const startIndex = (page - 1) * limit;
    const paginated = filtered.slice(startIndex, startIndex + limit);

    return {
      clients: paginated,
      totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit),
      metrics: {
        totalClients: this.data.clients.length,
        activeClients: this.data.clients.filter((c) => c.status === 'Active').length,
        leadClients: this.data.clients.filter((c) => c.status === 'Lead').length,
        totalOutstandingCents: enriched.reduce((sum, c) => sum + c.outstandingBalanceCents, 0),
      },
    };
  }

  public getClientByEmail(email: string): ClientRecord | undefined {
    const clean = email.toLowerCase().trim();
    return this.data.clients.find(
      (c) => c.email.toLowerCase().trim() === clean || c.billingEmail?.toLowerCase().trim() === clean
    );
  }

  public getClientByUserId(userId: string): ClientRecord | undefined {
    return this.data.clients.find((c) => c.userId === userId || c.id === userId);
  }

  public linkClientToUser(clientId: string, userId: string): boolean {
    const client = this.data.clients.find((c) => c.id === clientId);
    if (client) {
      client.userId = userId;
      client.updatedAt = new Date().toISOString();
      this.save();
      return true;
    }
    return false;
  }

  public getClientDetail(clientId: string) {
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (!client) return null;

    const matchingIds = [client.id, client.userId].filter(Boolean) as string[];

    const projects = this.data.projects.filter((p) => matchingIds.includes(p.clientId));
    const websites = this.data.websites.filter((w) => matchingIds.includes(w.clientId));
    const invoices = this.data.invoices.filter((i) => matchingIds.includes(i.clientId));
    const payments = this.data.payments.filter((p) => matchingIds.includes(p.clientId));
    const tickets = this.data.tickets.filter((t) => matchingIds.includes(t.clientId));
    const documents = this.data.documents.filter((d) => matchingIds.includes(d.clientId));
    const activities = this.data.activities.filter((a) => matchingIds.includes(a.clientId));

    const totalInvoicedCents = invoices
      .filter((i) => i.status !== 'Void')
      .reduce((sum, inv) => sum + (inv.totalAmountCents || 0), 0);

    const totalPaidCents = payments.reduce((sum, pay) => sum + (pay.amountCents || 0), 0);

    const outstandingBalanceCents = invoices
      .filter((i) => i.status !== 'Void' && i.status !== 'Paid')
      .reduce((sum, inv) => sum + (inv.remainingBalanceCents || 0), 0);

    return {
      client,
      projects,
      websites,
      invoices,
      payments,
      tickets,
      documents,
      activities,
      metrics: {
        totalInvoicedCents,
        totalPaidCents,
        outstandingBalanceCents,
        activeProjectsCount: projects.filter((p) => p.stage !== 'Completed').length,
        managedWebsitesCount: websites.length,
        openTicketsCount: tickets.filter((t) => t.status !== 'Completed').length,
      },
    };
  }

  public createClientRecord(
    data: {
      businessName: string;
      contactName: string;
      email: string;
      billingEmail?: string;
      phone: string;
      address?: string;
      vatNumber?: string;
      status?: 'Active' | 'Lead' | 'Suspended';
      internalNotes?: string;
    },
    adminUser: { id: string; fullName: string }
  ): { success: boolean; client?: ClientRecord; error?: string } {
    if (!data.businessName?.trim() || !data.contactName?.trim() || !data.email?.trim()) {
      return { success: false, error: 'Business name, primary contact name, and email are required.' };
    }

    const cleanEmail = data.email.toLowerCase().trim();
    const existing = this.data.clients.find((c) => c.email.toLowerCase() === cleanEmail);
    if (existing) {
      return { success: false, error: 'A client record with this email address already exists.' };
    }

    const now = new Date().toISOString();
    const clientId = `cli_${crypto.randomBytes(6).toString('hex')}`;

    const newClient: ClientRecord = {
      id: clientId,
      businessName: data.businessName.trim(),
      contactName: data.contactName.trim(),
      email: cleanEmail,
      billingEmail: data.billingEmail?.trim() || cleanEmail,
      phone: data.phone?.trim() || '',
      address: data.address?.trim() || '',
      vatNumber: data.vatNumber?.trim() || '',
      status: data.status || 'Active',
      portalStatus: 'Not Invited',
      internalNotes: data.internalNotes?.trim() || '',
      createdAt: now,
      updatedAt: now,
    };

    this.data.clients.unshift(newClient);

    // Audit log
    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'client',
      targetId: clientId,
      action: 'CLIENT_CREATED',
      description: `Created new client profile for ${newClient.businessName} (${newClient.contactName})`,
    });

    this.save();
    return { success: true, client: newClient };
  }

  public updateClientRecord(
    clientId: string,
    data: Partial<ClientRecord>,
    adminUser: { id: string; fullName: string }
  ): { success: boolean; client?: ClientRecord; error?: string } {
    const client = this.data.clients.find((c) => c.id === clientId);
    if (!client) return { success: false, error: 'Client not found.' };

    if (data.businessName) client.businessName = data.businessName.trim();
    if (data.contactName) client.contactName = data.contactName.trim();
    if (data.email) client.email = data.email.toLowerCase().trim();
    if (data.billingEmail !== undefined) client.billingEmail = data.billingEmail.trim();
    if (data.phone !== undefined) client.phone = data.phone.trim();
    if (data.address !== undefined) client.address = data.address.trim();
    if (data.vatNumber !== undefined) client.vatNumber = data.vatNumber.trim();
    if (data.status) client.status = data.status;
    if (data.internalNotes !== undefined) client.internalNotes = data.internalNotes.trim();

    client.updatedAt = new Date().toISOString();

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'client',
      targetId: clientId,
      action: 'CLIENT_UPDATED',
      description: `Updated profile details for ${client.businessName}`,
    });

    this.save();
    return { success: true, client };
  }

  public inviteClientToPortal(
    clientId: string,
    adminUser: { id: string; fullName: string }
  ): { success: boolean; inviteLink?: string; error?: string } {
    const client = this.data.clients.find((c) => c.id === clientId);
    if (!client) return { success: false, error: 'Client not found.' };

    const inviteToken = `inv_${crypto.randomBytes(16).toString('hex')}`;
    const now = new Date().toISOString();

    // Check if user account already exists, otherwise create linked client user
    let user = this.data.users.find((u) => u.email.toLowerCase() === client.email.toLowerCase());
    if (!user) {
      const salt = generateSalt();
      const tempHash = hashPassword(crypto.randomBytes(12).toString('hex'), salt);
      const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
      user = {
        id: userId,
        email: client.email,
        fullName: client.contactName,
        businessName: client.businessName,
        phone: client.phone,
        role: 'client',
        avatarInitials: client.contactName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2),
        notificationsEnabled: {
          projectMilestones: true,
          supportReplies: true,
          invoices: true,
          maintenanceNotices: true,
        },
        passwordHash: tempHash,
        passwordSalt: salt,
        createdAt: now,
      };
      this.data.users.push(user);
      client.userId = userId;
    }

    client.portalStatus = 'Invited';
    client.portalInviteToken = inviteToken;
    client.portalInviteSentAt = now;
    client.updatedAt = now;

    // Activity log for client
    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId: client.id,
      action: 'Portal Invitation Issued',
      description: `Access invitation sent to ${client.email}`,
      timestamp: now,
      type: 'project',
    });

    // Audit log
    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'client',
      targetId: client.id,
      action: 'PORTAL_INVITATION_SENT',
      description: `Dispatched client portal invitation link to ${client.email}`,
      metadata: { inviteToken },
    });

    this.save();
    return { success: true, inviteLink: `/login?invite_token=${inviteToken}` };
  }

  // --- Invoicing & Billing Workflows ---

  public getNextInvoiceNumber(): string {
    const currentYear = new Date().getFullYear();
    let maxSequence = 100;

    for (const inv of this.data.invoices) {
      const match = inv.invoiceNumber.match(/INV-(\d{4})-(\d+)/);
      if (match && parseInt(match[1], 10) === currentYear) {
        const seq = parseInt(match[2], 10);
        if (seq > maxSequence) maxSequence = seq;
      }
    }

    const nextSeq = String(maxSequence + 1).padStart(3, '0');
    return `INV-${currentYear}-${nextSeq}`;
  }

  public createInvoice(
    adminUser: { id: string; fullName: string },
    data: {
      clientId: string;
      invoiceNumber?: string;
      issueDate?: string;
      dueDate?: string;
      items: Array<{ description: string; quantity: number; unitPriceCents: number }>;
      vatRatePercent?: number;
      paymentTerms?: string;
      recipientEmail?: string;
      notes?: string;
      internalNotes?: string;
      status?: 'Draft' | 'Sent';
    }
  ): { success: boolean; invoice?: ClientInvoice; error?: string } {
    const client = this.data.clients.find((c) => c.id === data.clientId || c.userId === data.clientId);
    if (!client) {
      return { success: false, error: 'Client record not found.' };
    }

    if (!data.items || data.items.length === 0) {
      return { success: false, error: 'At least one line item is required.' };
    }

    const invoiceNumber = data.invoiceNumber?.trim() || this.getNextInvoiceNumber();

    // Check duplicate invoice number
    if (this.data.invoices.some((i) => i.invoiceNumber === invoiceNumber)) {
      return { success: false, error: `Invoice number ${invoiceNumber} is already in use.` };
    }

    // Exact decimal-safe arithmetic using integer cents
    const lineItems: InvoiceLineItem[] = data.items.map((it, idx) => {
      const qty = Math.max(1, Math.round(it.quantity || 1));
      const unitCents = Math.round(it.unitPriceCents || 0);
      const itemTotalCents = qty * unitCents;
      return {
        id: `item_${Date.now()}_${idx}`,
        description: it.description.trim(),
        quantity: qty,
        unitPriceCents: unitCents,
        totalCents: itemTotalCents,
        unitPrice: unitCents / 100,
        total: itemTotalCents / 100,
      };
    });

    const subtotalCents = lineItems.reduce((sum, it) => sum + it.totalCents, 0);
    const vatRate = data.vatRatePercent ?? 15;
    const vatAmountCents = Math.round((subtotalCents * vatRate) / 100);
    const totalAmountCents = subtotalCents + vatAmountCents;

    const now = new Date().toISOString();
    const today = now.split('T')[0];
    const defaultDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const initialStatus = data.status || 'Draft';

    const newInvoice: ClientInvoice = {
      id: `inv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      clientId: client.id,
      clientBusiness: client.businessName,
      clientContact: client.contactName,
      recipientEmail: data.recipientEmail?.trim() || client.billingEmail || client.email,
      invoiceNumber,
      issueDate: data.issueDate || today,
      dueDate: data.dueDate || defaultDueDate,
      currency: 'ZAR',
      items: lineItems,
      subtotalCents,
      vatRatePercent: vatRate,
      vatAmountCents,
      totalAmountCents,
      amountPaidCents: 0,
      remainingBalanceCents: totalAmountCents,
      status: initialStatus,
      paymentTerms: data.paymentTerms || 'Net 15 Days',
      bankingDetails: {
        ...DEFAULT_BANKING_DETAILS,
        paymentReference: invoiceNumber,
      },
      sentAt: initialStatus === 'Sent' ? now : undefined,
      sentBy: initialStatus === 'Sent' ? adminUser.fullName : undefined,
      notes: data.notes?.trim() || 'Payment due strictly within stated terms via direct EFT.',
      internalNotes: data.internalNotes?.trim() || '',
      createdAt: now,
      updatedAt: now,
      // Legacy compatibility:
      subtotal: subtotalCents / 100,
      vatAmount: vatAmountCents / 100,
      totalAmount: totalAmountCents / 100,
    };

    this.data.invoices.unshift(newInvoice);

    // If sent immediately, notify client
    if (initialStatus === 'Sent') {
      this.dispatchInvoiceDelivery(newInvoice, adminUser);
    }

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'invoice',
      targetId: newInvoice.id,
      action: initialStatus === 'Sent' ? 'INVOICE_CREATED_AND_SENT' : 'INVOICE_CREATED_DRAFT',
      description: `Created ${initialStatus} invoice ${invoiceNumber} for ${client.businessName} (R ${(totalAmountCents / 100).toLocaleString()})`,
    });

    this.save();
    return { success: true, invoice: newInvoice };
  }

  public sendInvoice(
    invoiceId: string,
    adminUser: { id: string; fullName: string },
    recipientEmail?: string
  ): { success: boolean; invoice?: ClientInvoice; error?: string } {
    const invoice = this.data.invoices.find((i) => i.id === invoiceId);
    if (!invoice) return { success: false, error: 'Invoice not found.' };

    if (invoice.status === 'Void') {
      return { success: false, error: 'Cannot send a voided invoice.' };
    }

    const now = new Date().toISOString();
    if (recipientEmail) {
      invoice.recipientEmail = recipientEmail.trim();
    }

    if (invoice.status === 'Draft') {
      invoice.status = 'Sent';
    }
    invoice.sentAt = now;
    invoice.sentBy = adminUser.fullName;
    invoice.updatedAt = now;

    this.dispatchInvoiceDelivery(invoice, adminUser);

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'invoice',
      targetId: invoice.id,
      action: 'INVOICE_SENT',
      description: `Dispatched invoice ${invoice.invoiceNumber} to ${invoice.recipientEmail} (Amount: R ${(invoice.totalAmountCents / 100).toLocaleString()})`,
    });

    this.save();
    return { success: true, invoice };
  }

  private dispatchInvoiceDelivery(invoice: ClientInvoice, adminUser: { id: string; fullName: string }) {
    const now = new Date().toISOString();

    // 1. Notification for client portal
    this.data.notifications.unshift({
      id: `notif_${Date.now()}`,
      clientId: invoice.clientId,
      title: `New Invoice Issued: ${invoice.invoiceNumber}`,
      message: `Invoice ${invoice.invoiceNumber} for R ${(invoice.totalAmountCents / 100).toLocaleString()} is ready for settlement. Due date: ${invoice.dueDate}.`,
      type: 'info',
      link: '/portal/billing',
      read: false,
      createdAt: now,
    });

    // 2. Activity entry
    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId: invoice.clientId,
      action: 'Invoice Issued',
      description: `Invoice #${invoice.invoiceNumber} dispatched for R ${(invoice.totalAmountCents / 100).toLocaleString()}`,
      timestamp: now,
      type: 'invoice',
    });
  }

  public voidInvoice(
    invoiceId: string,
    adminUser: { id: string; fullName: string },
    reason?: string
  ): { success: boolean; invoice?: ClientInvoice; error?: string } {
    const invoice = this.data.invoices.find((i) => i.id === invoiceId);
    if (!invoice) return { success: false, error: 'Invoice not found.' };

    if (invoice.amountPaidCents > 0) {
      return { success: false, error: 'Cannot void an invoice with recorded payments. Reverse payments first.' };
    }

    invoice.status = 'Void';
    invoice.remainingBalanceCents = 0;
    invoice.internalNotes = (invoice.internalNotes ? invoice.internalNotes + '\n' : '') + `Voided by ${adminUser.fullName}: ${reason || 'Administrative cancellation'}`;
    invoice.updatedAt = new Date().toISOString();

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'invoice',
      targetId: invoice.id,
      action: 'INVOICE_VOIDED',
      description: `Voided invoice ${invoice.invoiceNumber}. Reason: ${reason || 'Administrative cancellation'}`,
    });

    this.save();
    return { success: true, invoice };
  }

  // --- Manual EFT Payment Reconciliation ---

  public recordEftPayment(
    adminUser: { id: string; fullName: string },
    data: {
      invoiceId: string;
      amountCents: number;
      bankReference: string;
      receivedDate?: string;
      notes?: string;
    }
  ): { success: boolean; payment?: PaymentRecord; invoice?: ClientInvoice; error?: string } {
    const invoice = this.data.invoices.find((i) => i.id === data.invoiceId);
    if (!invoice) return { success: false, error: 'Invoice not found.' };

    if (invoice.status === 'Void') {
      return { success: false, error: 'Cannot record payments against a voided invoice.' };
    }

    if (invoice.remainingBalanceCents <= 0) {
      return { success: false, error: 'This invoice has already been fully settled.' };
    }

    const paymentAmountCents = Math.round(data.amountCents);
    if (paymentAmountCents <= 0) {
      return { success: false, error: 'Payment amount must be greater than zero.' };
    }

    if (paymentAmountCents > invoice.remainingBalanceCents) {
      return {
        success: false,
        error: `Payment amount (R ${(paymentAmountCents / 100).toFixed(2)}) exceeds remaining invoice balance (R ${(invoice.remainingBalanceCents / 100).toFixed(2)}).`,
      };
    }

    if (!data.bankReference?.trim()) {
      return { success: false, error: 'Bank statement transaction reference is mandatory for reconciliation audit.' };
    }

    const previousBalanceCents = invoice.remainingBalanceCents;
    const newRemainingBalanceCents = previousBalanceCents - paymentAmountCents;
    const newAmountPaidCents = invoice.amountPaidCents + paymentAmountCents;

    const now = new Date().toISOString();
    const receiptSeq = this.data.payments.length + 1;
    const currentYear = new Date().getFullYear();
    const receiptNumber = `RCT-${currentYear}-${String(receiptSeq).padStart(3, '0')}`;

    const paymentRecord: PaymentRecord = {
      id: `pay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      receiptNumber,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      clientId: invoice.clientId,
      clientBusiness: invoice.clientBusiness,
      amountCents: paymentAmountCents,
      currency: 'ZAR',
      paymentMethod: 'EFT',
      bankReference: data.bankReference.trim(),
      status: 'Completed',
      notes: data.notes?.trim() || 'Direct EFT payment reconciled with FNB bank statement.',
      recordedBy: adminUser.fullName,
      recordedAt: data.receivedDate ? `${data.receivedDate}T12:00:00Z` : now,
      previousBalanceCents,
      newBalanceCents: newRemainingBalanceCents,
    };

    // Update invoice atomically
    invoice.amountPaidCents = newAmountPaidCents;
    invoice.remainingBalanceCents = newRemainingBalanceCents;
    if (newRemainingBalanceCents === 0) {
      invoice.status = 'Paid';
      invoice.paidAt = now;
      invoice.paymentMethod = `EFT Transfer (${data.bankReference.trim()})`;
    } else {
      invoice.status = 'Partially Paid';
    }
    invoice.updatedAt = now;

    this.data.payments.unshift(paymentRecord);

    // Add generated receipt to client documents
    this.data.documents.unshift({
      id: `doc_${receiptNumber}`,
      clientId: invoice.clientId,
      title: `Official Receipt: ${receiptNumber} (${invoice.invoiceNumber})`,
      type: 'Receipt',
      fileFormat: 'PDF',
      fileSize: '180 KB',
      uploadDate: now.split('T')[0],
      downloadUrl: `#receipt-${receiptNumber}`,
    });

    // Notify client
    this.data.notifications.unshift({
      id: `notif_${Date.now()}`,
      clientId: invoice.clientId,
      title: `Payment Reconciled: ${receiptNumber}`,
      message: `Your payment of R ${(paymentAmountCents / 100).toLocaleString()} for ${invoice.invoiceNumber} has cleared. Remaining balance: R ${(newRemainingBalanceCents / 100).toLocaleString()}.`,
      type: 'success',
      link: '/portal/billing',
      read: false,
      createdAt: now,
    });

    // Client Activity
    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId: invoice.clientId,
      action: 'Payment Reconciled',
      description: `Reconciled EFT payment of R ${(paymentAmountCents / 100).toLocaleString()} against invoice #${invoice.invoiceNumber}`,
      timestamp: now,
      type: 'payment',
    });

    // Full Audit Log Entry
    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'payment',
      targetId: paymentRecord.id,
      action: 'EFT_PAYMENT_RECONCILED',
      description: `Reconciled EFT payment of R ${(paymentAmountCents / 100).toLocaleString()} for ${invoice.invoiceNumber} (Ref: ${data.bankReference.trim()})`,
      metadata: {
        receiptNumber,
        invoiceNumber: invoice.invoiceNumber,
        amountCents: paymentAmountCents,
        previousBalanceCents,
        newBalanceCents: newRemainingBalanceCents,
      },
    });

    this.save();
    return { success: true, payment: paymentRecord, invoice };
  }

  // --- Payment Gateway Webhook Reconciliation ---

  public processGatewayPayment(data: {
    provider: string;
    eventId: string;
    invoiceId: string;
    amountCents: number;
    transactionId: string;
    customerEmail?: string;
  }): { success: boolean; payment?: PaymentRecord; duplicate?: boolean; error?: string } {
    // 1. Idempotency Check on Webhook Event
    const existingWebhook = this.data.webhookLogs.find(
      (w) => w.provider === data.provider && w.eventId === data.eventId && w.status === 'processed'
    );
    if (existingWebhook) {
      return { success: true, duplicate: true };
    }

    // 2. Transaction ID Idempotency & Collision Validation
    if (data.transactionId) {
      const existingTxnPayment = this.data.payments.find(
        (p) => p.gatewayTransactionId === data.transactionId && p.gatewayProvider?.toLowerCase() === (data.provider || '').toLowerCase()
      );
      if (existingTxnPayment) {
        if (existingTxnPayment.invoiceId !== data.invoiceId || existingTxnPayment.amountCents !== data.amountCents) {
          return { success: false, error: 'Idempotency conflict: transaction ID already recorded with differing invoice or amount' };
        }
        return { success: true, payment: existingTxnPayment, duplicate: true };
      }
    }

    const invoice = this.data.invoices.find((i) => i.id === data.invoiceId);
    if (!invoice) {
      this.data.webhookLogs.unshift({
        id: `wh_${Date.now()}`,
        provider: data.provider,
        eventId: data.eventId,
        receivedAt: new Date().toISOString(),
        status: 'failed',
        error: `Invoice ${data.invoiceId} not found`,
      });
      this.save();
      return { success: false, error: 'Invoice not found' };
    }

    if (invoice.status === 'Void') {
      return { success: false, error: 'Cannot pay voided invoice' };
    }

    if (invoice.remainingBalanceCents <= 0) {
      return { success: false, error: 'Invoice is already settled in full' };
    }

    if (data.amountCents <= 0) {
      return { success: false, error: 'Payment amount must be greater than zero cents' };
    }

    if (data.amountCents > invoice.remainingBalanceCents) {
      return {
        success: false,
        error: `Payment amount of ${data.amountCents} cents exceeds remaining balance of ${invoice.remainingBalanceCents} cents`,
      };
    }

    const paymentAmountCents = Math.round(data.amountCents);
    const previousBalanceCents = invoice.remainingBalanceCents;
    const newRemainingBalanceCents = Math.max(0, previousBalanceCents - paymentAmountCents);
    const newAmountPaidCents = invoice.amountPaidCents + paymentAmountCents;

    const now = new Date().toISOString();
    const receiptSeq = this.data.payments.length + 1;
    const currentYear = new Date().getFullYear();
    const receiptNumber = `RCT-${currentYear}-${String(receiptSeq).padStart(3, '0')}`;

    const paymentRecord: PaymentRecord = {
      id: `pay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      receiptNumber,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      clientId: invoice.clientId,
      clientBusiness: invoice.clientBusiness,
      amountCents: paymentAmountCents,
      currency: 'ZAR',
      paymentMethod: 'Online Gateway',
      gatewayProvider: 'Standard',
      gatewayTransactionId: data.transactionId,
      status: 'Completed',
      notes: `Automated instant gateway reconciliation (Txn: ${data.transactionId}).`,
      recordedBy: 'Gateway Webhook',
      recordedAt: now,
      previousBalanceCents,
      newBalanceCents: newRemainingBalanceCents,
    };

    // Update invoice atomically
    invoice.amountPaidCents = newAmountPaidCents;
    invoice.remainingBalanceCents = newRemainingBalanceCents;
    if (newRemainingBalanceCents === 0) {
      invoice.status = 'Paid';
      invoice.paidAt = now;
      invoice.paymentMethod = `Online Gateway (${data.transactionId})`;
    } else {
      invoice.status = 'Partially Paid';
    }
    invoice.updatedAt = now;

    this.data.payments.unshift(paymentRecord);

    // Record webhook log for idempotency
    this.data.webhookLogs.unshift({
      id: `wh_${Date.now()}`,
      provider: data.provider,
      eventId: data.eventId,
      receivedAt: now,
      status: 'processed',
      invoiceId: invoice.id,
      amountCents: paymentAmountCents,
    });

    // Notify client
    this.data.notifications.unshift({
      id: `notif_${Date.now()}`,
      clientId: invoice.clientId,
      title: `Online Payment Confirmed: ${invoice.invoiceNumber}`,
      message: `Your payment of R ${(paymentAmountCents / 100).toLocaleString()} has processed successfully. Receipt: ${receiptNumber}.`,
      type: 'success',
      link: '/portal/billing',
      read: false,
      createdAt: now,
    });

    // Audit Log
    this.addAuditLog({
      actorId: 'system_gateway',
      actorName: 'Gateway Webhook',
      actorRole: 'system',
      targetType: 'payment',
      targetId: paymentRecord.id,
      action: 'GATEWAY_PAYMENT_RECONCILED',
      description: `Automated online payment of R ${(paymentAmountCents / 100).toLocaleString()} reconciled for ${invoice.invoiceNumber} (Txn: ${data.transactionId})`,
      metadata: { receiptNumber, eventId: data.eventId },
    });

    this.save();
    return { success: true, payment: paymentRecord };
  }

  // --- Audit Log Management ---

  public addAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
    this.data.auditLogs.unshift({
      id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
  }

  public getAuditLogs(query?: { clientId?: string; targetType?: string; limit?: number }): AuditLogEntry[] {
    let logs = [...this.data.auditLogs];
    if (query?.targetType) {
      logs = logs.filter((l) => l.targetType === query.targetType);
    }
    if (query?.clientId) {
      logs = logs.filter((l) => l.targetId === query.clientId || l.metadata?.clientId === query.clientId);
    }
    return logs.slice(0, query?.limit || 50);
  }

  // --- Inquiries & Receipts ---

  public getAllPayments(): PaymentRecord[] {
    return this.data.payments;
  }

  public getReceiptById(receiptId: string): { payment?: PaymentRecord; invoice?: ClientInvoice; client?: ClientRecord } | null {
    const payment = this.data.payments.find((p) => p.receiptNumber === receiptId || p.id === receiptId);
    if (!payment) return null;

    const invoice = this.data.invoices.find((i) => i.id === payment.invoiceId);
    const client = this.data.clients.find((c) => c.id === payment.clientId || c.userId === payment.clientId);

    return { payment, invoice, client };
  }

  public getBillingSummary() {
    const invoices = this.data.invoices.filter((i) => i.status !== 'Void');
    const totalInvoicedCents = invoices.reduce((sum, i) => sum + (i.totalAmountCents || 0), 0);
    const totalCollectedCents = this.data.payments.reduce((sum, p) => sum + (p.amountCents || 0), 0);
    const totalOutstandingCents = invoices.reduce((sum, i) => sum + (i.remainingBalanceCents || 0), 0);

    const now = new Date().toISOString().split('T')[0];
    const overdueInvoices = invoices.filter((i) => i.remainingBalanceCents > 0 && i.dueDate < now);
    const overdueTotalCents = overdueInvoices.reduce((sum, i) => sum + (i.remainingBalanceCents || 0), 0);

    const eftPayments = this.data.payments.filter((p) => p.paymentMethod === 'EFT');
    const gatewayPayments = this.data.payments.filter((p) => p.paymentMethod === 'Online Gateway');

    return {
      totalInvoicedCents,
      totalCollectedCents,
      totalOutstandingCents,
      overdueTotalCents,
      totalInvoicedRands: totalInvoicedCents / 100,
      totalCollectedRands: totalCollectedCents / 100,
      totalOutstandingRands: totalOutstandingCents / 100,
      overdueTotalRands: overdueTotalCents / 100,
      counts: {
        totalInvoices: invoices.length,
        paidInvoices: invoices.filter((i) => i.status === 'Paid').length,
        partiallyPaidInvoices: invoices.filter((i) => i.status === 'Partially Paid').length,
        sentInvoices: invoices.filter((i) => i.status === 'Sent').length,
        draftInvoices: invoices.filter((i) => i.status === 'Draft').length,
        overdueInvoices: overdueInvoices.length,
        eftPaymentsCount: eftPayments.length,
        gatewayPaymentsCount: gatewayPayments.length,
      },
    };
  }

  // --- Deliverables, Tickets, Websites (Original Compatibility) ---

  public getProjects(clientId: string): ClientProject[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    return this.data.projects.filter((p) => matchingIds.includes(p.clientId));
  }

  public getProject(clientId: string, projectId: string): ClientProject | null {
    const projects = this.getProjects(clientId);
    return projects.find((p) => p.id === projectId) || null;
  }

  public approveDeliverable(clientId: string, projectId: string, deliverableId: string): { success: boolean; deliverable?: ProjectDeliverable; error?: string } {
    const project = this.getProject(clientId, projectId);
    if (!project) return { success: false, error: 'Project not found' };

    const del = project.deliverables.find((d) => d.id === deliverableId);
    if (!del) return { success: false, error: 'Deliverable not found' };

    del.status = 'approved';
    del.approvedAt = new Date().toISOString();

    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId,
      action: 'Deliverable Approved',
      description: `Client approved deliverable: ${del.title}`,
      timestamp: new Date().toISOString(),
      type: 'project',
    });

    this.save();
    return { success: true, deliverable: del };
  }

  public submitDeliverableFeedback(clientId: string, projectId: string, deliverableId: string, feedback: string): { success: boolean; deliverable?: ProjectDeliverable; error?: string } {
    const project = this.getProject(clientId, projectId);
    if (!project) return { success: false, error: 'Project not found' };

    const del = project.deliverables.find((d) => d.id === deliverableId);
    if (!del) return { success: false, error: 'Deliverable not found' };

    del.status = 'revisions_requested';
    del.feedback = feedback.trim();

    project.updates.unshift({
      id: `upd_${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      stage: project.stage,
      title: `Client Requested Revision on ${del.title}`,
      description: feedback.trim(),
      author: 'Client Feedback',
    });

    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId,
      action: 'Feedback Submitted',
      description: `Feedback provided for: ${del.title}`,
      timestamp: new Date().toISOString(),
      type: 'project',
    });

    this.save();
    return { success: true, deliverable: del };
  }

  public getTickets(clientId: string): SupportTicket[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    return this.data.tickets.filter((t) => matchingIds.includes(t.clientId));
  }

  public getTicket(clientId: string, ticketId: string): SupportTicket | null {
    const tickets = this.getTickets(clientId);
    return tickets.find((t) => t.id === ticketId) || null;
  }

  public createTicket(clientId: string, clientName: string, data: { category: SupportTicket['category']; priority: SupportTicket['priority']; subject: string; description: string }): SupportTicket {
    const ticketId = `tkt_${Date.now()}`;
    const ticketNumber = `AC-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();

    const newTicket: SupportTicket = {
      id: ticketId,
      clientId,
      ticketNumber,
      category: data.category,
      priority: data.priority,
      status: 'Submitted',
      subject: data.subject.trim(),
      description: data.description.trim(),
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: `msg_${Date.now()}`,
          senderId: clientId,
          senderName: clientName,
          senderRole: 'client',
          message: data.description.trim(),
          timestamp: now,
        },
      ],
    };

    this.data.tickets.unshift(newTicket);

    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId,
      action: 'Support Ticket Created',
      description: `Created ticket #${ticketNumber}: ${data.subject.trim()}`,
      timestamp: now,
      type: 'ticket',
    });

    this.save();
    return newTicket;
  }

  public addTicketReply(clientId: string, clientName: string, ticketId: string, message: string): { success: boolean; ticket?: SupportTicket; error?: string } {
    const ticket = this.getTicket(clientId, ticketId);
    if (!ticket) return { success: false, error: 'Ticket not found' };

    const now = new Date().toISOString();
    ticket.messages.push({
      id: `msg_${Date.now()}`,
      senderId: clientId,
      senderName: clientName,
      senderRole: 'client',
      message: message.trim(),
      timestamp: now,
    });

    ticket.status = 'In Progress';
    ticket.updatedAt = now;

    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId,
      action: 'Ticket Reply Sent',
      description: `Replied to ticket #${ticket.ticketNumber}`,
      timestamp: now,
      type: 'ticket',
    });

    this.save();
    return { success: true, ticket };
  }

  public getWebsites(clientId: string): ClientWebsite[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    return this.data.websites.filter((w) => matchingIds.includes(w.clientId));
  }

  public getInvoices(clientId: string): ClientInvoice[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    // Return non-voided invoices for client view
    return this.data.invoices.filter((i) => matchingIds.includes(i.clientId) && i.status !== 'Void');
  }

  public getInvoice(clientId: string, invoiceId: string): ClientInvoice | null {
    const invoices = this.getInvoices(clientId);
    return invoices.find((i) => i.id === invoiceId) || null;
  }

  public getDocuments(clientId: string): ClientDocument[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    return this.data.documents.filter((d) => matchingIds.includes(d.clientId));
  }

  public getNotifications(clientId: string): ClientNotification[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    return this.data.notifications.filter((n) => matchingIds.includes(n.clientId));
  }

  public markNotificationAsRead(clientId: string, notificationId: string): void {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    const notif = this.data.notifications.find((n) => matchingIds.includes(n.clientId) && n.id === notificationId);
    if (notif) {
      notif.read = true;
      this.save();
    }
  }

  public getActivities(clientId: string): ClientActivity[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    return this.data.activities.filter((a) => matchingIds.includes(a.clientId)).slice(0, 20);
  }

  // --- Admin General Operations ---

  public getUserById(id: string): Omit<UserProfile, 'passwordHash' | 'passwordSalt'> | null {
    const user = this.data.users.find((u) => u.id === id);
    if (!user) return null;
    const { passwordHash, passwordSalt, ...sanitized } = user;
    return sanitized;
  }

  public getAllClients(): Array<Omit<UserProfile, 'passwordHash' | 'passwordSalt'>> {
    return this.data.users
      .filter((u) => u.role === 'client')
      .map(({ passwordHash, passwordSalt, ...sanitized }) => sanitized);
  }

  public getAllProjects(): Array<ClientProject & { clientBusiness?: string; clientEmail?: string }> {
    return this.data.projects.map((p) => {
      const client = this.data.clients.find((c) => c.id === p.clientId || c.userId === p.clientId) || this.getUserById(p.clientId);
      return {
        ...p,
        clientBusiness: client?.businessName,
        clientEmail: client?.email,
      };
    });
  }

  public getAllTickets(): Array<SupportTicket & { clientBusiness?: string; clientEmail?: string }> {
    return this.data.tickets.map((t) => {
      const client = this.data.clients.find((c) => c.id === t.clientId || c.userId === t.clientId) || this.getUserById(t.clientId);
      return {
        ...t,
        clientBusiness: client?.businessName,
        clientEmail: client?.email,
      };
    });
  }

  public getAllWebsites(): Array<ClientWebsite & { clientBusiness?: string }> {
    return this.data.websites.map((w) => {
      const client = this.data.clients.find((c) => c.id === w.clientId || c.userId === w.clientId) || this.getUserById(w.clientId);
      return {
        ...w,
        clientBusiness: client?.businessName,
      };
    });
  }

  public getAllInvoices(): Array<ClientInvoice & { clientBusiness?: string }> {
    return this.data.invoices.map((i) => {
      const client = this.data.clients.find((c) => c.id === i.clientId || c.userId === i.clientId) || this.getUserById(i.clientId);
      return {
        ...i,
        clientBusiness: i.clientBusiness || client?.businessName || '',
      };
    });
  }

  public adminReplyTicket(ticketId: string, adminName: string, message: string): { success: boolean; ticket?: SupportTicket; error?: string } {
    const ticket = this.data.tickets.find((t) => t.id === ticketId);
    if (!ticket) return { success: false, error: 'Ticket not found' };

    const now = new Date().toISOString();
    ticket.messages.push({
      id: `msg_${Date.now()}`,
      senderId: 'usr_admin',
      senderName: adminName,
      senderRole: 'support',
      message: message.trim(),
      timestamp: now,
    });

    ticket.status = 'Waiting for Client';
    ticket.updatedAt = now;

    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId: ticket.clientId,
      action: 'Engineer Replied',
      description: `AVIO Support replied to ticket #${ticket.ticketNumber}`,
      timestamp: now,
      type: 'ticket',
    });

    this.save();
    return { success: true, ticket };
  }

  public getAdminOverview() {
    const clients = this.data.clients;
    const projects = this.data.projects;
    const tickets = this.data.tickets;
    const invoices = this.data.invoices.filter((i) => i.status !== 'Void');
    const websites = this.data.websites;

    const activeClientsCount = clients.filter((c) => c.status === 'Active').length;
    const activeProjects = projects.filter((p) => p.stage !== 'Completed');
    const pendingTickets = tickets.filter((t) => t.status !== 'Completed');
    const urgentTickets = pendingTickets.filter((t) => t.priority === 'High' || t.priority === 'Urgent');
    const outstandingInvoices = invoices.filter((i) => i.remainingBalanceCents > 0);
    const outstandingTotalCents = outstandingInvoices.reduce((sum, i) => sum + i.remainingBalanceCents, 0);

    const tasksDueSoon: Array<{
      projectId: string;
      projectTitle: string;
      milestoneId: string;
      milestoneTitle: string;
      dueDate: string;
      status: string;
    }> = [];

    projects.forEach((proj) => {
      proj.milestones.forEach((ms) => {
        if (ms.status === 'in_progress' || ms.status === 'upcoming') {
          tasksDueSoon.push({
            projectId: proj.id,
            projectTitle: proj.title,
            milestoneId: ms.id,
            milestoneTitle: ms.title,
            dueDate: ms.dueDate,
            status: ms.status,
          });
        }
      });
    });

    const upcomingRenewals = websites.map((w) => {
      const client = this.data.clients.find((c) => c.id === w.clientId || c.userId === w.clientId);
      return {
        id: w.id,
        domain: w.domain,
        renewalDate: w.nextRenewalDate,
        clientName: client?.businessName || 'Client',
        hostingPlan: w.hostingPlan,
      };
    });

    return {
      metrics: {
        activeClientsCount,
        activeProjectsCount: activeProjects.length,
        pendingTicketsCount: pendingTickets.length,
        urgentTicketsCount: urgentTickets.length,
        tasksDueSoonCount: tasksDueSoon.length,
        outstandingInvoiceTotal: outstandingTotalCents / 100,
        outstandingInvoiceTotalCents: outstandingTotalCents,
        outstandingInvoiceCount: outstandingInvoices.length,
        managedWebsitesCount: websites.length,
      },
      recentProjects: this.getAllProjects().slice(0, 5),
      latestTickets: this.getAllTickets().slice(0, 5),
      tasksDueSoon: tasksDueSoon.slice(0, 6),
      upcomingRenewals: upcomingRenewals.slice(0, 4),
      recentActivity: this.data.activities.slice(0, 10),
    };
  }

  // --- Management Leads & Onboarding Workflows ---

  public createManagementLead(data: {
    fullName: string;
    email: string;
    phone: string;
    businessName?: string;
    requestedService: string;
    websiteUrl?: string;
    requirements: string;
    preferredContactMethod?: string;
    sourcePage?: string;
    leadType?: 'management' | 'design' | 'project';
  }): { success: boolean; lead?: ManagementLead; error?: string } {
    if (!data.fullName?.trim() || !data.email?.trim() || !data.phone?.trim() || !data.requestedService?.trim() || !data.requirements?.trim()) {
      return { success: false, error: 'Full name, email address, phone/WhatsApp, service, and requirements are mandatory.' };
    }

    const cleanEmail = data.email.toLowerCase().trim();
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    const now = new Date().toISOString();
    const leadId = `lead_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const newLead: ManagementLead = {
      id: leadId,
      fullName: data.fullName.trim(),
      email: cleanEmail,
      normalizedEmail: cleanEmail,
      phone: data.phone.trim(),
      businessName: data.businessName?.trim() || undefined,
      requestedService: data.requestedService.trim(),
      websiteUrl: data.websiteUrl?.trim() || undefined,
      requirements: data.requirements.trim(),
      preferredContactMethod: data.preferredContactMethod || 'Email',
      status: 'new',
      sourcePage: data.sourcePage || '/managed-hosting',
      leadType: data.leadType || 'management',
      internalNotes: '',
      agreementStatus: 'none',
      paymentStatus: 'none',
      createdAt: now,
      updatedAt: now,
    };

    this.data.managementLeads.unshift(newLead);

    this.addAuditLog({
      actorId: 'public_visitor',
      actorName: newLead.fullName,
      actorRole: 'client',
      targetType: 'lead' as any,
      targetId: newLead.id,
      action: 'MANAGEMENT_LEAD_SUBMITTED',
      description: `New Management inquiry submitted by ${newLead.fullName} for ${newLead.requestedService}`,
      metadata: { requestedService: newLead.requestedService, businessName: newLead.businessName },
    });

    this.save();
    return { success: true, lead: newLead };
  }

  public createDesignLead(data: {
    fullName: string;
    email: string;
    phone: string;
    businessName?: string;
    requestedService: string;
    websiteUrl?: string;
    requirements: string;
    preferredContactMethod?: string;
    sourcePage?: string;
  }): { success: boolean; lead?: ManagementLead; error?: string } {
    if (!data.fullName?.trim() || !data.email?.trim() || !data.phone?.trim() || !data.requestedService?.trim() || !data.requirements?.trim()) {
      return { success: false, error: 'Full name, email address, phone/WhatsApp number, service, and project description are required.' };
    }

    const cleanEmail = data.email.toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Please provide a valid email address.' };
    }

    // De-duplication check: if identical lead submitted in past 60s, return existing lead
    const oneMinuteAgo = Date.now() - 60 * 1000;
    const existing = this.data.managementLeads.find(
      (l) =>
        l.normalizedEmail === cleanEmail &&
        l.requestedService === data.requestedService.trim() &&
        new Date(l.createdAt).getTime() > oneMinuteAgo
    );
    if (existing) {
      return { success: true, lead: existing };
    }

    const now = new Date().toISOString();
    const leadId = `lead_design_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const newLead: ManagementLead = {
      id: leadId,
      fullName: data.fullName.trim(),
      email: cleanEmail,
      normalizedEmail: cleanEmail,
      phone: data.phone.trim(),
      businessName: data.businessName?.trim() || undefined,
      requestedService: data.requestedService.trim(),
      websiteUrl: data.websiteUrl?.trim() || undefined,
      requirements: data.requirements.trim(),
      preferredContactMethod: data.preferredContactMethod || 'Email',
      status: 'new',
      sourcePage: data.sourcePage || '/website-design',
      leadType: 'design',
      internalNotes: 'Design Services inquiry submitted from /website-design',
      agreementStatus: 'none',
      paymentStatus: 'none',
      createdAt: now,
      updatedAt: now,
    };

    this.data.managementLeads.unshift(newLead);

    this.addAuditLog({
      actorId: 'public_visitor',
      actorName: newLead.fullName,
      actorRole: 'client',
      targetType: 'lead' as any,
      targetId: newLead.id,
      action: 'DESIGN_LEAD_SUBMITTED',
      description: `New Design inquiry submitted by ${newLead.fullName} for ${newLead.requestedService}`,
      metadata: { requestedService: newLead.requestedService, businessName: newLead.businessName, sourcePage: newLead.sourcePage },
    });

    this.save();
    return { success: true, lead: newLead };
  }

  public createGeneralEnquiry(data: {
    fullName: string;
    email: string;
    phone?: string;
    enquiryType: string;
    message: string;
    sourcePage?: string;
  }): { success: boolean; lead?: ManagementLead; error?: string } {
    if (!data.fullName?.trim() || !data.email?.trim() || !data.enquiryType?.trim() || !data.message?.trim()) {
      return { success: false, error: 'Full name, email address, enquiry type, and message are required.' };
    }

    const cleanEmail = data.email.toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Please provide a valid email address.' };
    }

    const now = new Date().toISOString();
    const leadId = `lead_contact_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const newLead: ManagementLead = {
      id: leadId,
      fullName: data.fullName.trim(),
      email: cleanEmail,
      normalizedEmail: cleanEmail,
      phone: data.phone?.trim() || '',
      requestedService: data.enquiryType.trim(),
      requirements: data.message.trim(),
      preferredContactMethod: 'Email',
      status: 'new',
      sourcePage: data.sourcePage || '/contact',
      leadType: 'general',
      internalNotes: `General enquiry: ${data.enquiryType.trim()} submitted from /contact`,
      agreementStatus: 'none',
      paymentStatus: 'none',
      createdAt: now,
      updatedAt: now,
    };

    this.data.managementLeads.unshift(newLead);

    this.addAuditLog({
      actorId: 'public_visitor',
      actorName: newLead.fullName,
      actorRole: 'client',
      targetType: 'lead' as any,
      targetId: newLead.id,
      action: 'GENERAL_ENQUIRY_SUBMITTED',
      description: `New general enquiry (${newLead.requestedService}) from ${newLead.fullName}`,
      metadata: { enquiryType: newLead.requestedService, email: newLead.email },
    });

    this.save();
    return { success: true, lead: newLead };
  }

  public getAllManagementLeads(query?: {
    search?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) {
    let leads = [...this.data.managementLeads];

    if (query?.search && query.search.trim()) {
      const q = query.search.toLowerCase().trim();
      leads = leads.filter(
        (l) =>
          l.fullName.toLowerCase().includes(q) ||
          (l.businessName && l.businessName.toLowerCase().includes(q)) ||
          l.email.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.requestedService.toLowerCase().includes(q) ||
          l.requirements.toLowerCase().includes(q)
      );
    }

    if (query?.status && query.status !== 'all') {
      leads = leads.filter((l) => l.status === query.status);
    }

    const sortBy = query?.sortBy || 'createdAt';
    const sortOrder = query?.sortOrder === 'asc' ? 1 : -1;

    leads.sort((a: any, b: any) => {
      if (sortBy === 'fullName') return a.fullName.localeCompare(b.fullName) * sortOrder;
      if (sortBy === 'businessName') return (a.businessName || '').localeCompare(b.businessName || '') * sortOrder;
      if (sortBy === 'status') return a.status.localeCompare(b.status) * sortOrder;
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sortOrder;
    });

    const page = Math.max(1, query?.page || 1);
    const limit = Math.max(1, query?.limit || 20);
    const totalCount = leads.length;
    const startIndex = (page - 1) * limit;
    const paginated = leads.slice(startIndex, startIndex + limit);

    return {
      leads: paginated,
      totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit),
      metrics: {
        totalLeads: this.data.managementLeads.length,
        newLeads: this.data.managementLeads.filter((l) => l.status === 'new').length,
        discussionLeads: this.data.managementLeads.filter((l) => l.status === 'discussion' || l.status === 'contacted').length,
        approvedLeads: this.data.managementLeads.filter((l) => l.status === 'approved').length,
        activeClients: this.data.managementLeads.filter((l) => l.status === 'active_client').length,
      },
    };
  }

  public getManagementLead(id: string) {
    const lead = this.data.managementLeads.find((l) => l.id === id);
    if (!lead) return null;

    const client = lead.convertedClientId
      ? this.data.clients.find((c) => c.id === lead.convertedClientId)
      : this.data.clients.find((c) => c.email.toLowerCase() === lead.email.toLowerCase());

    const invitations = this.data.invitations.filter((i) => i.leadId === lead.id || (client && i.clientId === client.id));
    const services = client ? this.data.managementServices.filter((s) => s.clientId === client.id) : [];

    return {
      lead,
      client: client || null,
      invitations,
      services,
    };
  }

  public updateManagementLead(
    id: string,
    updates: Partial<ManagementLead>,
    adminUser: { id: string; fullName: string }
  ): { success: boolean; lead?: ManagementLead; error?: string } {
    const lead = this.data.managementLeads.find((l) => l.id === id);
    if (!lead) return { success: false, error: 'Lead not found.' };

    const oldStatus = lead.status;
    const now = new Date().toISOString();

    if (updates.status) lead.status = updates.status;
    if (updates.internalNotes !== undefined) lead.internalNotes = updates.internalNotes;
    if (updates.agreementStatus) lead.agreementStatus = updates.agreementStatus;
    if (updates.paymentStatus) lead.paymentStatus = updates.paymentStatus;
    if (updates.assignedAdminId) {
      lead.assignedAdminId = updates.assignedAdminId;
      lead.assignedAdminName = updates.assignedAdminName || adminUser.fullName;
    }
    if (updates.contactedAt) lead.contactedAt = updates.contactedAt;
    lead.updatedAt = now;

    if (updates.status && updates.status !== oldStatus) {
      this.addAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.fullName,
        actorRole: 'admin',
        targetType: 'lead' as any,
        targetId: lead.id,
        action: 'LEAD_STATUS_UPDATED',
        description: `Updated status for ${lead.fullName} from '${oldStatus}' to '${lead.status}'`,
        metadata: { oldStatus, newStatus: lead.status },
      });
    }

    this.save();
    return { success: true, lead };
  }

  public approveManagementLead(
    id: string,
    adminUser: { id: string; fullName: string }
  ): { success: boolean; lead?: ManagementLead; error?: string } {
    const lead = this.data.managementLeads.find((l) => l.id === id);
    if (!lead) return { success: false, error: 'Lead not found.' };

    const now = new Date().toISOString();
    lead.status = 'approved';
    lead.approvedAt = now;
    lead.approvedBy = adminUser.fullName;
    lead.updatedAt = now;

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'lead' as any,
      targetId: lead.id,
      action: 'LEAD_APPROVED',
      description: `Administrator ${adminUser.fullName} approved onboarding for ${lead.fullName} (${lead.businessName || 'Individual'})`,
      metadata: { leadId: lead.id, requestedService: lead.requestedService },
    });

    this.save();
    return { success: true, lead };
  }

  public inviteManagementLead(
    id: string,
    adminUser: { id: string; fullName: string }
  ): { success: boolean; inviteLink?: string; client?: ClientRecord; error?: string } {
    const lead = this.data.managementLeads.find((l) => l.id === id);
    if (!lead) return { success: false, error: 'Lead not found.' };

    if (lead.status !== 'approved' && lead.status !== 'invitation_sent' && lead.status !== 'active_client') {
      return { success: false, error: 'Lead must be reviewed and approved by an administrator before issuing portal access.' };
    }

    const now = new Date().toISOString();
    const cleanEmail = lead.email.toLowerCase().trim();

    // 1. Locate or create client profile
    let client = this.data.clients.find((c) => c.email.toLowerCase() === cleanEmail);
    if (!client) {
      const clientId = `cli_${crypto.randomBytes(6).toString('hex')}`;
      client = {
        id: clientId,
        businessName: lead.businessName || lead.fullName,
        contactName: lead.fullName,
        email: cleanEmail,
        billingEmail: cleanEmail,
        phone: lead.phone,
        status: 'Active',
        portalStatus: 'Invited',
        internalNotes: `Converted from management lead (${lead.requestedService}). ${lead.internalNotes || ''}`.trim(),
        createdAt: now,
        updatedAt: now,
      };
      this.data.clients.unshift(client);
    }

    lead.convertedClientId = client.id;

    // 2. Provision Management Service if not already attached
    const existingService = this.data.managementServices.find(
      (s) => s.clientId === client!.id && s.serviceType.toLowerCase() === lead.requestedService.toLowerCase()
    );

    if (!existingService) {
      let defaultPriceCents = 20000;
      if (lead.requestedService === 'Website Care') defaultPriceCents = 50000;
      if (lead.requestedService === 'Systems Management') defaultPriceCents = 200000;

      const serviceId = `srv_${crypto.randomBytes(6).toString('hex')}`;
      this.data.managementServices.unshift({
        id: serviceId,
        clientId: client.id,
        leadId: lead.id,
        serviceType: lead.requestedService,
        serviceStatus: 'pending_activation',
        agreedPriceCents: defaultPriceCents,
        billingInterval: 'monthly',
        domain: lead.websiteUrl ? lead.websiteUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '') : undefined,
        scopeNotes: lead.requirements,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 3. Generate secure, expiring single-use invite token (valid for 7 days)
    const inviteToken = `inv_${crypto.randomBytes(24).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const invitationRecord: ClientInvitation = {
      id: `inv_rec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      leadId: lead.id,
      clientId: client.id,
      email: cleanEmail,
      inviteToken,
      status: 'pending',
      expiresAt,
      createdBy: adminUser.fullName,
      createdAt: now,
    };

    this.data.invitations.unshift(invitationRecord);

    lead.status = 'invitation_sent';
    lead.invitationSentAt = now;
    lead.updatedAt = now;

    client.portalStatus = 'Invited';
    client.portalInviteToken = inviteToken;
    client.portalInviteSentAt = now;
    client.updatedAt = now;

    const inviteLink = `/login?invite_token=${inviteToken}`;

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'invitation' as any,
      targetId: invitationRecord.id,
      action: 'CLIENT_INVITATION_ISSUED',
      description: `Issued secure portal invitation to ${cleanEmail} for client ${client.businessName}`,
      metadata: { inviteToken, expiresAt, leadId: lead.id, clientId: client.id },
    });

    this.save();
    return { success: true, inviteLink, client };
  }

  public getInvitationByToken(token: string): { valid: boolean; invitation?: ClientInvitation; client?: ClientRecord; error?: string } {
    if (!token || !token.trim()) {
      return { valid: false, error: 'Missing invitation token.' };
    }

    const invitation = this.data.invitations.find((i) => i.inviteToken === token.trim());
    if (!invitation) {
      return { valid: false, error: 'Invitation not found or invalid link.' };
    }

    if (invitation.status === 'accepted') {
      return { valid: false, error: 'This invitation has already been used. Please sign in with your email and password.' };
    }

    if (invitation.status === 'revoked' || invitation.status === 'expired') {
      return { valid: false, error: 'This invitation has expired or been revoked. Please contact AVIO CLOUD support.' };
    }

    if (new Date(invitation.expiresAt).getTime() < Date.now()) {
      invitation.status = 'expired';
      this.save();
      return { valid: false, error: 'This invitation link has expired. An administrator can generate a fresh invitation.' };
    }

    const client = this.data.clients.find((c) => c.id === invitation.clientId);
    return { valid: true, invitation, client };
  }

  public acceptInvitation(token: string, newPassword: string): { success: boolean; user?: Omit<UserProfile, 'passwordHash' | 'passwordSalt'>; sessionToken?: string; error?: string } {
    const check = this.getInvitationByToken(token);
    if (!check.valid || !check.invitation || !check.client) {
      return { success: false, error: check.error || 'Invalid or expired invitation.' };
    }

    if (!newPassword || newPassword.length < 8) {
      return { success: false, error: 'Password must be at least 8 characters in length.' };
    }

    const { invitation, client } = check;
    const now = new Date().toISOString();
    const cleanEmail = invitation.email.toLowerCase().trim();

    // Find or create UserProfile
    let user = this.data.users.find((u) => u.email.toLowerCase() === cleanEmail);
    const salt = generateSalt();
    const passwordHash = hashPassword(newPassword, salt);

    if (user) {
      user.passwordHash = passwordHash;
      user.passwordSalt = salt;
      user.businessName = client.businessName || user.businessName;
      user.fullName = client.contactName || user.fullName;
      user.phone = client.phone || user.phone;
    } else {
      user = {
        id: `usr_${crypto.randomBytes(6).toString('hex')}`,
        email: cleanEmail,
        fullName: client.contactName,
        businessName: client.businessName,
        phone: client.phone || '',
        role: 'client',
        avatarInitials: client.contactName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2),
        notificationsEnabled: {
          projectMilestones: true,
          supportReplies: true,
          invoices: true,
          maintenanceNotices: true,
        },
        passwordHash,
        passwordSalt: salt,
        createdAt: now,
      };
      this.data.users.push(user);
    }

    // Link user to client
    client.userId = user.id;
    client.portalStatus = 'Active';
    client.updatedAt = now;

    // Mark invitation accepted
    invitation.status = 'accepted';
    invitation.acceptedAt = now;

    // Update lead status
    if (invitation.leadId) {
      const lead = this.data.managementLeads.find((l) => l.id === invitation.leadId);
      if (lead) {
        lead.status = 'active_client';
        lead.updatedAt = now;
      }
    }

    // Activate any pending management services for this client
    this.data.managementServices
      .filter((s) => s.clientId === client.id && s.serviceStatus === 'pending_activation')
      .forEach((s) => {
        s.serviceStatus = 'active';
        s.startDate = s.startDate || now.split('T')[0];
        s.updatedAt = now;
      });

    // Create session token for immediate portal entry
    const sessionToken = `tok_${crypto.randomBytes(32).toString('hex')}`;
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    this.data.sessions.push({ token: sessionToken, userId: user.id, expiresAt });

    this.addAuditLog({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: 'client',
      targetType: 'portal' as any,
      targetId: client.id,
      action: 'PORTAL_ACCOUNT_ACTIVATED',
      description: `Client ${user.fullName} (${client.businessName}) completed account activation via invitation token`,
    });

    this.save();
    const { passwordHash: _h, passwordSalt: _s, ...sanitized } = user;
    return { success: true, user: sanitized, sessionToken };
  }

  public getClientManagementServices(clientId: string): ClientManagementService[] {
    const matchingIds = [clientId];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !matchingIds.includes(client.id)) matchingIds.push(client.id);
      if (client.userId && !matchingIds.includes(client.userId)) matchingIds.push(client.userId);
    }
    return this.data.managementServices.filter((s) => matchingIds.includes(s.clientId));
  }

  public addManagementService(
    clientId: string,
    data: {
      serviceType: string;
      agreedPriceCents: number;
      billingInterval?: 'monthly' | 'annual';
      domain?: string;
      scopeNotes?: string;
      startDate?: string;
      serviceStatus?: 'pending_activation' | 'active' | 'suspended' | 'cancelled';
    },
    adminUser: { id: string; fullName: string }
  ): { success: boolean; service?: ClientManagementService; error?: string } {
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (!client) return { success: false, error: 'Client record not found.' };

    const now = new Date().toISOString();
    const service: ClientManagementService = {
      id: `srv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      clientId: client.id,
      serviceType: data.serviceType,
      serviceStatus: data.serviceStatus || 'active',
      agreedPriceCents: Math.max(0, Math.round(data.agreedPriceCents)),
      billingInterval: data.billingInterval || 'monthly',
      domain: data.domain?.trim() || undefined,
      scopeNotes: data.scopeNotes?.trim() || undefined,
      startDate: data.startDate || now.split('T')[0],
      createdAt: now,
      updatedAt: now,
    };

    this.data.managementServices.unshift(service);

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'service' as any,
      targetId: service.id,
      action: 'MANAGEMENT_SERVICE_ADDED',
      description: `Configured ${service.serviceType} (R ${(service.agreedPriceCents / 100).toLocaleString()}/${service.billingInterval}) for ${client.businessName}`,
    });

    this.save();
    return { success: true, service };
  }

  public updateManagementService(
    serviceId: string,
    updates: Partial<ClientManagementService>,
    adminUser: { id: string; fullName: string }
  ): { success: boolean; service?: ClientManagementService; error?: string } {
    const service = this.data.managementServices.find((s) => s.id === serviceId);
    if (!service) return { success: false, error: 'Service not found.' };

    if (updates.serviceStatus) service.serviceStatus = updates.serviceStatus;
    if (updates.agreedPriceCents !== undefined) service.agreedPriceCents = Math.round(updates.agreedPriceCents);
    if (updates.billingInterval) service.billingInterval = updates.billingInterval;
    if (updates.domain !== undefined) service.domain = updates.domain;
    if (updates.scopeNotes !== undefined) service.scopeNotes = updates.scopeNotes;
    service.updatedAt = new Date().toISOString();

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'service' as any,
      targetId: service.id,
      action: 'MANAGEMENT_SERVICE_UPDATED',
      description: `Updated ${service.serviceType} settings for client ${service.clientId}`,
    });

    this.save();
    return { success: true, service };
  }
}

export const dbManager = new DatabaseManager();
