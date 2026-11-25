import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import {
  CanonicalPipelineStage,
  STAGE_DEFAULT_PROBABILITY,
  computeCanonicalPipelineMetrics,
  normalizeToCanonicalStage,
  resolveCanonicalProbabilityPercent,
  sanitizeDealValueCents,
  sanitizeLeadMetadata,
} from './crmAdapter.js';
import { isOpenFollowupStatus } from './followupsService.js';
import {
  allocateVatAcrossInstallments,
  bpsToVatPercent,
  calculateCommissionAmountBigInt,
  calculateCommissionBaseFromPayment,
  calculatePackageFinancialsBigInt,
  calculateVatCentsBigInt,
  parseVatBasisPoints,
} from '../shared/financialMath.js';
import {
  CompanySettingsDTO,
  EffectiveTaxPolicyDTO,
  PublicTaxSettingsDTO,
  createVerifiedDefaultCompanySettings,
  getEffectiveTaxPolicy as computeEffectiveTaxPolicy,
  hasConfiguredBankingDetails,
  toInvoiceBankingSnapshot,
  toPublicTaxSettingsDTO,
  validateAndBuildCompanySettingsUpdate,
} from './companySettingsService.js';
import type { ServicePackageDTO } from './packagesService.js';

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
  role: 'client' | 'admin' | 'pending' | 'affiliate' | 'none';
  availableRoles?: Array<'admin' | 'client' | 'affiliate'>;
  adminRole?: 'super_admin' | 'operations' | 'support' | 'finance';
  portalAccess?: {
    admin: boolean;
    client: boolean;
    affiliate: boolean;
  };
  accessDeniedReason?: string;
  isAffiliate?: boolean;
  clientId?: string;
  authUserId?: string;
  affiliateId?: string;
  affiliateStatus?: 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Archived';
  affiliateCode?: string;
  avatarInitials: string;
  notificationsEnabled: {
    projectMilestones: boolean;
    supportReplies: boolean;
    invoices: boolean;
    maintenanceNotices: boolean;
  };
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
  stage: 'Planning' | 'Design' | 'Development' | 'Client Review' | 'Revisions' | 'Testing' | 'Launch' | 'Completed' | 'On Hold';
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
  senderRole: 'client' | 'admin' | 'system';
  message: string;
  attachments?: { name: string; url: string; size: string }[];
  timestamp: string;
}

export interface SupportTicket {
  id: string;
  clientId: string;
  ticketNumber: string;
  category: 'general' | 'technical' | 'billing' | 'domain' | 'urgent';
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'waiting_on_client' | 'resolved' | 'closed';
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
  serviceId?: string;
  billingPeriod?: string;
  clientBusiness: string;
  clientContact: string;
  recipientEmail: string;
  invoiceNumber: string; // e.g. "INV-2026-102"
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  currency: 'ZAR';
  items: InvoiceLineItem[];
  subtotalCents: number;
  vatRatePercent: number; // e.g. 0 when VAT inactive, or 15 when active
  vatRateBps?: number;
  vatEnabled?: boolean;
  vatAmountCents: number;
  totalAmountCents: number;
  amountPaidCents: number;
  remainingBalanceCents: number;
  status: 'Draft' | 'Sent' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Void' | 'Refunded' | 'Superseded';
  supersedesInvoiceId?: string | null;
  supersededByInvoiceId?: string | null;
  paymentTerms: string;
  bankingDetails: {
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    branchCode?: string;
    accountType?: string;
    paymentReference?: string;
  };
  companySnapshot?: Record<string, any>;
  taxSnapshot?: Record<string, any>;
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
  allocatedVatCents?: number;
  currency: 'ZAR';
  paymentMethod: 'EFT' | 'Online Gateway';
  bankReference?: string;
  gatewayProvider?: 'Paystack' | 'Stripe' | 'Standard';
  gatewayTransactionId?: string;
  status: 'Completed' | 'Refunded' | 'Disputed';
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

export type ManagementLeadStatus = CanonicalPipelineStage;

export type AgreementStatus = 'none' | 'drafted' | 'sent' | 'signed';
export type PaymentStatus = 'none' | 'deposit_pending' | 'paid' | 'waived';

export interface ManagementLead {
  id: string;
  fullName: string;
  contactName?: string;
  email: string;
  normalizedEmail: string;
  phone: string;
  businessName?: string;
  requestedService: string;
  serviceInterested?: string;
  budgetRange?: string;
  websiteUrl?: string;
  requirements: string;
  preferredContactMethod?: string;
  status: ManagementLeadStatus;
  pipelineStage?: ManagementLeadStatus;
  sourcePage: string;
  leadType?: 'management' | 'design' | 'project' | 'general';
  assignedAdminId?: string;
  assignedTo?: string | null;
  assignedAdminName?: string;
  internalNotes?: string;
  notes?: string;
  agreementStatus: AgreementStatus;
  paymentStatus: PaymentStatus;
  dealValueCents?: number;
  dealValueRands?: number;
  probabilityPercent?: number;
  lostReason?: string;
  metadata?: Record<string, any>;
  contactedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  invitationSentAt?: string;
  convertedClientId?: string;
  referralCode?: string;
  source?: string;
  leadSource?: string;
  affiliateId?: string;
  nextFollowupAt?: string | null;
  openFollowupsCount?: number;
  overdueFollowupsCount?: number;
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

export interface AffiliateRecord {
  id: string; // e.g. 'aff_xxx'
  userId?: string;
  fullName: string;
  email: string;
  normalizedEmail: string;
  whatsapp: string;
  country: string;
  businessName?: string;
  promotionalPlatform: string;
  promotionalUrl?: string;
  audienceSize?: string;
  audienceDescription?: string;
  promotionStrategy?: string;
  preferredContactMethod?: string;
  termsAccepted?: boolean;
  referralCode: string; // e.g. 'AVIO-X89K2M'
  status: 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Archived';
  archived?: boolean;
  archivedAt?: string;
  reviewNotes?: string;
  payoutBankName?: string;
  payoutAccountHolder?: string;
  payoutAccountNumber?: string;
  payoutBranchCode?: string;
  payoutAccountType?: string;
  approvedAt?: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateClick {
  id: string;
  affiliateId: string;
  referralCode: string;
  landingPage: string;
  sessionRef?: string;
  ipHash?: string;
  attributionExpiry: string;
  createdAt: string;
}

export interface AffiliateReferral {
  id: string;
  affiliateId: string;
  referralCode: string;
  leadId?: string;
  clientId?: string;
  leadName?: string;
  leadEmail?: string;
  serviceRequested?: string;
  status: 'Lead' | 'In Discussion' | 'Active Client' | 'Completed' | 'Cancelled';
  referredAt: string;
  convertedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateCommission {
  id: string;
  affiliateId: string;
  referralId?: string;
  paymentId: string;
  invoiceId: string;
  invoiceNumber?: string;
  qualifyingAmountCents: number;
  commissionRate: number; // e.g. 0.20
  commissionAmountCents: number;
  currency: 'ZAR';
  status: 'Pending' | 'Approved' | 'Paid' | 'Reversed' | 'Disputed';
  disputeReason?: string;
  approvedAt?: string;
  approvedBy?: string;
  payoutId?: string;
  vatRatePercent?: number;
  commissionRatePercent?: number;
  payoutReference?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliatePayout {
  id: string;
  affiliateId: string;
  payoutReference: string; // e.g. 'PAYOUT-2026-001'
  amountCents: number;
  currency: 'ZAR';
  payoutMethod: 'EFT';
  payoutStatus: 'Completed';
  bankReference: string;
  bankName: string;
  accountNumberMasked: string;
  paidAt: string;
  processedBy: string;
  notes?: string;
  createdAt: string;
}

export interface AffiliateSettings {
  commissionRate: number; // 0.20
  attributionWindowDays: number; // 30
  programmeEnabled: boolean;
}

export interface DirectOrderRecord {
  id: string;
  orderNumber: string; // e.g. "ORD-2026-0001"
  packageId: string;
  packageName: string;
  packagePriceCents: number;
  vatAmountCents: number;
  totalAmountCents: number;
  customerFullName: string;
  customerBusinessName?: string;
  customerEmail: string;
  customerPhone: string;
  websiteUrl?: string;
  requirements?: string;
  status: 'pending_payment' | 'paid' | 'cancelled' | 'expired';
  invoiceId?: string;
  clientId?: string;
  serviceId?: string;
  affiliateId?: string;
  referralCode?: string;
  createdAt: string;
  updatedAt: string;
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
  affiliates: AffiliateRecord[];
  affiliateClicks: AffiliateClick[];
  affiliateReferrals: AffiliateReferral[];
  affiliateCommissions: AffiliateCommission[];
  affiliatePayouts: AffiliatePayout[];
  affiliateSettings: AffiliateSettings;
  companySettings?: CompanySettingsDTO;
  directOrders: DirectOrderRecord[];
  followups?: any[];
}


// --- Server-Side AES-256-GCM Banking Encryption Helpers ---
function getEncryptionKey(): Buffer {
  // Banking encryption must use a dedicated, stable key. Never derive it from the
  // Supabase service-role key: rotating database credentials must not destroy access
  // to already-encrypted payout details.
  const isProduction = process.env.NODE_ENV === 'production';
  const configuredSecret = typeof process.env.ENCRYPTION_SECRET === 'string'
    ? process.env.ENCRYPTION_SECRET.trim()
    : '';

  if (isProduction && configuredSecret.length < 32) {
    throw new Error('A dedicated ENCRYPTION_SECRET of at least 32 characters must be configured before banking details can be encrypted.');
  }

  const secret = configuredSecret || 'avio_cloud_secure_banking_vault_2026_key_32bytes!';
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptBankAccountNumber(accountNumber: string): string {
  const clean = accountNumber.trim();
  if (!clean) return '';
  if (clean.startsWith('enc:')) return clean; // Already encrypted
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  let encrypted = cipher.update(clean, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `enc:${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptBankAccountNumber(encryptedString: string): string {
  if (!encryptedString) return '';
  if (!encryptedString.startsWith('enc:')) return encryptedString; // Unencrypted plain text
  try {
    const parts = encryptedString.split(':');
    if (parts.length !== 4) return encryptedString;
    const iv = Buffer.from(parts[1], 'hex');
    const authTag = Buffer.from(parts[2], 'hex');
    const encryptedText = parts[3];
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    console.warn('Notice decrypting bank account number:', err);
    return '••••••••';
  }
}

// Generic server-only encryption for reusable payment credentials (never expose plaintext to clients).
export function encryptSensitivePaymentCredential(value: string): string {
  const clean = String(value || '').trim();
  if (!clean) throw new Error('Payment credential cannot be empty.');
  if (clean.startsWith('enc:')) return clean;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  let encrypted = cipher.update(clean, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `enc:${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptSensitivePaymentCredential(encryptedString: string): string {
  const value = String(encryptedString || '');
  if (!value.startsWith('enc:')) {
    throw new Error('Stored payment credential is not encrypted.');
  }
  const parts = value.split(':');
  if (parts.length !== 4) throw new Error('Stored payment credential has an invalid encryption envelope.');
  try {
    const iv = Buffer.from(parts[1], 'hex');
    const authTag = Buffer.from(parts[2], 'hex');
    if (iv.length !== 12 || authTag.length !== 16 || !parts[3]) {
      throw new Error('Stored payment credential has invalid encryption metadata.');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(parts[3], 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    if (!decrypted) throw new Error('Stored payment credential decrypted to an empty value.');
    return decrypted;
  } catch {
    throw new Error('Unable to decrypt stored payment credential. Check ENCRYPTION_SECRET configuration.');
  }
}

export function maskBankAccountNumber(accountNumber: string): string {
  const plain = decryptBankAccountNumber(accountNumber);
  if (!plain) return '';
  if (plain.length <= 4) return plain;
  return `${'•'.repeat(Math.max(4, plain.length - 4))}${plain.slice(-4)}`;
}

// Blank banking fallback until configured by an administrator in Company & Tax Settings
export const DEFAULT_BANKING_DETAILS = {
  bankName: '',
  accountHolder: '',
  accountNumber: '',
  branchCode: '',
  accountType: '',
  paymentReference: '',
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
      affiliates: Array.isArray(data.affiliates) ? data.affiliates : [],
      affiliateClicks: Array.isArray(data.affiliateClicks) ? data.affiliateClicks : [],
      affiliateReferrals: Array.isArray(data.affiliateReferrals) ? data.affiliateReferrals : [],
      affiliateCommissions: Array.isArray(data.affiliateCommissions) ? data.affiliateCommissions : [],
      affiliatePayouts: Array.isArray(data.affiliatePayouts) ? data.affiliatePayouts : [],
      affiliateSettings: data.affiliateSettings || {
        commissionRate: 0.20,
        attributionWindowDays: 30,
        programmeEnabled: true,
      },
      companySettings: data.companySettings
        ? { ...createVerifiedDefaultCompanySettings(), ...data.companySettings }
        : createVerifiedDefaultCompanySettings(),
      directOrders: Array.isArray(data.directOrders) ? data.directOrders : [],
    };

    // Normalize managementLeads to canonical 7-stage pipeline & sanitize metadata
    schema.managementLeads = schema.managementLeads.map((l: any) => {
      const rawStatus = l.status ?? l.pipeline_stage;
      const stageCheck = normalizeToCanonicalStage(rawStatus);
      const existingMeta = l.metadata && typeof l.metadata === 'object' ? { ...l.metadata } : {};
      let canonicalStatus: CanonicalPipelineStage;

      if (stageCheck.valid) {
        canonicalStatus = stageCheck.canonicalStage;
        if (stageCheck.legacyStage) {
          existingMeta.legacy_stage = stageCheck.legacyStage;
          if (stageCheck.legacyStage === 'invitation_sent' && l.convertedClientId) {
            canonicalStatus = 'won';
          }
        }
      } else {
        console.warn(
          `[dbManager] Unrecognized legacy lead stage "${rawStatus}" on lead ${l.id}; defaulting to 'new' with reconciliation flag.`
        );
        existingMeta.legacy_stage_unrecognized = rawStatus ?? null;
        existingMeta.stage_reconciliation_required = true;
        canonicalStatus = 'new';
      }

      return {
        ...l,
        status: canonicalStatus,
        metadata: sanitizeLeadMetadata(existingMeta),
      };
    });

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
      const vatRatePercent = inv.vatRatePercent ?? 0;
      const vatAmountCents = inv.vatAmountCents ?? (inv.vatAmount ? Math.round(inv.vatAmount * 100) : 0);

      // Determine accurate lifecycle status
      let status = inv.status;
      if (!status || status === 'Outstanding') {
        status = amountPaidCents > 0 ? 'Partially Paid' : 'Sent';
      }

      return {
        id: inv.id,
        clientId: inv.clientId,
        serviceId: inv.serviceId,
        billingPeriod: inv.billingPeriod,
        clientBusiness: inv.clientBusiness || (inv.clientId === 'usr_apex_law' || inv.clientId === 'cli_apex_law' ? 'Apex Law & Advisory' : 'Client Account'),
        clientContact: inv.clientContact || (inv.clientId === 'usr_apex_law' || inv.clientId === 'cli_apex_law' ? 'Michael Vance' : 'Primary Contact'),
        recipientEmail: inv.recipientEmail || (inv.clientId === 'usr_apex_law' || inv.clientId === 'cli_apex_law' ? 'client@apexlaw.co.za' : ''),
        invoiceNumber: inv.invoiceNumber,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        currency: 'ZAR',
        items,
        subtotalCents,
        vatRatePercent,
        vatRateBps: inv.vatRateBps ?? Math.round(vatRatePercent * 100),
        vatEnabled: typeof inv.vatEnabled === 'boolean' ? inv.vatEnabled : vatRatePercent > 0 || vatAmountCents > 0,
        vatAmountCents,
        totalAmountCents,
        amountPaidCents,
        remainingBalanceCents,
        status,
        supersedesInvoiceId: inv.supersedesInvoiceId || null,
        supersededByInvoiceId: inv.supersededByInvoiceId || null,
        paymentTerms: inv.paymentTerms || 'Due on Receipt',
        bankingDetails: inv.bankingDetails || {
          paymentReference: inv.invoiceNumber,
        },
        companySnapshot: inv.companySnapshot,
        taxSnapshot: inv.taxSnapshot,
        sentAt: inv.sentAt || `${inv.issueDate}T09:00:00Z`,
        sentBy: inv.sentBy || 'AVIO CLOUD Billing',
        paidAt: inv.paidAt,
        paymentMethod: inv.paymentMethod,
        notes: inv.notes || 'Payment due within invoice terms.',
        internalNotes: inv.internalNotes,
        createdAt: inv.createdAt || `${inv.issueDate}T09:00:00Z`,
        updatedAt: inv.updatedAt || new Date().toISOString(),
        // Legacy fields in Rands:
        subtotal: subtotalCents / 100,
        vatAmount: vatAmountCents / 100,
        totalAmount: totalAmountCents / 100,
      };
    });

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
    return this.migrateAndSanitize({
      users: [],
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

  // --- User Profile & Account Management ---

  public getUsers(): UserProfile[] {
    return this.data.users;
  }

  public logout(token: string): void {
    this.data.sessions = this.data.sessions.filter((s) => s.token !== token);
    this.save();
  }

  public updateProfile(
    userId: string,
    updates: {
      fullName?: string;
      businessName?: string;
      phone?: string;
      notificationsEnabled?: UserProfile['notificationsEnabled'];
    }
  ): UserProfile | null {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return null;

    if (updates.fullName) user.fullName = updates.fullName.trim();
    if (updates.businessName) user.businessName = updates.businessName.trim();
    if (updates.phone) user.phone = updates.phone.trim();
    if (updates.notificationsEnabled) user.notificationsEnabled = updates.notificationsEnabled;

    this.save();
    return user;
  }

  public upsertAdminUser(email: string, fullName: string = 'AVIO Operations Admin'): UserProfile {
    const cleanEmail = email.toLowerCase().trim();
    let existing = this.data.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      existing.role = 'admin';
      existing.fullName = fullName.trim() || existing.fullName;
      this.save();
      return existing;
    }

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
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) return false;
    const client = this.data.clients.find((c) => c.id === clientId);
    if (!client) return false;
    if (client.userId && client.userId !== cleanUserId) {
      console.warn(`Security: Refused linking client ${client.id} to ${cleanUserId} due to conflicting userId ${client.userId}.`);
      return false;
    }
    const existingOwner = this.data.clients.find((c) => c.userId === cleanUserId && c.id !== client.id);
    if (existingOwner) {
      console.warn(`Security: Refused linking client ${client.id} to ${cleanUserId}; userId already belongs to client ${existingOwner.id}.`);
      return false;
    }
    if (client.userId === cleanUserId) {
      return true;
    }
    client.userId = cleanUserId;
    client.updatedAt = new Date().toISOString();
    this.save();
    return true;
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
        openTicketsCount: tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed').length,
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

  // --- Central Company & Tax Settings ---

  public getCompanySettings(): CompanySettingsDTO {
    if (!this.data.companySettings) {
      this.data.companySettings = createVerifiedDefaultCompanySettings();
    }
    return this.data.companySettings;
  }

  public getEffectiveTaxPolicy(evalDate?: string | Date): EffectiveTaxPolicyDTO {
    return computeEffectiveTaxPolicy(this.getCompanySettings(), evalDate);
  }

  public getPublicTaxSettings(evalDate?: string | Date): PublicTaxSettingsDTO {
    return toPublicTaxSettingsDTO(this.getCompanySettings(), evalDate);
  }

  public getPublicServicePackages(): ServicePackageDTO[] {
    const policy = this.getEffectiveTaxPolicy();
    const basePackages: Array<{
      id: string;
      name: string;
      category: ServicePackageDTO['category'];
      description: string;
      subtotalCents: number;
      billingInterval: ServicePackageDTO['billingInterval'];
      features: string[];
      displayOrder: number;
    }> = [
      {
        id: 'hosting-essential',
        name: 'Managed Hosting Essential',
        category: 'hosting',
        description:
          'High-speed cloud hosting environment, automated SSL, offsite backups, and server maintenance.',
        subtotalCents: 20000,
        billingInterval: 'monthly',
        features: [
          'Fast NVMe cloud hosting environment',
          'Automated SSL certificate provisioning',
          'Daily offsite backups (7-day retention)',
          'Server uptime and health monitoring',
        ],
        displayOrder: 1,
      },
      {
        id: 'hosting-plus',
        name: 'Managed Hosting Plus (Website Care)',
        category: 'care',
        description:
          'Managed hosting plus routine updates, content edits, security patching, and technical support.',
        subtotalCents: 100000,
        billingInterval: 'monthly',
        features: [
          'Everything in Managed Hosting Essential',
          'Routine CMS and plugin core updates',
          'Security vulnerability scanning and firewall',
          'Up to 2 hours monthly content and layout updates',
          'Priority email and ticket support',
        ],
        displayOrder: 2,
      },
      {
        id: 'hosting-enterprise',
        name: 'Managed Hosting Enterprise',
        category: 'hosting',
        description:
          'Tailored infrastructure care for custom applications, internal platforms, APIs, and dedicated instances.',
        subtotalCents: 500000,
        billingInterval: 'monthly',
        features: [
          'Dedicated server resources & custom environments',
          'Database health monitoring & automated failovers',
          'Performance tuning & infrastructure engineering',
          'Direct WhatsApp emergency operations channel',
        ],
        displayOrder: 3,
      },
      {
        id: 'custom-build',
        name: 'Custom Cloud Application & Engineering',
        category: 'custom',
        description:
          'Tailored cloud architecture, enterprise UI design, API integrations, and dedicated infrastructure.',
        subtotalCents: 500000,
        billingInterval: 'once_off',
        features: [
          'Bespoke architecture and database design',
          'Modern responsive web applications',
          'Enterprise payment gateway integration',
          'Dedicated project manager and milestone signoffs',
        ],
        displayOrder: 4,
      },
    ];

    const nowIso = new Date().toISOString();
    return basePackages.map((pkg) => {
      const fin = calculatePackageFinancialsBigInt(
        pkg.subtotalCents,
        policy.effectiveVatRatePercent,
        policy.effectiveVatRateBps
      );
      return {
        id: pkg.id,
        name: pkg.name,
        category: pkg.category,
        description: pkg.description,
        subtotalCents: fin.subtotalCents,
        vatRate: fin.vatRate,
        vatCents: fin.vatCents,
        totalCents: fin.totalCents,
        billingInterval: pkg.billingInterval,
        features: pkg.features,
        isActive: true,
        displayOrder: pkg.displayOrder,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });
  }

  public updateCompanySettings(
    patch: Record<string, any>,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; settings?: CompanySettingsDTO; taxPolicy?: EffectiveTaxPolicyDTO; error?: string } {
    try {
      const current = this.getCompanySettings();
      const nextSettings = validateAndBuildCompanySettingsUpdate(current, patch);
      const taxPolicy = this.getEffectiveTaxPolicy();
      const changedFields = Object.keys(patch).filter(
        (k) => (current as unknown as Record<string, unknown>)[k] !== (nextSettings as unknown as Record<string, unknown>)[k],
      );
      this.data.companySettings = nextSettings;
      if (adminUser && changedFields.length > 0) {
        this.addAuditLog({
          actorId: adminUser.id,
          actorName: adminUser.fullName,
          actorRole: 'admin',
          targetType: 'portal',
          targetId: String(nextSettings.id),
          action: 'COMPANY_SETTINGS_UPDATED',
          description: `Updated company/tax settings (${changedFields.join(', ')})`,
          metadata: { changedFields, taxPolicy },
        });
      }
      this.save();
      return { success: true, settings: nextSettings, taxPolicy };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Invalid company settings update.' };
    }
  }

  // --- Invoicing & Billing Workflows ---

  public getNextInvoiceNumber(): string {
    const settings = this.getCompanySettings();
    const prefix = (settings.invoicePrefix || 'INV').replace(/[^A-Za-z0-9_-]/g, '') || 'INV';
    const currentYear = new Date().getFullYear();
    let maxSequence = 100;

    for (const inv of this.data.invoices) {
      const match = inv.invoiceNumber.match(/[A-Za-z_-]+-(\d{4})-(\d+)/);
      if (match && parseInt(match[1], 10) === currentYear) {
        const seq = parseInt(match[2], 10);
        if (seq > maxSequence) maxSequence = seq;
      }
    }

    const nextSeq = String(maxSequence + 1).padStart(3, '0');
    return `${prefix}-${currentYear}-${nextSeq}`;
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

    const companySettings = this.getCompanySettings();
    const now = new Date().toISOString();
    const issueDate = data.issueDate || now.split('T')[0];
    const taxPolicy = this.getEffectiveTaxPolicy(issueDate);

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

    const subtotalCents =
      (data as any).subtotalCents !== undefined
        ? Number((data as any).subtotalCents)
        : lineItems.reduce((sum, it) => sum + it.totalCents, 0);

    let vatBps = taxPolicy.effectiveVatRateBps;
    if (data.vatRatePercent !== undefined && data.vatRatePercent !== null) {
      const parsed = parseVatBasisPoints(data.vatRatePercent, taxPolicy.effectiveVatRateBps);
      if (!parsed.valid) {
        return { success: false, error: parsed.error || 'Invalid VAT rate.' };
      }
      if (parsed.bps > 0 && !taxPolicy.vatActive) {
        return {
          success: false,
          error: 'VAT cannot be charged until company VAT registration is enabled and effective.',
        };
      }
      vatBps = parsed.bps;
    }

    const vatRate = bpsToVatPercent(vatBps);
    const vatAmountCents =
      (data as any).vatCents !== undefined
        ? Number((data as any).vatCents)
        : calculateVatCentsBigInt(subtotalCents, vatBps);
    const totalAmountCents =
      (data as any).totalCents !== undefined ? Number((data as any).totalCents) : subtotalCents + vatAmountCents;

    const defaultDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const initialStatus = data.status || 'Draft';
    const bankingSnapshot = hasConfiguredBankingDetails(companySettings)
      ? { ...toInvoiceBankingSnapshot(companySettings), paymentReference: invoiceNumber }
      : { paymentReference: invoiceNumber };

    const newInvoice: ClientInvoice = {
      id: `inv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      clientId: client.id,
      clientBusiness: client.businessName,
      clientContact: client.contactName,
      recipientEmail: data.recipientEmail?.trim() || client.billingEmail || client.email,
      invoiceNumber,
      issueDate,
      dueDate: data.dueDate || defaultDueDate,
      currency: 'ZAR',
      items: lineItems,
      subtotalCents,
      vatRatePercent: vatRate,
      vatRateBps: vatBps,
      vatEnabled: taxPolicy.vatActive && vatBps > 0,
      vatAmountCents,
      totalAmountCents,
      amountPaidCents: 0,
      remainingBalanceCents: totalAmountCents,
      status: initialStatus,
      supersedesInvoiceId: null,
      supersededByInvoiceId: null,
      paymentTerms: data.paymentTerms || companySettings.defaultPaymentTerms || 'Due on Receipt',
      bankingDetails: bankingSnapshot,
      sentAt: initialStatus === 'Sent' ? now : undefined,
      sentBy: initialStatus === 'Sent' ? adminUser.fullName : undefined,
      notes: data.notes?.trim() || companySettings.defaultInvoiceNotes || 'Payment due strictly within stated terms.',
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

  public getInvoice(id: string): ClientInvoice | undefined {
    if (!id) return undefined;
    return this.data.invoices.find((i) => i.id === id || i.invoiceNumber === id);
  }

  public sendInvoice(
    invoiceId: string,
    adminUser: { id: string; fullName: string },
    recipientEmail?: string
  ): { success: boolean; invoice?: ClientInvoice; error?: string } {
    const invoice = this.getInvoice(invoiceId);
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
    const invoice = this.getInvoice(invoiceId);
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
    const invoice = this.getInvoice(data.invoiceId);
    if (!invoice) return { success: false, error: 'Invoice not found.' };

    if (
      invoice.supersededByInvoiceId ||
      ['Void', 'Refunded', 'Superseded'].includes(invoice.status)
    ) {
      return { success: false, error: `Cannot record payments against a ${invoice.status.toLowerCase()} invoice.` };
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

    const completedForInvoice = this.data.payments.filter(
      (p) => p.invoiceId === invoice.id && p.status === 'Completed'
    );
    const vatAllocation = allocateVatAcrossInstallments(
      invoice.totalAmountCents,
      invoice.vatAmountCents,
      [
        ...completedForInvoice.map((p) => ({
          id: p.id,
          amountCents: p.amountCents,
          paymentStatus: 'success',
          persistedAllocatedVatCents: p.allocatedVatCents ?? null,
        })),
        {
          id: 'pending_eft_payment',
          amountCents: paymentAmountCents,
          paymentStatus: 'success',
        },
      ],
    );
    const allocatedVatCents = vatAllocation.allocatedVatByPaymentId['pending_eft_payment'] ?? 0;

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
      allocatedVatCents,
      currency: 'ZAR',
      paymentMethod: 'EFT',
      bankReference: data.bankReference.trim(),
      status: 'Completed',
      notes: data.notes?.trim() || 'Direct EFT payment reconciled.',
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
        allocatedVatCents,
        previousBalanceCents,
        newBalanceCents: newRemainingBalanceCents,
      },
    });

    // Check & trigger affiliate commission if client was referred
    this.triggerAffiliateCommissionForPayment(paymentRecord, invoice);

    this.save();
    return { success: true, payment: paymentRecord, invoice };
  }

  public refundOrDisputePayment(
    paymentId: string,
    targetStatus: 'Refunded' | 'Disputed',
    reason: string,
    adminUser: { id: string; fullName: string },
    reopenInvoice = false
  ): { success: boolean; payment?: PaymentRecord; invoice?: ClientInvoice; error?: string } {
    const payment = this.data.payments.find((p) => p.id === paymentId);
    if (!payment) return { success: false, error: 'Payment not found.' };
    if (payment.status !== 'Completed') {
      return { success: false, error: `Only settled payments can be marked ${targetStatus.toLowerCase()}.` };
    }

    const invoice = this.data.invoices.find((i) => i.id === payment.invoiceId);
    if (!invoice) return { success: false, error: 'Linked invoice not found.' };

    const now = new Date().toISOString();
    payment.status = targetStatus;
    payment.notes = `${payment.notes ? payment.notes + ' | ' : ''}${targetStatus}: ${reason}`;

    // Reverse linked commissions
    this.reverseCommissionForPayment(payment.id, reason, adminUser);

    // Recalculate invoice balances from remaining Completed payments
    const remainingCompleted = this.data.payments.filter(
      (p) => p.invoiceId === invoice.id && p.status === 'Completed'
    );
    const activePaidCents = remainingCompleted.reduce((s, p) => s + p.amountCents, 0);
    invoice.amountPaidCents = activePaidCents;

    if (reopenInvoice) {
      invoice.remainingBalanceCents = Math.max(0, invoice.totalAmountCents - activePaidCents);
      invoice.status = activePaidCents >= invoice.totalAmountCents ? 'Paid' : activePaidCents > 0 ? 'Partially Paid' : 'Sent';
    } else if (activePaidCents === 0) {
      invoice.remainingBalanceCents = 0;
      invoice.status = 'Refunded';
    } else {
      invoice.remainingBalanceCents = Math.max(0, invoice.totalAmountCents - activePaidCents);
      if (activePaidCents >= invoice.totalAmountCents) {
        invoice.status = 'Paid';
      } else {
        invoice.status = 'Partially Paid';
      }
    }
    invoice.updatedAt = now;

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'payment',
      targetId: payment.id,
      action: targetStatus === 'Refunded' ? 'PAYMENT_REFUNDED' : 'PAYMENT_DISPUTED',
      description: `Marked payment ${payment.receiptNumber} (${payment.invoiceNumber}) as ${targetStatus}: ${reason}`,
      metadata: { invoiceId: invoice.id, invoiceStatus: invoice.status, reopenInvoice },
    });

    this.save();
    return { success: true, payment, invoice };
  }

  public reissueReplacementInvoice(
    adminUser: { id: string; fullName: string },
    originalInvoiceId: string,
    overrides?: { dueDate?: string; notes?: string; issueDate?: string; applyCurrentTaxPolicy?: boolean }
  ): { success: boolean; invoice?: ClientInvoice; originalInvoice?: ClientInvoice; error?: string } {
    const orig = this.getInvoice(originalInvoiceId);
    if (!orig) return { success: false, error: 'Original invoice not found.' };
    if (orig.supersededByInvoiceId) {
      return { success: false, error: 'Invoice has already been superseded by a replacement invoice.' };
    }
    const invoicePayments = this.data.payments.filter((p) => p.invoiceId === orig.id);
    const hasActivePayments = invoicePayments.some((p) => p.status === 'Completed');
    if (hasActivePayments) {
      return {
        success: false,
        error: 'Original invoice still has active settled payments; refund all payments before reissuing a replacement invoice.',
      };
    }
    const hasRefundOrDispute = invoicePayments.some((p) => p.status === 'Refunded' || p.status === 'Disputed');
    if (!['Refunded', 'Void'].includes(orig.status) && !hasRefundOrDispute) {
      return { success: false, error: 'Only Refunded, Disputed, or Void invoices can be reissued cleanly.' };
    }

    const now = new Date().toISOString();
    const issueDate = overrides?.issueDate || now.split('T')[0];
    const dueDate = overrides?.dueDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
    const nextNum = this.getNextInvoiceNumber();
    const newId = `inv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const applyPolicy = overrides?.applyCurrentTaxPolicy !== false;
    const taxPolicy = this.getEffectiveTaxPolicy(issueDate);
    const subtotalCents = orig.subtotalCents;
    const vatEnabled = applyPolicy ? taxPolicy.vatActive : Boolean(orig.vatEnabled);
    const vatRateBps = applyPolicy ? taxPolicy.effectiveVatRateBps : (orig.vatRateBps ?? Math.round((orig.vatRatePercent ?? 0) * 100));
    const vatRatePercent = applyPolicy ? taxPolicy.effectiveVatRatePercent : (orig.vatRatePercent ?? 0);
    const vatCents = applyPolicy
      ? calculateVatCentsBigInt(subtotalCents, vatEnabled ? vatRateBps : 0)
      : orig.vatAmountCents;
    const totalAmountCents = subtotalCents + vatCents;

    const settings = this.getCompanySettings();
    const hasBank = Boolean(settings.bankName && settings.bankAccountNumber);

    const replacement: ClientInvoice = {
      ...orig,
      id: newId,
      invoiceNumber: nextNum,
      issueDate,
      dueDate,
      subtotalCents,
      vatEnabled,
      vatRateBps,
      vatRatePercent,
      vatAmountCents: vatCents,
      totalAmountCents,
      amountPaidCents: 0,
      remainingBalanceCents: totalAmountCents,
      status: 'Sent',
      supersedesInvoiceId: orig.id,
      supersededByInvoiceId: null,
      notes: overrides?.notes?.trim() || `Replacement invoice for ${orig.invoiceNumber}. ${orig.notes || ''}`.trim(),
      taxSnapshot: {
        vatEnabled,
        effectiveVatRateBps: vatRateBps,
        effectiveVatRatePercent: vatRatePercent,
        vatRegistrationNumber: vatEnabled ? taxPolicy.vatRegistrationNumber : null,
        vatEffectiveDate: taxPolicy.vatEffectiveDate,
        policyAppliedDate: issueDate,
        companyName: settings.companyName,
        legalEntityName: settings.legalEntityName,
        companyRegistrationNumber: settings.companyRegistrationNumber,
        physicalAddress: settings.physicalAddress,
        billingEmail: settings.billingEmail || settings.supportEmail,
        supportEmail: settings.supportEmail,
        supportPhone: settings.supportPhone,
        websiteUrl: settings.websiteUrl,
      },
      bankingDetails: hasBank
        ? {
            bankName: settings.bankName!,
            accountHolder: settings.bankAccountHolder || settings.companyName,
            accountNumber: settings.bankAccountNumber!,
            branchCode: settings.bankBranchCode || '',
            accountType: settings.bankAccountType || '',
            paymentReference: nextNum,
          }
        : {
            bankName: '',
            accountHolder: '',
            accountNumber: '',
            branchCode: '',
            paymentReference: nextNum,
          },
      sentAt: now,
      sentBy: adminUser.fullName,
      paidAt: undefined,
      paymentMethod: undefined,
      createdAt: now,
      updatedAt: now,
    };

    orig.status = 'Superseded';
    orig.supersededByInvoiceId = replacement.id;
    orig.remainingBalanceCents = 0;
    orig.updatedAt = now;

    this.data.invoices.unshift(replacement);

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'invoice',
      targetId: replacement.id,
      action: 'INVOICE_REISSUED',
      description: `Reissued ${orig.invoiceNumber} as ${replacement.invoiceNumber}`,
      metadata: { originalInvoiceId: orig.id, replacementInvoiceId: replacement.id },
    });

    this.save();
    return { success: true, invoice: replacement, originalInvoice: orig };
  }

  // --- Payment Gateway Webhook Reconciliation ---

  public processGatewayPayment(data: {
    provider: string;
    eventId: string;
    invoiceId: string;
    amountCents: number;
    transactionId: string;
    currency?: string;
    customerEmail?: string;
  }): { success: boolean; payment?: PaymentRecord; duplicate?: boolean; conflict?: boolean; clientInviteToken?: string; error?: string } {
    const cleanTxnId = String(data.transactionId || '').trim();
    if (!cleanTxnId) {
      return { success: false, error: 'Gateway transaction reference is required.' };
    }

    // 1. Transaction ID Global Uniqueness & Idempotency Validation (across all gateways/entries)
    const existingTxnPayment = this.data.payments.find((p) => p.gatewayTransactionId === cleanTxnId);
    if (existingTxnPayment) {
      const targetCurrency = data.currency ? String(data.currency).toUpperCase() : null;
      const recordedCurrency = String(existingTxnPayment.currency || 'ZAR').toUpperCase();
      if (
        existingTxnPayment.invoiceId !== data.invoiceId ||
        existingTxnPayment.amountCents !== Math.round(data.amountCents) ||
        (targetCurrency && recordedCurrency !== targetCurrency)
      ) {
        return {
          success: false,
          conflict: true,
          error: 'Idempotency conflict: transaction reference already recorded with differing invoice, amount, or currency.',
        };
      }
      return { success: true, payment: existingTxnPayment, duplicate: true };
    }

    // 2. Idempotency Check on Webhook Event ID
    const existingWebhook = this.data.webhookLogs.find(
      (w) => w.provider === data.provider && w.eventId === data.eventId && w.status === 'processed'
    );
    if (existingWebhook) {
      return { success: true, duplicate: true };
    }

    const invoice = this.getInvoice(data.invoiceId);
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

    const invStatusLower = String(invoice.status || '').toLowerCase();
    if (
      invoice.supersededByInvoiceId ||
      ['void', 'cancelled', 'refunded', 'superseded'].includes(invStatusLower)
    ) {
      return { success: false, error: 'Cannot pay void, cancelled, refunded, or superseded invoice' };
    }

    if (invStatusLower === 'paid' || invoice.remainingBalanceCents <= 0) {
      return { success: false, error: 'Invoice is already settled in full' };
    }

    if (!Number.isFinite(data.amountCents) || data.amountCents <= 0) {
      return { success: false, error: 'Payment amount must be greater than zero cents' };
    }

    if (Math.round(data.amountCents) > invoice.remainingBalanceCents) {
      return {
        success: false,
        error: `Payment amount of ${data.amountCents} cents exceeds remaining balance of ${invoice.remainingBalanceCents} cents`,
      };
    }

    const paymentAmountCents = Math.round(data.amountCents);
    const completedForInvoice = this.data.payments.filter(
      (p) => p.invoiceId === invoice.id && p.status === 'Completed'
    );
    const vatAllocation = allocateVatAcrossInstallments(
      invoice.totalAmountCents,
      invoice.vatAmountCents,
      [
        ...completedForInvoice.map((p) => ({
          id: p.id,
          amountCents: p.amountCents,
          paymentStatus: 'success',
          persistedAllocatedVatCents: p.allocatedVatCents ?? null,
        })),
        {
          id: 'pending_gateway_payment',
          amountCents: paymentAmountCents,
          paymentStatus: 'success',
        },
      ],
    );
    const allocatedVatCents = vatAllocation.allocatedVatByPaymentId['pending_gateway_payment'] ?? 0;

    const previousBalanceCents = invoice.remainingBalanceCents;
    const newRemainingBalanceCents = Math.max(0, previousBalanceCents - paymentAmountCents);
    const newAmountPaidCents = invoice.amountPaidCents + paymentAmountCents;

    const now = new Date().toISOString();
    const receiptSeq = this.data.payments.length + 1;
    const currentYear = new Date().getFullYear();
    const receiptNumber = `RCT-${currentYear}-${String(receiptSeq).padStart(3, '0')}`;

    const normalizedProvider: 'Paystack' | 'Standard' | 'Stripe' =
      (data.provider || '').toLowerCase() === 'standard' ? 'Standard' :
      (data.provider || '').toLowerCase() === 'stripe' ? 'Stripe' : 'Paystack';

    const paymentRecord: PaymentRecord = {
      id: `pay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      receiptNumber,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      clientId: invoice.clientId,
      clientBusiness: invoice.clientBusiness,
      amountCents: paymentAmountCents,
      allocatedVatCents,
      currency: invoice.currency || 'ZAR',
      paymentMethod: 'Online Gateway',
      gatewayProvider: normalizedProvider,
      gatewayTransactionId: cleanTxnId,
      status: 'Completed',
      notes: `Automated instant gateway reconciliation (Txn: ${cleanTxnId}).`,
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
      invoice.paymentMethod = `Online Gateway (${cleanTxnId})`;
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
      description: `Automated online payment of R ${(paymentAmountCents / 100).toLocaleString()} reconciled for ${invoice.invoiceNumber} (Txn: ${cleanTxnId})`,
      metadata: { receiptNumber, eventId: data.eventId, allocatedVatCents },
    });

    // Check & trigger affiliate commission if client was referred
    this.triggerAffiliateCommissionForPayment(paymentRecord, invoice);

    // Trigger Path A Direct Order fulfillment if invoice is for a direct order
    const fulfillment = this.fulfillDirectOrderOnPayment(invoice.id, paymentRecord);

    this.save();
    return {
      success: true,
      payment: paymentRecord,
      clientInviteToken: fulfillment?.client?.portalInviteToken,
    };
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
    const invoices = this.data.invoices.filter((i) => !['Void', 'Superseded', 'Refunded'].includes(i.status));
    const totalInvoicedCents = invoices.reduce((sum, i) => sum + (i.totalAmountCents || 0), 0);
    const activePayments = this.data.payments.filter((p) => p.status === 'Completed');
    const totalCollectedCents = activePayments.reduce((sum, p) => sum + (p.amountCents || 0), 0);
    const totalOutstandingCents = invoices.reduce((sum, i) => sum + (i.remainingBalanceCents || 0), 0);

    const now = new Date().toISOString().split('T')[0];
    const overdueInvoices = invoices.filter((i) => i.remainingBalanceCents > 0 && i.dueDate < now);
    const overdueTotalCents = overdueInvoices.reduce((sum, i) => sum + (i.remainingBalanceCents || 0), 0);

    const eftPayments = activePayments.filter((p) => p.paymentMethod === 'EFT');
    const gatewayPayments = activePayments.filter((p) => p.paymentMethod === 'Online Gateway');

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

  public approveDeliverable(
    clientId: string,
    projectId: string,
    deliverableId: string,
    approvedBy?: string
  ): { success: boolean; deliverable?: ProjectDeliverable; error?: string } {
    const project = this.getProject(clientId, projectId);
    if (!project) return { success: false, error: 'Project not found' };

    const del = project.deliverables.find((d) => d.id === deliverableId);
    if (!del) return { success: false, error: 'Deliverable not found' };

    del.status = 'approved';
    del.approvedAt = new Date().toISOString();
    if (approvedBy) {
      (del as any).approvedBy = approvedBy;
    }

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
      status: 'open',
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

    ticket.status = 'in_progress';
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

  public getClientInvoiceById(clientId: string, invoiceId: string): ClientInvoice | null {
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

  public getUserById(id: string): UserProfile | null {
    const user = this.data.users.find((u) => u.id === id);
    if (!user) return null;
    return user;
  }

  public getAllClients(): UserProfile[] {
    return this.data.users.filter((u) => u.role === 'client');
  }

  public getClientOwnershipIds(clientId: string): string[] {
    const ids = clientId ? [clientId] : [];
    const client = this.data.clients.find((c) => c.id === clientId || c.userId === clientId);
    if (client) {
      if (client.id && !ids.includes(client.id)) ids.push(client.id);
      if (client.userId && !ids.includes(client.userId)) ids.push(client.userId);
    }
    return ids;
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
      senderRole: 'admin',
      message: message.trim(),
      timestamp: now,
    });

    ticket.status = 'waiting_on_client';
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

  public updateTicketStatus(
    ticketId: string,
    status: SupportTicket['status']
  ): { success: boolean; ticket?: SupportTicket; error?: string } {
    const ticket = this.data.tickets.find((item) => item.id === ticketId);
    if (!ticket) return { success: false, error: 'Ticket not found' };

    ticket.status = status;
    ticket.updatedAt = new Date().toISOString();
    this.data.activities.unshift({
      id: `act_${Date.now()}`,
      clientId: ticket.clientId,
      action: status === 'resolved' || status === 'closed' ? 'Support Ticket Resolved' : 'Support Ticket Reopened',
      description: `Support ticket ${ticket.ticketNumber} status changed to ${status.replace(/_/g, ' ')}.`,
      timestamp: ticket.updatedAt,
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
    const pendingTickets = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed');
    const urgentTickets = pendingTickets.filter((t) => t.priority === 'high' || t.priority === 'critical');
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
    fullName?: string;
    contactName?: string;
    email: string;
    phone?: string;
    businessName?: string;
    requestedService?: string;
    serviceInterested?: string;
    budgetRange?: string;
    websiteUrl?: string;
    requirements?: string;
    notes?: string;
    internalNotes?: string;
    preferredContactMethod?: string;
    sourcePage?: string;
    source?: string;
    leadSource?: string;
    status?: string;
    pipelineStage?: string;
    dealValueCents?: number;
    probabilityPercent?: number;
    assignedAdminId?: string | null;
    assignedTo?: string | null;
    leadType?: 'management' | 'design' | 'project';
    referralCode?: string;
  }): { success: boolean; lead?: ManagementLead; error?: string } {
    const contactName = (data.fullName || data.contactName || '').trim();
    const cleanEmail = (data.email || '').toLowerCase().trim();
    const serviceName = (data.requestedService || data.serviceInterested || 'Managed Hosting').trim();
    if (!contactName || !cleanEmail) {
      return { success: false, error: 'Contact name and email address are required.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    const stageCheck = normalizeToCanonicalStage(data.pipelineStage || data.status || 'new');
    if (!stageCheck.valid) {
      return { success: false, error: stageCheck.error };
    }

    const rawDeal = data.dealValueCents ?? (data as any).deal_value_cents;
    let dealValueCents = 0;
    if (rawDeal !== undefined && rawDeal !== null && rawDeal !== '') {
      const parsedDeal = Number(rawDeal);
      if (!Number.isFinite(parsedDeal) || parsedDeal < 0) {
        return { success: false, error: 'Deal value must be a non-negative integer in cents.' };
      }
      dealValueCents = Math.round(parsedDeal);
    }

    const rawProb = data.probabilityPercent ?? (data as any).probability_percent;
    let probabilityPercent = STAGE_DEFAULT_PROBABILITY[stageCheck.canonicalStage];
    if (rawProb !== undefined && rawProb !== null && rawProb !== '') {
      const parsedProb = Number(rawProb);
      if (!Number.isFinite(parsedProb) || parsedProb < 0 || parsedProb > 100) {
        return { success: false, error: 'Probability percent must be between 0 and 100.' };
      }
      probabilityPercent = Math.round(parsedProb);
    }

    const assignedId = data.assignedAdminId ?? data.assignedTo ?? null;
    const assignedUser = assignedId ? this.data.users.find((u) => u.id === assignedId) : undefined;

    const now = new Date().toISOString();
    const leadId = `lead_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const cleanRefCode = data.referralCode ? String(data.referralCode).toUpperCase().trim() : undefined;
    const resolvedSource = cleanRefCode
      ? 'affiliate'
      : String(data.leadSource || data.source || 'direct').trim().toLowerCase() || 'direct';

    const newLead: ManagementLead = {
      id: leadId,
      fullName: contactName,
      contactName,
      email: cleanEmail,
      normalizedEmail: cleanEmail,
      phone: (data.phone || '').trim(),
      businessName: data.businessName?.trim() || undefined,
      requestedService: serviceName,
      serviceInterested: serviceName,
      budgetRange: data.budgetRange?.trim() || undefined,
      dealValueCents,
      dealValueRands: Math.round(dealValueCents / 100),
      probabilityPercent,
      websiteUrl: data.websiteUrl?.trim() || undefined,
      requirements: (data.requirements || '').trim(),
      preferredContactMethod: data.preferredContactMethod || 'Email',
      status: stageCheck.canonicalStage,
      pipelineStage: stageCheck.canonicalStage,
      assignedAdminId: assignedId || undefined,
      assignedAdminName: assignedUser?.fullName || undefined,
      sourcePage: data.sourcePage || '/managed-hosting',
      leadType: data.leadType || 'management',
      internalNotes: data.internalNotes ?? data.notes ?? '',
      notes: data.internalNotes ?? data.notes ?? '',
      agreementStatus: 'none',
      paymentStatus: 'none',
      referralCode: cleanRefCode,
      source: resolvedSource,
      leadSource: resolvedSource,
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
      description: `New lead created for ${newLead.fullName} (${newLead.requestedService})`,
      metadata: { requestedService: newLead.requestedService, businessName: newLead.businessName, toStage: newLead.status },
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
    source?: string;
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
      const stageCheck = normalizeToCanonicalStage(query.status);
      if (stageCheck.valid) {
        leads = leads.filter((l) => l.status === stageCheck.canonicalStage);
      } else {
        leads = [];
      }
    }

    if ((query as any)?.source === 'affiliate') {
      leads = leads.filter((l) => Boolean((l as any).affiliateId || (l as any).referralCode));
    } else if ((query as any)?.source === 'direct') {
      leads = leads.filter((l) => !(l as any).affiliateId && !(l as any).referralCode);
    }

    const sortBy = query?.sortBy || 'createdAt';
    const sortOrder = query?.sortOrder === 'asc' ? 1 : -1;

    leads.sort((a: any, b: any) => {
      if (sortBy === 'fullName') return a.fullName.localeCompare(b.fullName) * sortOrder;
      if (sortBy === 'businessName') return (a.businessName || '').localeCompare(b.businessName || '') * sortOrder;
      if (sortBy === 'status') return a.status.localeCompare(b.status) * sortOrder;
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * sortOrder;
    });

    const normalizedAll = this.data.managementLeads.map((l: any) => {
      const check = normalizeToCanonicalStage(l.status || l.pipelineStage);
      return { ...l, status: check.valid ? check.canonicalStage : 'new' };
    });

    const page = Math.max(1, query?.page || 1);
    const limit = Math.max(1, query?.limit || 20);
    const totalCount = leads.length;
    const startIndex = (page - 1) * limit;
    const paginated = leads.slice(startIndex, startIndex + limit).map((l: any) => {
      const check = normalizeToCanonicalStage(l.status || l.pipelineStage);
      const canonicalStatus = check.valid ? check.canonicalStage : 'new';
      let affName = l.affiliateName;
      if (!affName && l.affiliateId) {
        const aff = this.data.affiliates.find((a) => a.id === l.affiliateId);
        if (aff) affName = aff.fullName;
      }
      const assignedUser = l.assignedAdminId ? this.data.users.find((u) => u.id === l.assignedAdminId) : null;
      const dealCents = sanitizeDealValueCents(l.dealValueCents);
      const probPct = resolveCanonicalProbabilityPercent(l.probabilityPercent, canonicalStatus);
      const leadFollowups = (this.data.followups || []).filter(
        (f: any) => f.leadId === l.id && (f.status ? isOpenFollowupStatus(f.status) : !f.completed)
      );
      const nextFollowupAt =
        leadFollowups.length > 0
          ? leadFollowups
              .map((f: any) => f.scheduledAt)
              .filter(Boolean)
              .sort((a: string, b: string) => new Date(a).getTime() - new Date(b).getTime())[0] || null
          : null;
      const nowMs = Date.now();
      const overdueFollowupsCount = leadFollowups.filter(
        (f: any) => f.scheduledAt && !Number.isNaN(new Date(f.scheduledAt).getTime()) && new Date(f.scheduledAt).getTime() < nowMs
      ).length;

      return {
        ...l,
        contactName: l.contactName || l.fullName,
        serviceInterested: l.serviceInterested || l.requestedService,
        status: canonicalStatus,
        pipelineStage: canonicalStatus,
        dealValueCents: dealCents,
        dealValueRands: Math.round(dealCents / 100),
        probabilityPercent: probPct,
        assignedTo: l.assignedAdminId || null,
        assignedAdminName: l.assignedAdminName || assignedUser?.fullName || null,
        affiliateName: affName || null,
        source: (l.affiliateId || l.referralCode || l.source === 'affiliate') ? 'affiliate' : (l.source || 'direct'),
        leadSource: (l.affiliateId || l.referralCode || l.source === 'affiliate') ? 'affiliate' : (l.source || 'direct'),
        nextFollowupAt,
        openFollowupsCount: leadFollowups.length,
        overdueFollowupsCount,
      };
    });

    const {
      openPipelineCount,
      openPipelineValueCents,
      wonDealValueCents,
      weightedPipelineValueCents,
      openLeadIds,
    } = computeCanonicalPipelineMetrics(normalizedAll);
    const leadsRequiringFollowupCount = new Set(
      (this.data.followups || [])
        .filter(
          (f: any) =>
            f.leadId &&
            openLeadIds.has(f.leadId) &&
            (f.status ? isOpenFollowupStatus(f.status) : !f.completed)
        )
        .map((f: any) => f.leadId)
    ).size;

    return {
      leads: paginated,
      totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit),
      metrics: {
        totalLeads: normalizedAll.length,
        openPipelineCount,
        newLeads: normalizedAll.filter((l) => l.status === 'new').length,
        contactedLeads: normalizedAll.filter((l) => l.status === 'contacted').length,
        discoveryLeads: normalizedAll.filter((l) => l.status === 'discovery').length,
        proposalLeads: normalizedAll.filter((l) => l.status === 'proposal').length,
        negotiationLeads: normalizedAll.filter((l) => l.status === 'negotiation').length,
        wonLeads: normalizedAll.filter((l) => l.status === 'won').length,
        lostLeads: normalizedAll.filter((l) => l.status === 'lost').length,
        leadsRequiringFollowupCount,
        openPipelineValueCents,
        wonDealValueCents,
        weightedPipelineValueCents,
        discussionLeads: normalizedAll.filter((l) => l.status === 'discovery' || l.status === 'contacted').length,
        approvedLeads: normalizedAll.filter((l) => l.status === 'proposal').length,
        activeClients: normalizedAll.filter((l) => l.status === 'won').length,
      },
    };
  }

  public getManagementLead(id: string) {
    const lead = this.data.managementLeads.find((l) => l.id === id);
    if (!lead) return null;

    const stageCheck = normalizeToCanonicalStage(lead.status || (lead as any).pipelineStage);
    const canonicalStatus = stageCheck.valid ? stageCheck.canonicalStage : 'new';
    const assignedUser = lead.assignedAdminId ? this.data.users.find((u) => u.id === lead.assignedAdminId) : null;
    const dealCents = sanitizeDealValueCents(lead.dealValueCents);
    const probPct = resolveCanonicalProbabilityPercent(lead.probabilityPercent, canonicalStatus);

    const hydratedLead = {
      ...lead,
      contactName: (lead as any).contactName || lead.fullName,
      serviceInterested: (lead as any).serviceInterested || lead.requestedService,
      status: canonicalStatus,
      pipelineStage: canonicalStatus,
      dealValueCents: dealCents,
      dealValueRands: Math.round(dealCents / 100),
      probabilityPercent: probPct,
      assignedAdminName: lead.assignedAdminName || assignedUser?.fullName || null,
      assignedAdmin: assignedUser
        ? { id: assignedUser.id, fullName: assignedUser.fullName, email: assignedUser.email, role: assignedUser.role }
        : null,
    };

    const client = lead.convertedClientId
      ? this.data.clients.find((c) => c.id === lead.convertedClientId)
      : this.data.clients.find((c) => c.email.toLowerCase() === lead.email.toLowerCase());

    const invitations = this.data.invitations.filter((i) => i.leadId === lead.id || (client && i.clientId === client.id));
    const services = client ? this.data.managementServices.filter((s) => s.clientId === client.id) : [];
    const invoices = client ? this.data.invoices.filter((inv) => inv.clientId === client.id) : [];
    const followups = (this.data.followups || []).filter((f: any) => f.leadId === lead.id);
    const allLogs = this.data.auditLogs.filter((a: any) => a.targetId === lead.id);
    const stageHistory = allLogs
      .filter((a: any) => a.action === 'LEAD_STATUS_UPDATED' || a.action === 'LEAD_STAGE_UPDATED')
      .map((a: any) => ({
        id: a.id,
        leadId: lead.id,
        fromStage: a.metadata?.oldStatus || a.metadata?.previousStage || null,
        toStage: a.metadata?.newStatus || a.metadata?.newStage || canonicalStatus,
        previous_stage: a.metadata?.oldStatus || a.metadata?.previousStage || null,
        new_stage: a.metadata?.newStatus || a.metadata?.newStage || canonicalStatus,
        changedBy: a.actorId || null,
        reason: a.metadata?.reason || null,
        actorName: a.actorName || 'Administrator',
        actor_name: a.actorName || 'Administrator',
        createdAt: a.timestamp,
        created_at: a.timestamp,
      }));
    const activities = allLogs.filter(
      (a: any) => a.action !== 'LEAD_STATUS_UPDATED' && a.action !== 'LEAD_STAGE_UPDATED'
    );
    const affiliate = lead.affiliateId
      ? this.data.affiliates.find((a) => a.id === lead.affiliateId) || null
      : null;

    return {
      lead: hydratedLead,
      client: client || null,
      invitations,
      invitation: invitations[0] || null,
      services,
      invoices,
      followups,
      stageHistory,
      activities,
      affiliate,
    };
  }

  public updateManagementLead(
    id: string,
    updates: Partial<ManagementLead> & {
      status?: string;
      pipelineStage?: string;
      pipeline_stage?: string;
      contactName?: string;
      serviceInterested?: string;
      notes?: string;
      reason?: string;
      assignedTo?: string | null;
      leadSource?: string;
    },
    adminUser: { id: string; fullName: string }
  ): { success: boolean; lead?: ManagementLead; error?: string } {
    const lead = this.data.managementLeads.find((l) => l.id === id);
    if (!lead) return { success: false, error: 'Lead not found.' };

    const rawStage = updates.status ?? updates.pipelineStage ?? updates.pipeline_stage;
    let nextStatus: CanonicalPipelineStage | undefined;
    let legacyStageRecorded: string | undefined;

    if (rawStage !== undefined && rawStage !== null && String(rawStage).trim() !== '') {
      const stageCheck = normalizeToCanonicalStage(rawStage);
      if (!stageCheck.valid) {
        return { success: false, error: stageCheck.error };
      }
      nextStatus = stageCheck.canonicalStage;
      legacyStageRecorded = stageCheck.legacyStage;
    }

    const oldStatus = lead.status;
    const oldProbability = lead.probabilityPercent;
    const oldConvertedClientId = lead.convertedClientId;

    // Protect converted_client_id from generic PATCH mutations
    const requestedConverted = updates.convertedClientId ?? (updates as any).converted_client_id;
    if (requestedConverted !== undefined) {
      const normReq = requestedConverted === null || requestedConverted === '' ? null : String(requestedConverted).trim();
      const normExisting = oldConvertedClientId ?? null;
      if (normReq !== normExisting) {
        return {
          success: false,
          error:
            'converted_client_id is managed exclusively by atomic lead conversion and cannot be set or modified via generic lead updates.',
        };
      }
    }

    // Validate commercial inputs before mutating state
    const rawDealInput = updates.dealValueCents ?? (updates as any).deal_value_cents;
    let validatedDealCents: number | undefined;
    if (rawDealInput !== undefined) {
      if (rawDealInput === null) {
        validatedDealCents = 0;
      } else {
        const parsedDeal = Number(rawDealInput);
        if (!Number.isFinite(parsedDeal) || parsedDeal < 0) {
          return { success: false, error: 'Deal value must be a non-negative number in cents.' };
        }
        validatedDealCents = Math.round(parsedDeal);
      }
    }

    const rawProbInput = updates.probabilityPercent ?? (updates as any).probability_percent;
    let validatedProbPct: number | undefined;
    if (rawProbInput !== undefined) {
      if (rawProbInput === null) {
        const targetStage = nextStatus || (normalizeToCanonicalStage(oldStatus).valid ? normalizeToCanonicalStage(oldStatus).canonicalStage : 'new');
        validatedProbPct = STAGE_DEFAULT_PROBABILITY[targetStage as CanonicalPipelineStage] ?? 20;
      } else {
        const parsedProb = Number(rawProbInput);
        if (!Number.isFinite(parsedProb) || parsedProb < 0 || parsedProb > 100) {
          return { success: false, error: 'Probability percent must be a number between 0 and 100.' };
        }
        validatedProbPct = Math.round(parsedProb);
      }
    }

    const now = new Date().toISOString();

    if (nextStatus === 'won') {
      const cleanEmail = (updates.email || lead.email || '').toLowerCase().trim();
      let client = oldConvertedClientId
        ? this.data.clients.find((c) => c.id === oldConvertedClientId)
        : undefined;
      if (!client && !cleanEmail) {
        return { success: false, error: 'Cannot convert lead to client profile without a valid email address.' };
      }
      if (!client) {
        client = this.data.clients.find((c) => c.email.toLowerCase().trim() === cleanEmail);
      }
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
          portalStatus: 'Not Invited',
          internalNotes: `Converted from management lead (${lead.requestedService}). ${lead.internalNotes || ''}`.trim(),
          createdAt: now,
          updatedAt: now,
        };
        this.data.clients.unshift(client);
      } else if (client.status === 'Lead') {
        client.status = 'Active';
        client.updatedAt = now;
      }
      lead.convertedClientId = oldConvertedClientId || client.id;
    }

    if (nextStatus) {
      lead.status = nextStatus;
      (lead as any).pipelineStage = nextStatus;
      if (nextStatus === 'won' && validatedProbPct === undefined) lead.probabilityPercent = 100;
      if (nextStatus === 'lost' && validatedProbPct === undefined) lead.probabilityPercent = 0;
    }
    if (legacyStageRecorded) {
      lead.metadata = sanitizeLeadMetadata({ ...(lead.metadata || {}), legacy_stage: legacyStageRecorded });
    }
    if (updates.fullName !== undefined || updates.contactName !== undefined) {
      const nextName = String(updates.fullName ?? updates.contactName ?? '').trim();
      if (nextName) {
        lead.fullName = nextName;
        (lead as any).contactName = nextName;
      }
    }
    if (updates.businessName !== undefined) lead.businessName = updates.businessName?.trim() || undefined;
    if (updates.email !== undefined && String(updates.email).trim()) {
      lead.email = String(updates.email).toLowerCase().trim();
      lead.normalizedEmail = lead.email;
    }
    if (updates.phone !== undefined) lead.phone = String(updates.phone || '').trim();
    if (updates.requestedService !== undefined || updates.serviceInterested !== undefined) {
      const svc = String(updates.requestedService ?? updates.serviceInterested ?? '').trim();
      if (svc) {
        lead.requestedService = svc;
        (lead as any).serviceInterested = svc;
      }
    }
    if (updates.budgetRange !== undefined) (lead as any).budgetRange = updates.budgetRange?.trim() || undefined;
    if (updates.websiteUrl !== undefined) lead.websiteUrl = updates.websiteUrl?.trim() || undefined;
    if (updates.requirements !== undefined) lead.requirements = String(updates.requirements || '').trim();
    if (updates.preferredContactMethod !== undefined) lead.preferredContactMethod = updates.preferredContactMethod;
    if (updates.source !== undefined || updates.leadSource !== undefined) {
      const src = String(updates.source ?? updates.leadSource ?? '').trim().toLowerCase();
      if (src) {
        lead.source = src;
        (lead as any).leadSource = src;
      }
    }
    if (updates.internalNotes !== undefined || updates.notes !== undefined) {
      const noteText = String(updates.internalNotes ?? updates.notes ?? '');
      lead.internalNotes = noteText;
      (lead as any).notes = noteText;
    }
    if (updates.agreementStatus) lead.agreementStatus = updates.agreementStatus;
    if (updates.paymentStatus) lead.paymentStatus = updates.paymentStatus;
    if (validatedDealCents !== undefined) {
      lead.dealValueCents = validatedDealCents;
      (lead as any).dealValueRands = Math.round(lead.dealValueCents / 100);
    }
    if (validatedProbPct !== undefined) {
      lead.probabilityPercent = validatedProbPct;
    }
    if (updates.lostReason !== undefined || updates.reason !== undefined) {
      const lr = String(updates.lostReason ?? updates.reason ?? '').trim();
      if (lr) {
        lead.lostReason = lr;
        lead.metadata = sanitizeLeadMetadata({ ...(lead.metadata || {}), lostReason: lr });
      }
    }
    if (updates.assignedAdminId !== undefined || updates.assignedTo !== undefined) {
      const nextAssigned = updates.assignedAdminId ?? updates.assignedTo;
      if (!nextAssigned || nextAssigned === 'unassigned') {
        lead.assignedAdminId = undefined;
        lead.assignedAdminName = undefined;
      } else {
        const adm = this.data.users.find((u) => u.id === nextAssigned);
        lead.assignedAdminId = nextAssigned;
        lead.assignedAdminName = updates.assignedAdminName || adm?.fullName || adminUser.fullName;
      }
    }
    if (updates.contactedAt) lead.contactedAt = updates.contactedAt;
    lead.updatedAt = now;

    if (nextStatus && nextStatus !== oldStatus) {
      this.addAuditLog({
        actorId: adminUser.id,
        actorName: adminUser.fullName,
        actorRole: 'admin',
        targetType: 'lead' as any,
        targetId: lead.id,
        action: 'LEAD_STAGE_UPDATED',
        description: `Updated status for ${lead.fullName} from '${oldStatus}' to '${lead.status}'`,
        metadata: { oldStatus, newStatus: lead.status, previousProbability: oldProbability, reason: updates.reason || null },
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
    lead.status = 'proposal';
    lead.approvedAt = now;
    lead.approvedBy = adminUser.fullName;
    lead.metadata = sanitizeLeadMetadata({
      ...(lead.metadata || {}),
      approvedAt: now,
      approvedBy: adminUser.fullName,
    });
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

    if (!['proposal', 'negotiation', 'won'].includes(lead.status)) {
      return { success: false, error: 'Lead must be reviewed and approved by an administrator before issuing portal access.' };
    }

    const now = new Date().toISOString();
    const cleanEmail = (lead.email || '').toLowerCase().trim();
    if (!cleanEmail) {
      return { success: false, error: 'Cannot issue client invitation without a valid email address.' };
    }

    // 1. Locate existing client profile (prefer existing convertedClientId, else case-insensitive email)
    //    WITHOUT converting lead to 'won' and WITHOUT duplicating client profiles
    let client = lead.convertedClientId
      ? this.data.clients.find((c) => c.id === lead.convertedClientId)
      : undefined;
    if (!client) {
      client = this.data.clients.find((c) => c.email.toLowerCase().trim() === cleanEmail);
    }
    if (!client) {
      const clientId = `cli_${crypto.randomBytes(6).toString('hex')}`;
      client = {
        id: clientId,
        businessName: lead.businessName || lead.fullName,
        contactName: lead.fullName,
        email: cleanEmail,
        billingEmail: cleanEmail,
        phone: lead.phone,
        status: 'Lead',
        portalStatus: 'Invited',
        internalNotes: `Pending onboarding invitation (${lead.requestedService}). ${lead.internalNotes || ''}`.trim(),
        createdAt: now,
        updatedAt: now,
      };
      this.data.clients.unshift(client);
    }

    // 2. Generate secure, expiring single-use invite token (valid for 7 days)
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

    // Record invitation timestamp ONLY — never auto-convert lead to 'won' or alter pipeline stage
    lead.invitationSentAt = now;
    lead.metadata = sanitizeLeadMetadata({
      ...(lead.metadata || {}),
      invitationSentAt: now,
    });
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
      metadata: { expiresAt, leadId: lead.id, clientId: client.id, stageAtInvite: lead.status },
    });

    this.save();
    return { success: true, inviteLink, client };
  }

  public declineManagementLead(
    id: string,
    adminUser: { id: string; fullName: string },
    reason?: string
  ): { success: boolean; lead?: ManagementLead; error?: string } {
    const lead = this.data.managementLeads.find((l) => l.id === id);
    if (!lead) return { success: false, error: 'Lead not found.' };

    const existingNotes = lead.internalNotes || '';
    const timestamp = new Date().toISOString().split('T')[0];
    const declineNote = reason?.trim()
      ? `\n[Declined on ${timestamp} by ${adminUser.fullName}: ${reason.trim()}]`
      : `\n[Declined on ${timestamp} by ${adminUser.fullName}]`;

    lead.status = 'lost';
    lead.probabilityPercent = 0;
    if (reason?.trim()) {
      lead.lostReason = reason.trim();
      lead.metadata = sanitizeLeadMetadata({ ...(lead.metadata || {}), lostReason: reason.trim() });
    }
    lead.internalNotes = (existingNotes + declineNote).trim();
    lead.updatedAt = new Date().toISOString();

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'lead' as any,
      targetId: lead.id,
      action: 'LEAD_DECLINED',
      description: `Administrator ${adminUser.fullName} declined lead ${lead.fullName}${reason ? `: ${reason.trim()}` : ''}`,
      metadata: { leadId: lead.id, reason: reason?.trim() || null },
    });

    this.save();
    return { success: true, lead };
  }

  public deleteManagementLead(
    id: string,
    adminUser: { id: string; fullName: string }
  ): { success: boolean; message?: string; error?: string } {
    const idx = this.data.managementLeads.findIndex((l) => l.id === id);
    if (idx === -1) return { success: false, error: 'Lead not found.' };

    const lead = this.data.managementLeads[idx];
    this.data.managementLeads.splice(idx, 1);

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'lead' as any,
      targetId: lead.id,
      action: 'LEAD_DELETED',
      description: `Administrator ${adminUser.fullName} permanently deleted lead "${lead.fullName}" (${lead.email})`,
      metadata: { leadId: lead.id, fullName: lead.fullName, email: lead.email },
    });

    this.save();
    return { success: true, message: `Lead "${lead.fullName}" permanently deleted.` };
  }

  public bulkDeclineManagementLeads(
    leadIds: string[],
    adminUser: { id: string; fullName: string },
    reason?: string
  ): { success: boolean; updatedCount: number; failedCount: number; failedIds: string[]; message: string } {
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return { success: false, updatedCount: 0, failedCount: 0, failedIds: [], message: 'No leads selected.' };
    }

    const timestamp = new Date().toISOString().split('T')[0];
    const declineNote = reason?.trim()
      ? `\n[Bulk declined on ${timestamp} by ${adminUser.fullName}: ${reason.trim()}]`
      : `\n[Bulk declined on ${timestamp} by ${adminUser.fullName}]`;

    let updatedCount = 0;
    const failedIds: string[] = [];

    for (const id of leadIds) {
      const lead = this.data.managementLeads.find((l) => l.id === id);
      if (!lead) {
        failedIds.push(id);
        continue;
      }
      lead.status = 'lost';
      lead.probabilityPercent = 0;
      if (reason?.trim()) {
        lead.lostReason = reason.trim();
        lead.metadata = sanitizeLeadMetadata({ ...(lead.metadata || {}), lostReason: reason.trim() });
      }
      lead.internalNotes = ((lead.internalNotes || '') + declineNote).trim();
      lead.updatedAt = new Date().toISOString();
      updatedCount++;
    }

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'lead' as any,
      targetId: 'bulk',
      action: 'LEADS_BULK_DECLINED',
      description: `Administrator ${adminUser.fullName} bulk declined ${updatedCount} leads${reason ? `: ${reason.trim()}` : ''}`,
      metadata: { updatedCount, failedCount: failedIds.length, reason: reason?.trim() || null },
    });

    this.save();
    return {
      success: true,
      updatedCount,
      failedCount: failedIds.length,
      failedIds,
      message: `${updatedCount} lead${updatedCount === 1 ? '' : 's'} declined.`,
    };
  }

  public bulkDeleteManagementLeads(
    leadIds: string[],
    adminUser: { id: string; fullName: string }
  ): { success: boolean; deletedCount: number; failedCount: number; failedIds: string[]; message: string } {
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return { success: false, deletedCount: 0, failedCount: 0, failedIds: [], message: 'No leads selected.' };
    }

    let deletedCount = 0;
    const failedIds: string[] = [];

    for (const id of leadIds) {
      const idx = this.data.managementLeads.findIndex((l) => l.id === id);
      if (idx === -1) {
        failedIds.push(id);
        continue;
      }
      this.data.managementLeads.splice(idx, 1);
      deletedCount++;
    }

    this.addAuditLog({
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      actorRole: 'admin',
      targetType: 'lead' as any,
      targetId: 'bulk',
      action: 'LEADS_BULK_DELETED',
      description: `Administrator ${adminUser.fullName} bulk deleted ${deletedCount} leads`,
      metadata: { deletedCount, failedCount: failedIds.length },
    });

    this.save();
    return {
      success: true,
      deletedCount,
      failedCount: failedIds.length,
      failedIds,
      message: `${deletedCount} lead${deletedCount === 1 ? '' : 's'} permanently deleted.`,
    };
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

  public acceptInvitation(token: string, newPassword: string): { success: boolean; user?: UserProfile; sessionToken?: string; error?: string } {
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

    if (user) {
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
        createdAt: now,
      };
      this.data.users.push(user);
    }

    // Link user to client
    client.userId = user.id;
    client.portalStatus = 'Active';
    client.updatedAt = now;

    // Mark invitation accepted (portal access activated ONLY; does NOT convert lead to 'won' or activate paid services)
    invitation.status = 'accepted';
    invitation.acceptedAt = now;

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
    return { success: true, user, sessionToken };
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

  // ====================================================================
  // --- AFFILIATE PROGRAMME MANAGEMENT ---
  // ====================================================================

  public getAffiliateById(id: string): AffiliateRecord | undefined {
    if (!id) return undefined;
    const clean = id.toLowerCase().trim();
    return this.data.affiliates.find(
      (a) =>
        a.id === id ||
        a.normalizedEmail === clean ||
        (a.email && a.email.toLowerCase() === clean) ||
        (a.referralCode && a.referralCode.toLowerCase() === clean)
    );
  }

  public getAffiliateByEmail(email: string): AffiliateRecord | undefined {
    const clean = String(email || '').toLowerCase().trim();
    if (!clean) return undefined;
    return this.data.affiliates.find(
      (a) => (a.normalizedEmail || a.email || '').toLowerCase().trim() === clean
    );
  }

  public getAffiliateByCode(code: string): AffiliateRecord | undefined {
    const clean = code.toUpperCase().trim();
    return this.data.affiliates.find((a) => a.referralCode?.toUpperCase() === clean);
  }

  public getAffiliateByUserId(userId: string): AffiliateRecord | undefined {
    return this.data.affiliates.find((a) => a.userId === userId);
  }

  public linkAffiliateUserId(affiliateId: string, userId: string): boolean {
    const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
    if (!cleanUserId) return false;

    const affiliate = this.getAffiliateById(affiliateId);
    if (!affiliate) return false;

    // Never overwrite an existing conflicting userId
    if (affiliate.userId && affiliate.userId !== cleanUserId) {
      console.warn(
        `Security: Refused linking affiliate ${affiliate.id} to ${cleanUserId} due to conflicting userId ${affiliate.userId}.`
      );
      return false;
    }

    // Never link if another affiliate already owns this userId
    const conflict = this.getAffiliateByUserId(cleanUserId);
    if (conflict && conflict.id !== affiliate.id) {
      console.warn(
        `Security: Refused linking affiliate ${affiliate.id} to ${cleanUserId}; userId already belongs to affiliate ${conflict.id}.`
      );
      return false;
    }

    // Already linked to the same UUID — idempotent valid match
    if (affiliate.userId === cleanUserId) {
      return true;
    }

    affiliate.userId = cleanUserId;
    affiliate.updatedAt = new Date().toISOString();
    this.save();
    return true;
  }

  public createAffiliateApplication(data: {
    fullName: string;
    email: string;
    whatsapp: string;
    country?: string;
    businessName?: string;
    promotionalPlatform: string;
    promotionalUrl?: string;
    audienceSize?: string;
    audienceDescription?: string;
    promotionStrategy?: string;
    preferredContactMethod?: string;
    termsAccepted?: boolean;
  }): { success: boolean; affiliate?: AffiliateRecord; error?: string } {
    if (!data.fullName?.trim() || !data.email?.trim() || !data.whatsapp?.trim() || !data.promotionalPlatform?.trim()) {
      return { success: false, error: 'Full name, email address, WhatsApp number, and primary promotional platform are required.' };
    }

    if (data.termsAccepted === false) {
      return { success: false, error: 'You must accept the affiliate programme terms and conditions to submit an application.' };
    }

    const cleanEmail = data.email.toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    const existing = this.getAffiliateByEmail(cleanEmail);
    if (existing) {
      return {
        success: false,
        error: 'An affiliate application or account with this email address already exists. Please sign in or contact operations.',
      };
    }

    const now = new Date().toISOString();
    const affiliateId = `aff_${crypto.randomBytes(6).toString('hex')}`;
    
    // Generate unique referral code (e.g. AVIO-8K2M9P)
    let referralCode = `AVIO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    while (this.getAffiliateByCode(referralCode)) {
      referralCode = `AVIO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    }

    const newAffiliate: AffiliateRecord = {
      id: affiliateId,
      fullName: data.fullName.trim(),
      email: data.email.trim(),
      normalizedEmail: cleanEmail,
      whatsapp: data.whatsapp.trim(),
      country: data.country?.trim() || 'South Africa',
      businessName: data.businessName?.trim() || undefined,
      promotionalPlatform: data.promotionalPlatform.trim(),
      promotionalUrl: data.promotionalUrl?.trim() || undefined,
      audienceSize: data.audienceSize?.trim() || undefined,
      audienceDescription: data.audienceDescription?.trim() || undefined,
      promotionStrategy: data.promotionStrategy?.trim() || undefined,
      preferredContactMethod: data.preferredContactMethod?.trim() || 'Email',
      termsAccepted: data.termsAccepted !== undefined ? data.termsAccepted : true,
      referralCode,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    };

    this.data.affiliates.unshift(newAffiliate);

    this.addAuditLog({
      actorId: 'public_affiliate_applicant',
      actorName: newAffiliate.fullName,
      actorRole: 'client',
      targetType: 'portal' as any,
      targetId: newAffiliate.id,
      action: 'AFFILIATE_APPLICATION_SUBMITTED',
      description: `New affiliate application submitted by ${newAffiliate.fullName} (${newAffiliate.email}) for platform: ${newAffiliate.promotionalPlatform}`,
      metadata: { referralCode: newAffiliate.referralCode, platform: newAffiliate.promotionalPlatform },
    });

    this.save();
    return { success: true, affiliate: newAffiliate };
  }

  public updateAffiliateStatus(
    id: string,
    status: 'Approved' | 'Rejected' | 'Suspended',
    reviewNotes?: string,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; affiliate?: AffiliateRecord; error?: string } {
    const affiliate = this.getAffiliateById(id);
    if (!affiliate) return { success: false, error: 'Affiliate not found.' };

    const oldStatus = affiliate.status;
    const now = new Date().toISOString();

    affiliate.status = status;
    if (reviewNotes !== undefined) {
      affiliate.reviewNotes = reviewNotes;
    }
    affiliate.updatedAt = now;

    if (status === 'Approved') {
      affiliate.approvedAt = now;
      affiliate.approvedBy = adminUser?.fullName || 'Administrator';
      if (!affiliate.referralCode) {
        let code = `AVIO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        while (this.getAffiliateByCode(code)) {
          code = `AVIO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        }
        affiliate.referralCode = code;
      }
    }

    this.addAuditLog({
      actorId: adminUser?.id || 'admin_console',
      actorName: adminUser?.fullName || 'Administrator',
      actorRole: 'admin',
      targetType: 'portal' as any,
      targetId: affiliate.id,
      action: 'AFFILIATE_STATUS_UPDATED',
      description: `Updated affiliate status for ${affiliate.fullName} from '${oldStatus}' to '${status}'`,
      metadata: { oldStatus, newStatus: status, referralCode: affiliate.referralCode },
    });

    this.save();
    return { success: true, affiliate };
  }

  public updateAffiliateNotes(
    id: string,
    notes: string,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; affiliate?: AffiliateRecord; error?: string } {
    const affiliate = this.getAffiliateById(id);
    if (!affiliate) return { success: false, error: 'Affiliate not found.' };

    affiliate.reviewNotes = notes;
    affiliate.updatedAt = new Date().toISOString();

    this.addAuditLog({
      actorId: adminUser?.id || 'admin_console',
      actorName: adminUser?.fullName || 'Administrator',
      actorRole: 'admin',
      targetType: 'portal' as any,
      targetId: affiliate.id,
      action: 'AFFILIATE_NOTES_UPDATED',
      description: `Updated review notes for affiliate ${affiliate.fullName}`,
    });

    this.save();
    return { success: true, affiliate };
  }

  public updateAffiliatePayoutDetails(
    affiliateId: string,
    details: {
      bankName: string;
      accountHolder: string;
      accountNumber: string;
      branchCode: string;
      accountType?: string;
    }
  ): { success: boolean; affiliate?: AffiliateRecord; error?: string } {
    const affiliate = this.getAffiliateById(affiliateId);
    if (!affiliate) return { success: false, error: 'Affiliate not found.' };

    if (!details.bankName?.trim() || !details.accountHolder?.trim() || !details.accountNumber?.trim() || !details.branchCode?.trim()) {
      return { success: false, error: 'Bank name, account holder, account number, and branch code are required.' };
    }

    affiliate.payoutBankName = details.bankName.trim();
    affiliate.payoutAccountHolder = details.accountHolder.trim();
    // Encrypt account number using AES-256-GCM before saving
    affiliate.payoutAccountNumber = encryptBankAccountNumber(details.accountNumber);
    affiliate.payoutBranchCode = details.branchCode.trim();
    if (details.accountType) affiliate.payoutAccountType = details.accountType.trim();
    affiliate.updatedAt = new Date().toISOString();

    this.addAuditLog({
      actorId: affiliate.id,
      actorName: affiliate.fullName,
      actorRole: 'client',
      targetType: 'portal' as any,
      targetId: affiliate.id,
      action: 'AFFILIATE_PAYOUT_DETAILS_UPDATED',
      description: `Affiliate ${affiliate.fullName} updated EFT banking details (${details.bankName})`,
    });

    this.save();
    return { success: true, affiliate };
  }

  public trackAffiliateClick(
    referralCode: string,
    landingPage: string = '/',
    sessionRef?: string,
    ip?: string
  ): { success: boolean; affiliateId?: string; error?: string } {
    const cleanCode = referralCode?.toUpperCase()?.trim();
    if (!cleanCode) return { success: false, error: 'Missing referral code.' };

    const affiliate = this.getAffiliateByCode(cleanCode);
    if (!affiliate || affiliate.status !== 'Approved') {
      return { success: false, error: 'Invalid or inactive referral code.' };
    }

    const now = new Date();
    const expiryDays = this.data.affiliateSettings?.attributionWindowDays || 30;
    const attributionExpiry = new Date(now.getTime() + expiryDays * 24 * 60 * 60 * 1000).toISOString();

    const ipHash = ip ? crypto.createHash('sha256').update(ip).digest('hex').substring(0, 16) : undefined;

    const click: AffiliateClick = {
      id: `clk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      affiliateId: affiliate.id,
      referralCode: affiliate.referralCode,
      landingPage: landingPage || '/',
      sessionRef,
      ipHash,
      attributionExpiry,
      createdAt: now.toISOString(),
    };

    this.data.affiliateClicks.unshift(click);
    this.save();
    return { success: true, affiliateId: affiliate.id };
  }

  public recordAffiliateReferral(
    referralCode: string,
    lead: { id: string; name: string; email: string; service: string }
  ): { success: boolean; referral?: AffiliateReferral; error?: string } {
    const cleanCode = referralCode?.toUpperCase()?.trim();
    if (!cleanCode) return { success: false, error: 'Missing referral code.' };

    const affiliate = this.getAffiliateByCode(cleanCode);
    if (!affiliate || affiliate.status !== 'Approved') {
      return { success: false, error: 'Invalid or inactive referral code.' };
    }

    const cleanEmail = lead.email?.toLowerCase()?.trim();

    // Prevent self-referral where lead email matches affiliate email
    if (cleanEmail && affiliate.normalizedEmail === cleanEmail) {
      return { success: false, error: 'Self-referral is not permitted.' };
    }

    // First-touch inquiry attribution lock:
    // If this lead or this email has already been attributed to an affiliate, do NOT overwrite.
    const existing = this.data.affiliateReferrals.find(
      (r) => (lead.id && r.leadId === lead.id) || (cleanEmail && r.leadEmail?.toLowerCase() === cleanEmail)
    );
    if (existing) {
      return { success: true, referral: existing };
    }

    const now = new Date().toISOString();
    const referral: AffiliateReferral = {
      id: `ref_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      affiliateId: affiliate.id,
      referralCode: affiliate.referralCode,
      leadId: lead.id,
      leadName: lead.name,
      leadEmail: cleanEmail,
      serviceRequested: lead.service,
      status: 'Lead',
      referredAt: now,
      createdAt: now,
      updatedAt: now,
    };

    this.data.affiliateReferrals.unshift(referral);

    // Lock attribution directly on the management lead in operational memory
    const targetLead = this.data.managementLeads.find(
      (l) => (lead.id && l.id === lead.id) || (cleanEmail && l.normalizedEmail === cleanEmail)
    );
    if (targetLead) {
      (targetLead as any).affiliateId = affiliate.id;
      (targetLead as any).referralCode = affiliate.referralCode;
      (targetLead as any).affiliateName = affiliate.fullName;
      (targetLead as any).attributionLockedAt = now;
      (targetLead as any).source = 'affiliate';
    }

    this.addAuditLog({
      actorId: 'attribution_engine',
      actorName: 'Referral Engine',
      actorRole: 'system',
      targetType: 'portal' as any,
      targetId: referral.id,
      action: 'AFFILIATE_REFERRAL_LOCKED',
      description: `Inquiry from ${lead.name} attributed and locked to affiliate ${affiliate.fullName} (${affiliate.referralCode})`,
      metadata: { affiliateId: affiliate.id, referralCode: affiliate.referralCode, leadId: lead.id },
    });

    this.save();
    return { success: true, referral };
  }

  public linkReferralToClient(leadIdOrEmail: string, clientId: string): boolean {
    const clean = leadIdOrEmail.toLowerCase().trim();
    const referral = this.data.affiliateReferrals.find(
      (r) => r.leadId === leadIdOrEmail || r.leadEmail?.toLowerCase() === clean
    );
    if (referral) {
      referral.clientId = clientId;
      referral.status = 'In Discussion';
      referral.updatedAt = new Date().toISOString();
      this.save();
      return true;
    }
    return false;
  }

  public triggerAffiliateCommissionForPayment(
    paymentParam: any,
    invoiceParam?: any
  ): AffiliateCommission | null {
    try {
      if (this.data.affiliateSettings && this.data.affiliateSettings.programmeEnabled === false) {
        return null;
      }

      let paymentId = '';
      let invoiceId = '';
      let invoiceNumber = 'INV';
      let amountCents = 0;
      let allocatedVatCents: number | null = null;
      let clientEmail = '';
      let clientId = '';
      let vatRate = 0;

      if (invoiceParam) {
        paymentId = paymentParam.id || '';
        invoiceId = invoiceParam.id || '';
        invoiceNumber = invoiceParam.invoiceNumber || 'INV';
        amountCents = paymentParam.amountCents || 0;
        allocatedVatCents =
          paymentParam.allocatedVatCents !== undefined && paymentParam.allocatedVatCents !== null
            ? Number(paymentParam.allocatedVatCents)
            : null;
        vatRate =
          invoiceParam.vatRatePercent !== undefined && invoiceParam.vatRatePercent !== null
            ? Number(invoiceParam.vatRatePercent)
            : invoiceParam.vatRate !== undefined && invoiceParam.vatRate !== null
              ? Number(invoiceParam.vatRate)
              : 15;
        clientId = invoiceParam.clientId || '';
        clientEmail = invoiceParam.recipientEmail || '';
      } else if (paymentParam) {
        paymentId = paymentParam.paymentId || paymentParam.id || '';
        invoiceId = paymentParam.invoiceId || '';
        invoiceNumber = paymentParam.invoiceNumber || 'INV';
        amountCents = paymentParam.paymentAmountCents || paymentParam.amountCents || 0;
        allocatedVatCents =
          paymentParam.allocatedVatCents !== undefined && paymentParam.allocatedVatCents !== null
            ? Number(paymentParam.allocatedVatCents)
            : null;
        clientEmail = paymentParam.clientEmail || '';
        clientId = paymentParam.clientId || '';
        const foundInv = invoiceId ? this.data.invoices.find((i) => i.id === invoiceId) : null;
        if (foundInv) {
          invoiceNumber = foundInv.invoiceNumber || invoiceNumber;
          if (!clientId) clientId = foundInv.clientId || '';
          if (!clientEmail) clientEmail = foundInv.recipientEmail || '';
          vatRate =
            foundInv.vatRatePercent !== undefined && foundInv.vatRatePercent !== null
              ? Number(foundInv.vatRatePercent)
              : foundInv.vatRateBps !== undefined && foundInv.vatRateBps !== null
                ? bpsToVatPercent(Number(foundInv.vatRateBps))
                : 15;
        } else {
          vatRate =
            paymentParam.vatRatePercent !== undefined && paymentParam.vatRatePercent !== null
              ? Number(paymentParam.vatRatePercent)
              : paymentParam.vatRate !== undefined && paymentParam.vatRate !== null
                ? Number(paymentParam.vatRate)
                : 15;
        }
      }

      const invoiceClient = clientId ? this.data.clients.find((c) => c.id === clientId) : null;

      const referral = this.data.affiliateReferrals.find(
        (r) =>
          (clientId && r.clientId === clientId) ||
          (clientEmail && r.leadEmail?.toLowerCase() === clientEmail.toLowerCase()) ||
          (invoiceClient && r.leadEmail?.toLowerCase() === invoiceClient.email.toLowerCase()) ||
          (invoiceClient && invoiceClient.billingEmail && r.leadEmail?.toLowerCase() === invoiceClient.billingEmail.toLowerCase())
      );

      if (!referral) return null;

      const affiliate = this.getAffiliateById(referral.affiliateId);
      if (!affiliate || affiliate.status !== 'Approved') return null;

      const existingCommission = this.data.affiliateCommissions.find(
        (c) => c.paymentId === paymentId && c.affiliateId === affiliate.id
      );
      if (existingCommission) {
        (existingCommission as any).vatRatePercent = vatRate;
        (existingCommission as any).commissionRatePercent = Math.round((existingCommission.commissionRate || 0.20) * 100);
        return existingCommission;
      }

      const vatBps = parseVatBasisPoints(vatRate, 0).bps;
      const { netAmountCents: qualifyingAmountCents } = calculateCommissionBaseFromPayment({
        grossPaymentCents: amountCents,
        allocatedVatCents,
        vatRateBps: vatBps,
      });

      const commissionRate = this.data.affiliateSettings?.commissionRate || 0.20;
      const commissionAmountCents = calculateCommissionAmountBigInt(qualifyingAmountCents, commissionRate);

      if (commissionAmountCents <= 0) return null;

      const now = new Date().toISOString();
      const commission: AffiliateCommission = {
        id: `comm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        affiliateId: affiliate.id,
        referralId: referral.id,
        paymentId,
        invoiceId,
        invoiceNumber,
        qualifyingAmountCents,
        commissionRate,
        commissionAmountCents,
        currency: 'ZAR',
        status: 'Pending',
        createdAt: now,
        updatedAt: now,
      };

      (commission as any).vatRatePercent = vatRate;
      (commission as any).commissionRatePercent = Math.round(commissionRate * 100);

      this.data.affiliateCommissions.unshift(commission);

      referral.status = 'Active Client';
      if (!referral.convertedAt) {
        referral.convertedAt = now;
      }
      referral.updatedAt = now;

      this.addAuditLog({
        actorId: 'commission_engine',
        actorName: 'Commission Calculator',
        actorRole: 'system',
        targetType: 'payment' as any,
        targetId: commission.id,
        action: 'AFFILIATE_COMMISSION_GENERATED',
        description: `Generated ${Math.round(commissionRate * 100)}% affiliate commission of R ${(commissionAmountCents / 100).toLocaleString()} for ${affiliate.fullName}`,
        metadata: {
          affiliateId: affiliate.id,
          paymentId,
          qualifyingAmountCents,
          commissionAmountCents,
        },
      });

      this.save();
      return commission;
    } catch (err) {
      console.error('Error calculating affiliate commission:', err);
      return null;
    }
  }

  public getAffiliatePortalOverview(affiliateId: string) {
    const affiliate = this.getAffiliateById(affiliateId);
    if (!affiliate) return null;

    const clicks = this.data.affiliateClicks.filter((c) => c.affiliateId === affiliateId);
    const referrals = this.data.affiliateReferrals.filter((r) => r.affiliateId === affiliateId);
    const commissions = this.data.affiliateCommissions.filter((c) => c.affiliateId === affiliateId);
    const payouts = this.data.affiliatePayouts.filter((p) => p.affiliateId === affiliateId);

    const pendingEarningsCents = commissions
      .filter((c) => c.status === 'Pending')
      .reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const approvedEarningsCents = commissions
      .filter((c) => c.status === 'Approved')
      .reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const paidEarningsCents = commissions
      .filter((c) => c.status === 'Paid')
      .reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const totalEarningsCents = approvedEarningsCents + paidEarningsCents;

    const convertedCustomers = referrals.filter(
      (r) => r.status === 'Active Client' || r.status === 'Completed' || r.convertedAt
    ).length;

    const overview = {
      clicksCount: clicks.length,
      referralsCount: referrals.length,
      convertedCustomers,
      pendingCommissionCents: pendingEarningsCents,
      approvedCommissionCents: approvedEarningsCents,
      paidCommissionCents: paidEarningsCents,
      totalEarningsCents,
    };

    return {
      affiliate,
      metrics: overview,
      overview,
      referralCode: affiliate.referralCode,
      referralLink: `https://www.aviocloud.space/?ref=${affiliate.referralCode}`,
      hasPayoutDetails: !!(affiliate.payoutBankName && affiliate.payoutAccountNumber),
    };
  }

  public getAffiliateReferralsList(affiliateId: string) {
    const referrals = this.data.affiliateReferrals.filter((r) => r.affiliateId === affiliateId);
    const commissions = this.data.affiliateCommissions.filter((c) => c.affiliateId === affiliateId);

    return referrals.map((ref, idx) => {
      const refCommissions = commissions.filter((c) => c.referralId === ref.id);
      const totalEarnedCents = refCommissions
        .filter((c) => c.status !== 'Reversed')
        .reduce((sum, c) => sum + c.commissionAmountCents, 0);

      // Mask customer identity strictly for privacy: e.g. "Customer #14 · Website Design"
      const maskedReference = `Customer #${String(idx + 1).padStart(3, '0')} · ${ref.serviceRequested || 'Digital Service'}`;

      return {
        id: ref.id,
        maskedReference,
        serviceRequested: ref.serviceRequested,
        status: ref.status,
        referredAt: ref.referredAt,
        convertedAt: ref.convertedAt,
        totalEarnedCents,
        commissionsCount: refCommissions.length,
      };
    });
  }

  public getCommissionById(id: string): AffiliateCommission | undefined {
    return this.data.affiliateCommissions.find((c) => c.id === id);
  }

  public getAffiliateCommissionsList(affiliateId: string) {
    return this.data.affiliateCommissions
      .filter((c) => c.affiliateId === affiliateId)
      .map((comm) => ({
        id: comm.id,
        affiliateId: comm.affiliateId,
        paymentId: comm.paymentId,
        invoiceId: comm.invoiceId,
        invoiceNumber: comm.invoiceNumber || 'INV',
        qualifyingAmountCents: comm.qualifyingAmountCents,
        commissionRate: comm.commissionRate,
        commissionRatePercent: Math.round((comm.commissionRate || 0.20) * 100),
        commissionAmountCents: comm.commissionAmountCents,
        currency: comm.currency,
        status: comm.status,
        createdAt: comm.createdAt,
        approvedAt: comm.approvedAt,
        payoutId: comm.payoutId,
      }));
  }

  public getAffiliatePayoutsList(affiliateId: string) {
    return this.data.affiliatePayouts.filter((p) => p.affiliateId === affiliateId);
  }

  public getAdminAffiliatesOverview() {
    const totalAffiliates = this.data.affiliates.length;
    const pendingApplications = this.data.affiliates.filter((a) => a.status === 'Pending').length;
    const activeAffiliates = this.data.affiliates.filter((a) => a.status === 'Approved' && !a.archived).length;
    const suspendedAffiliates = this.data.affiliates.filter((a) => a.status === 'Suspended').length;
    const archivedAffiliates = this.data.affiliates.filter((a) => a.archived || a.status === 'Archived').length;

    const totalReferrals = this.data.affiliateReferrals.length;
    const convertedReferrals = this.data.affiliateReferrals.filter(
      (r) => r.status === 'Active Client' || !!r.convertedAt
    ).length;

    const nonReversedCommissions = this.data.affiliateCommissions.filter((c) => c.status !== 'Reversed');
    const totalRevenueAttributedCents = nonReversedCommissions.reduce((sum, c) => sum + c.qualifyingAmountCents, 0);

    const pendingCommissionCents = this.data.affiliateCommissions
      .filter((c) => c.status === 'Pending')
      .reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const approvedCommissionCents = this.data.affiliateCommissions
      .filter((c) => c.status === 'Approved')
      .reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const paidCommissionCents = this.data.affiliateCommissions
      .filter((c) => c.status === 'Paid')
      .reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const reversedCommissionCents = this.data.affiliateCommissions
      .filter((c) => c.status === 'Reversed')
      .reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const totalPaidOutCents = this.data.affiliatePayouts.reduce((sum, p) => sum + p.amountCents, 0);

    return {
      totalAffiliates,
      pendingApplications,
      activeAffiliates,
      suspendedAffiliates,
      archivedAffiliates,
      totalReferrals,
      convertedReferrals,
      totalRevenueAttributedCents,
      pendingCommissionCents,
      approvedCommissionCents,
      paidCommissionCents,
      reversedCommissionCents,
      totalPaidOutCents,
    };
  }

  public getAdminAffiliatesList(query?: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    let list = [...this.data.affiliates];

    if (query?.status && query.status !== 'All') {
      list = list.filter((a) => a.status.toLowerCase() === query.status?.toLowerCase());
    }

    if (query?.search && query.search.trim()) {
      const q = query.search.toLowerCase().trim();
      list = list.filter(
        (a) =>
          a.fullName.toLowerCase().includes(q) ||
          a.email.toLowerCase().includes(q) ||
          (a.referralCode && a.referralCode.toLowerCase().includes(q)) ||
          a.promotionalPlatform.toLowerCase().includes(q)
      );
    }

    const page = Math.max(1, query?.page || 1);
    const limit = Math.max(1, query?.limit || 20);
    const totalCount = list.length;
    const startIndex = (page - 1) * limit;

    const enriched = list.map((aff) => {
      const clicksCount = this.data.affiliateClicks.filter((c) => c.affiliateId === aff.id).length;
      const referrals = this.data.affiliateReferrals.filter((r) => r.affiliateId === aff.id);
      const commissions = this.data.affiliateCommissions.filter((c) => c.affiliateId === aff.id);
      const approvedUnpaidCents = commissions
        .filter((c) => c.status === 'Approved')
        .reduce((sum, c) => sum + c.commissionAmountCents, 0);
      const totalPaidCents = commissions
        .filter((c) => c.status === 'Paid')
        .reduce((sum, c) => sum + c.commissionAmountCents, 0);

      return {
        ...aff,
        clicksCount,
        referralsCount: referrals.length,
        convertedCount: referrals.filter((r) => r.status === 'Active Client' || r.convertedAt).length,
        approvedUnpaidCents,
        totalPaidCents,
      };
    });

    const paginated = enriched.slice(startIndex, startIndex + limit);

    return {
      affiliates: paginated,
      totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit),
      overview: this.getAdminAffiliatesOverview(),
    };
  }

  public bulkUpdateAffiliateStatus(
    affiliateIds: string[],
    status: 'Approved' | 'Rejected' | 'Suspended' | 'Pending' | 'Archived',
    reviewNotes?: string,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; updatedCount: number; affiliates: AffiliateRecord[]; error?: string } {
    if (!Array.isArray(affiliateIds) || affiliateIds.length === 0) {
      return { success: false, updatedCount: 0, affiliates: [], error: 'No affiliate IDs provided.' };
    }

    const validStatuses = ['Approved', 'Rejected', 'Suspended', 'Pending', 'Archived'];
    if (!validStatuses.includes(status)) {
      return { success: false, updatedCount: 0, affiliates: [], error: `Invalid status '${status}'.` };
    }

    const now = new Date().toISOString();
    const updatedAffiliates: AffiliateRecord[] = [];

    for (const id of affiliateIds) {
      const aff = this.data.affiliates.find((a) => a.id === id);
      if (aff) {
        const oldStatusStr: string = String(aff.status);
        aff.status = status;
        aff.updatedAt = now;
        if (reviewNotes !== undefined && reviewNotes.trim()) {
          aff.reviewNotes = reviewNotes.trim();
        }

        if (status === 'Approved') {
          aff.approvedAt = aff.approvedAt || now;
          aff.approvedBy = adminUser?.fullName || 'Administrator';
        } else if (status === 'Archived') {
          aff.archived = true;
          aff.archivedAt = now;
        } else if (oldStatusStr === 'Archived') {
          aff.archived = false;
          aff.archivedAt = undefined;
        }

        updatedAffiliates.push(aff);

        this.addAuditLog({
          actorId: adminUser?.id || 'admin_console',
          actorName: adminUser?.fullName || 'Administrator',
          actorRole: 'admin',
          targetType: 'portal' as any,
          targetId: aff.id,
          action: `AFFILIATE_STATUS_${status.toUpperCase()}`,
          description: `Bulk update: Changed partner ${aff.fullName} (${aff.email}) status from '${oldStatusStr}' to '${status}'`,
          metadata: { oldStatus: oldStatusStr, newStatus: status, reviewNotes },
        });
      }
    }

    this.save();
    return { success: true, updatedCount: updatedAffiliates.length, affiliates: updatedAffiliates };
  }

  public canDeleteAffiliate(affiliateId: string): {
    canDelete: boolean;
    reason?: string;
    linkedReferralsCount: number;
    linkedCommissionsCount: number;
    linkedPayoutsCount: number;
    hasActiveClientReferrals: boolean;
  } {
    const affiliate = this.data.affiliates.find((a) => a.id === affiliateId);
    if (!affiliate) {
      return {
        canDelete: false,
        reason: 'Affiliate partner not found.',
        linkedReferralsCount: 0,
        linkedCommissionsCount: 0,
        linkedPayoutsCount: 0,
        hasActiveClientReferrals: false,
      };
    }

    const linkedCommissions = this.data.affiliateCommissions.filter((c) => c.affiliateId === affiliateId);
    const linkedPayouts = this.data.affiliatePayouts.filter((p) => p.affiliateId === affiliateId);
    const allReferrals = this.data.affiliateReferrals.filter((r) => r.affiliateId === affiliateId);
    const convertedReferrals = allReferrals.filter(
      (r) => !!r.clientId || r.status === 'Active Client' || r.status === 'Completed'
    );

    const hasFinancialRecords = linkedCommissions.length > 0 || linkedPayouts.length > 0;
    const hasActiveClients = convertedReferrals.length > 0;

    if (hasFinancialRecords || hasActiveClients) {
      const details = [];
      if (linkedCommissions.length > 0) details.push(`${linkedCommissions.length} commission record(s)`);
      if (linkedPayouts.length > 0) details.push(`${linkedPayouts.length} payout record(s)`);
      if (convertedReferrals.length > 0) details.push(`${convertedReferrals.length} active client contract(s)`);

      return {
        canDelete: false,
        reason: `Cannot delete partner ${affiliate.fullName}: linked to ${details.join(', ')}. Permanent deletion is blocked to protect financial audit and client contract integrity. Please archive this partner instead.`,
        linkedReferralsCount: allReferrals.length,
        linkedCommissionsCount: linkedCommissions.length,
        linkedPayoutsCount: linkedPayouts.length,
        hasActiveClientReferrals: hasActiveClients,
      };
    }

    return {
      canDelete: true,
      linkedReferralsCount: allReferrals.length,
      linkedCommissionsCount: 0,
      linkedPayoutsCount: 0,
      hasActiveClientReferrals: false,
    };
  }

  public archiveAffiliate(
    affiliateId: string,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; affiliate?: AffiliateRecord; error?: string } {
    const aff = this.data.affiliates.find((a) => a.id === affiliateId);
    if (!aff) return { success: false, error: 'Affiliate partner not found.' };

    const oldStatus = aff.status;
    const now = new Date().toISOString();
    aff.status = 'Archived';
    aff.archived = true;
    aff.archivedAt = now;
    aff.updatedAt = now;

    this.addAuditLog({
      actorId: adminUser?.id || 'admin_console',
      actorName: adminUser?.fullName || 'Administrator',
      actorRole: 'admin',
      targetType: 'portal' as any,
      targetId: aff.id,
      action: 'AFFILIATE_ARCHIVED',
      description: `Archived affiliate partner ${aff.fullName} (${aff.email}). Previous status: '${oldStatus}'`,
      metadata: { oldStatus, newStatus: 'Archived' },
    });

    this.save();
    return { success: true, affiliate: aff };
  }

  public restoreAffiliate(
    affiliateId: string,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; affiliate?: AffiliateRecord; error?: string } {
    const aff = this.data.affiliates.find((a) => a.id === affiliateId);
    if (!aff) return { success: false, error: 'Affiliate partner not found.' };

    const now = new Date().toISOString();
    const restoredStatus = aff.approvedAt ? 'Approved' : 'Pending';
    aff.status = restoredStatus;
    aff.archived = false;
    aff.archivedAt = undefined;
    aff.updatedAt = now;

    this.addAuditLog({
      actorId: adminUser?.id || 'admin_console',
      actorName: adminUser?.fullName || 'Administrator',
      actorRole: 'admin',
      targetType: 'portal' as any,
      targetId: aff.id,
      action: 'AFFILIATE_RESTORED',
      description: `Restored archived affiliate partner ${aff.fullName} (${aff.email}) to status '${restoredStatus}'`,
      metadata: { restoredStatus },
    });

    this.save();
    return { success: true, affiliate: aff };
  }

  public deleteAffiliateSafely(
    affiliateId: string,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; message?: string; error?: string } {
    const aff = this.data.affiliates.find((a) => a.id === affiliateId);
    if (!aff) return { success: false, error: 'Affiliate partner not found.' };

    const safety = this.canDeleteAffiliate(affiliateId);
    if (!safety.canDelete) {
      return { success: false, error: safety.reason };
    }

    // Cascade unconverted test leads and test clicks
    const removedClicks = this.data.affiliateClicks.filter((c) => c.affiliateId === affiliateId).length;
    this.data.affiliateClicks = this.data.affiliateClicks.filter((c) => c.affiliateId !== affiliateId);

    const removedReferrals = this.data.affiliateReferrals.filter((r) => r.affiliateId === affiliateId).length;
    this.data.affiliateReferrals = this.data.affiliateReferrals.filter((r) => r.affiliateId !== affiliateId);

    // If affiliate was linked to a user profile, cleanly disassociate without destroying client account
    if (aff.userId) {
      const user = this.data.users.find((u) => u.id === aff.userId);
      if (user) {
        user.isAffiliate = false;
        user.affiliateId = undefined;
        user.affiliateStatus = undefined;
        user.affiliateCode = undefined;
      }
    }

    this.data.affiliates = this.data.affiliates.filter((a) => a.id !== affiliateId);

    this.addAuditLog({
      actorId: adminUser?.id || 'admin_console',
      actorName: adminUser?.fullName || 'Administrator',
      actorRole: 'admin',
      targetType: 'portal' as any,
      targetId: affiliateId,
      action: 'AFFILIATE_PERMANENTLY_DELETED',
      description: `Permanently deleted partner ${aff.fullName} (${aff.email}) - zero financial/active client history verified. Cleaned up ${removedClicks} click(s) and ${removedReferrals} unlinked lead(s).`,
      metadata: {
        deletedAffiliate: { id: aff.id, email: aff.email, code: aff.referralCode },
        removedClicks,
        removedReferrals,
      },
    });

    this.save();
    return {
      success: true,
      message: `Affiliate partner ${aff.fullName} (${aff.email}) deleted permanently.`,
    };
  }

  public bulkDeleteAffiliates(
    affiliateIds: string[],
    adminUser?: { id: string; fullName: string }
  ): {
    success: boolean;
    deletedCount: number;
    deleted: { id: string; name: string; email: string }[];
    blockedCount: number;
    blocked: { id: string; name: string; email: string; reason: string }[];
  } {
    if (!Array.isArray(affiliateIds) || affiliateIds.length === 0) {
      return { success: false, deletedCount: 0, deleted: [], blockedCount: 0, blocked: [] };
    }

    const deleted: { id: string; name: string; email: string }[] = [];
    const blocked: { id: string; name: string; email: string; reason: string }[] = [];

    for (const affId of affiliateIds) {
      const aff = this.data.affiliates.find((a) => a.id === affId);
      if (!aff) continue;

      const safety = this.canDeleteAffiliate(affId);
      if (!safety.canDelete) {
        blocked.push({
          id: aff.id,
          name: aff.fullName,
          email: aff.email,
          reason: safety.reason || 'Blocked due to linked financial history.',
        });
        continue;
      }

      // Safe to cascade and remove
      this.data.affiliateClicks = this.data.affiliateClicks.filter((c) => c.affiliateId !== affId);
      this.data.affiliateReferrals = this.data.affiliateReferrals.filter((r) => r.affiliateId !== affId);

      if (aff.userId) {
        const user = this.data.users.find((u) => u.id === aff.userId);
        if (user) {
          user.isAffiliate = false;
          user.affiliateId = undefined;
          user.affiliateStatus = undefined;
          user.affiliateCode = undefined;
        }
      }

      this.data.affiliates = this.data.affiliates.filter((a) => a.id !== affId);
      deleted.push({ id: aff.id, name: aff.fullName, email: aff.email });

      this.addAuditLog({
        actorId: adminUser?.id || 'admin_console',
        actorName: adminUser?.fullName || 'Administrator',
        actorRole: 'admin',
        targetType: 'portal' as any,
        targetId: affId,
        action: 'AFFILIATE_PERMANENTLY_DELETED',
        description: `Bulk permanent deletion: Deleted partner ${aff.fullName} (${aff.email})`,
        metadata: { deletedAffiliate: { id: aff.id, email: aff.email, code: aff.referralCode } },
      });
    }

    if (deleted.length > 0) {
      this.save();
    }

    return {
      success: true,
      deletedCount: deleted.length,
      deleted,
      blockedCount: blocked.length,
      blocked,
    };
  }

  public exportAffiliatesData(query?: { status?: string; search?: string }): {
    csv: string;
    filename: string;
    data: any[];
  } {
    let list = [...this.data.affiliates];

    if (query?.status && query.status !== 'All') {
      list = list.filter((a) => a.status.toLowerCase() === query.status?.toLowerCase());
    }

    if (query?.search && query.search.trim()) {
      const q = query.search.toLowerCase().trim();
      list = list.filter(
        (a) =>
          a.fullName.toLowerCase().includes(q) ||
          a.email.toLowerCase().includes(q) ||
          (a.referralCode && a.referralCode.toLowerCase().includes(q))
      );
    }

    const headers = [
      'ID',
      'Full Name',
      'Email',
      'WhatsApp',
      'Country',
      'Business Name',
      'Referral Code',
      'Status',
      'Promotional Platform',
      'Clicks',
      'Referrals',
      'Approved Unpaid (ZAR)',
      'Total Paid (ZAR)',
      'Created At',
    ];

    const sanitizeCsv = (val: string | undefined | null) => {
      let str = String(val ?? '');
      // Neutralize formula injection characters (=, +, -, @, \t, \r)
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = list.map((aff) => {
      const clicksCount = this.data.affiliateClicks.filter((c) => c.affiliateId === aff.id).length;
      const referralsCount = this.data.affiliateReferrals.filter((r) => r.affiliateId === aff.id).length;
      const commissions = this.data.affiliateCommissions.filter((c) => c.affiliateId === aff.id);
      const approvedUnpaidZar = (
        commissions
          .filter((c) => c.status === 'Approved')
          .reduce((sum, c) => sum + c.commissionAmountCents, 0) / 100
      ).toFixed(2);
      const totalPaidZar = (
        commissions
          .filter((c) => c.status === 'Paid')
          .reduce((sum, c) => sum + c.commissionAmountCents, 0) / 100
      ).toFixed(2);

      return [
        aff.id,
        sanitizeCsv(aff.fullName),
        sanitizeCsv(aff.email),
        sanitizeCsv(aff.whatsapp),
        sanitizeCsv(aff.country),
        sanitizeCsv(aff.businessName),
        aff.referralCode,
        aff.status,
        sanitizeCsv(aff.promotionalPlatform),
        clicksCount,
        referralsCount,
        approvedUnpaidZar,
        totalPaidZar,
        aff.createdAt,
      ];
    });

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const filename = `avio-affiliates-export-${new Date().toISOString().slice(0, 10)}.csv`;

    return { csv, filename, data: list };
  }

  public getAdminCommissionsList(query?: {
    status?: string;
    affiliateId?: string;
    page?: number;
    limit?: number;
  }) {
    let list = [...this.data.affiliateCommissions];

    if (query?.status && query.status !== 'All') {
      list = list.filter((c) => c.status.toLowerCase() === query.status?.toLowerCase());
    }

    if (query?.affiliateId) {
      list = list.filter((c) => c.affiliateId === query.affiliateId);
    }

    const page = Math.max(1, query?.page || 1);
    const limit = Math.max(1, query?.limit || 25);
    const totalCount = list.length;
    const startIndex = (page - 1) * limit;

    const enriched = list.map((comm) => {
      const affiliate = this.getAffiliateById(comm.affiliateId);
      return {
        ...comm,
        affiliateName: affiliate?.fullName || 'Unknown Affiliate',
        affiliateEmail: affiliate?.email || 'N/A',
        referralCode: affiliate?.referralCode || 'N/A',
      };
    });

    const paginated = enriched.slice(startIndex, startIndex + limit);

    return {
      commissions: paginated,
      totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  public updateCommissionStatus(
    commissionId: string,
    status: 'Approved' | 'Disputed' | 'Reversed',
    disputeReason?: string,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; commission?: AffiliateCommission; error?: string } {
    const commission = this.data.affiliateCommissions.find((c) => c.id === commissionId);
    if (!commission) return { success: false, error: 'Commission record not found.' };

    if (commission.status === 'Paid') {
      return { success: false, error: 'Cannot modify status of an already paid commission.' };
    }

    const oldStatus = commission.status;
    const now = new Date().toISOString();

    commission.status = status;
    if (status === 'Approved') {
      commission.approvedAt = now;
      commission.approvedBy = adminUser?.fullName || 'Administrator';
    } else if (status === 'Disputed' && disputeReason) {
      commission.disputeReason = disputeReason;
    }
    commission.updatedAt = now;

    this.addAuditLog({
      actorId: adminUser?.id || 'admin_console',
      actorName: adminUser?.fullName || 'Administrator',
      actorRole: 'admin',
      targetType: 'payment' as any,
      targetId: commission.id,
      action: 'COMMISSION_STATUS_UPDATED',
      description: `Updated commission ${commission.id} status from '${oldStatus}' to '${status}'`,
      metadata: { oldStatus, newStatus: status, commissionAmountCents: commission.commissionAmountCents },
    });

    this.save();
    return { success: true, commission };
  }

  public recordManualEftPayout(
    affiliateId: string,
    commissionIds: string[],
    bankReference: string,
    processedBy: string,
    notes?: string
  ): { success: boolean; payout?: AffiliatePayout; error?: string } {
    const affiliate = this.getAffiliateById(affiliateId);
    if (!affiliate) return { success: false, error: 'Affiliate not found.' };

    if (!bankReference || !bankReference.trim()) {
      return { success: false, error: 'Bank payment reference is mandatory for manual EFT audit trail.' };
    }

    // Locate eligible approved commissions
    const eligibleCommissions = this.data.affiliateCommissions.filter(
      (c) => c.affiliateId === affiliateId && commissionIds.includes(c.id) && c.status === 'Approved'
    );

    if (eligibleCommissions.length === 0) {
      return { success: false, error: 'No approved commissions found matching the selected items.' };
    }

    const totalPayoutAmountCents = eligibleCommissions.reduce((sum, c) => sum + c.commissionAmountCents, 0);

    const now = new Date().toISOString();
    const currentYear = new Date().getFullYear();
    const seq = this.data.affiliatePayouts.length + 1;
    const payoutReference = `PAYOUT-${currentYear}-${String(seq).padStart(3, '0')}`;

    const payout: AffiliatePayout = {
      id: `payout_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      affiliateId: affiliate.id,
      payoutReference,
      amountCents: totalPayoutAmountCents,
      currency: 'ZAR',
      payoutMethod: 'EFT',
      payoutStatus: 'Completed',
      bankReference: bankReference.trim(),
      bankName: affiliate.payoutBankName || 'EFT Standard Bank',
      accountNumberMasked: affiliate.payoutAccountNumber
        ? `***${affiliate.payoutAccountNumber.slice(-4)}`
        : '***EFT',
      paidAt: now,
      processedBy,
      notes: notes?.trim() || undefined,
      createdAt: now,
    };

    // Atomically mark commissions as Paid
    for (const comm of eligibleCommissions) {
      comm.status = 'Paid';
      comm.payoutId = payout.id;
      comm.payoutReference = bankReference.trim();
      comm.updatedAt = now;
    }

    this.data.affiliatePayouts.unshift(payout);

    this.addAuditLog({
      actorId: 'admin_console',
      actorName: processedBy,
      actorRole: 'admin',
      targetType: 'payment' as any,
      targetId: payout.id,
      action: 'AFFILIATE_EFT_PAYOUT_PROCESSED',
      description: `Recorded manual EFT payout of R ${(totalPayoutAmountCents / 100).toLocaleString()} for ${affiliate.fullName} (Ref: ${bankReference.trim()})`,
      metadata: {
        payoutReference,
        affiliateId: affiliate.id,
        amountCents: totalPayoutAmountCents,
        commissionsCount: eligibleCommissions.length,
      },
    });

    this.save();
    return { success: true, payout };
  }

  public getAffiliateSettings(): any {
    if (!this.data.affiliateSettings) {
      this.data.affiliateSettings = {
        commissionRate: 0.20,
        attributionWindowDays: 30,
        programmeEnabled: true,
      };
      this.save();
    }
    const rate = this.data.affiliateSettings.commissionRate ?? 0.20;
    const ratePercent = Math.round(rate * 100);
    return {
      ...this.data.affiliateSettings,
      commissionRate: rate,
      commissionRatePercent: ratePercent,
    };
  }

  public updateAffiliateSettings(
    settings: any,
    adminUser?: { id: string; fullName: string }
  ): { success: boolean; settings?: any; error?: string } {
    if (!this.data.affiliateSettings) {
      this.data.affiliateSettings = {
        commissionRate: 0.20,
        attributionWindowDays: 30,
        programmeEnabled: true,
      };
    }

    const oldSettings = { ...this.data.affiliateSettings };

    let rawRate: number | undefined;
    if (settings.commissionRatePercent !== undefined) {
      rawRate = Number(settings.commissionRatePercent) / 100;
    } else if (settings.commissionRate !== undefined) {
      const val = Number(settings.commissionRate);
      rawRate = val > 1 ? val / 100 : val;
    }

    if (rawRate !== undefined) {
      if (isNaN(rawRate) || rawRate < 0.01 || rawRate > 0.50) {
        return { success: false, error: 'Commission rate must be between 1% and 50%.' };
      }
      this.data.affiliateSettings.commissionRate = rawRate;
    }

    if (settings.attributionWindowDays !== undefined) {
      const days = Number(settings.attributionWindowDays);
      if (isNaN(days) || days < 1 || days > 365) {
        return { success: false, error: 'Attribution window must be between 1 and 365 days.' };
      }
      this.data.affiliateSettings.attributionWindowDays = Math.round(days);
    }

    if (settings.programmeEnabled !== undefined) {
      this.data.affiliateSettings.programmeEnabled = Boolean(settings.programmeEnabled);
    }

    this.addAuditLog({
      actorId: adminUser?.id || 'admin_console',
      actorName: adminUser?.fullName || 'Administrator',
      actorRole: 'admin',
      targetType: 'portal' as any,
      targetId: 'affiliate_settings',
      action: 'AFFILIATE_SETTINGS_UPDATED',
      description: `Updated affiliate programme settings: Commission Rate ${Math.round(this.data.affiliateSettings.commissionRate * 100)}%, Attribution Window ${this.data.affiliateSettings.attributionWindowDays} days, Enabled: ${this.data.affiliateSettings.programmeEnabled}`,
      metadata: { oldSettings, newSettings: this.data.affiliateSettings },
    });

    this.save();
    return { success: true, settings: this.getAffiliateSettings() };
  }

  public reverseCommissionForPayment(
    paymentId: string,
    reason: string,
    adminUser?: { id: string; fullName: string },
    refundAmountCents?: number
  ): { success: boolean; reversedCount: number; commissions: AffiliateCommission[]; error?: string } {
    const matchingCommissions = this.data.affiliateCommissions.filter((c) => c.paymentId === paymentId);
    if (matchingCommissions.length === 0) {
      return { success: true, reversedCount: 0, commissions: [] };
    }

    const now = new Date().toISOString();
    let reversedCount = 0;

    for (const comm of matchingCommissions) {
      if (comm.status !== 'Reversed') {
        const oldStatus = comm.status;

        if (refundAmountCents !== undefined && refundAmountCents > 0) {
          const linkedInvoice = this.data.invoices.find((i) => i.id === comm.invoiceId);
          const vatBps = parseVatBasisPoints(linkedInvoice?.vatRatePercent ?? comm.vatRatePercent ?? 0, 0).bps;
          const { netAmountCents: refundNetCents } = calculateCommissionBaseFromPayment({
            grossPaymentCents: refundAmountCents,
            vatRateBps: vatBps,
          });
          if (refundNetCents < comm.qualifyingAmountCents) {
            // Proportional reduction for partial refund using exact integer arithmetic
            const remainingQualifyingCents = comm.qualifyingAmountCents - refundNetCents;
            const rateFraction = comm.commissionRate || 0.20;
            comm.qualifyingAmountCents = remainingQualifyingCents;
            comm.commissionAmountCents = calculateCommissionAmountBigInt(remainingQualifyingCents, rateFraction);
            comm.disputeReason = `Partial refund of R ${(refundAmountCents / 100).toFixed(2)} applied. ${reason.trim()}`;
            comm.updatedAt = now;
            reversedCount++;

            this.addAuditLog({
              actorId: adminUser?.id || 'admin_console',
              actorName: adminUser?.fullName || 'Administrator',
              actorRole: 'admin',
              targetType: 'payment' as any,
              targetId: comm.id,
              action: 'COMMISSION_PARTIAL_REFUND_ADJUSTED',
              description: `Adjusted commission ${comm.id} for partial refund of R ${(refundAmountCents / 100).toFixed(2)}: New Net R ${(remainingQualifyingCents / 100).toFixed(2)}`,
              metadata: { paymentId, refundAmountCents, remainingQualifyingCents, commissionAmountCents: comm.commissionAmountCents },
            });
            continue;
          }
        }

        // Full refund or chargeback -> Full reversal
        comm.status = 'Reversed';
        comm.disputeReason = reason.trim() || 'Payment refunded or reversed';
        comm.updatedAt = now;
        reversedCount++;

        this.addAuditLog({
          actorId: adminUser?.id || 'admin_console',
          actorName: adminUser?.fullName || 'Administrator',
          actorRole: 'admin',
          targetType: 'payment' as any,
          targetId: comm.id,
          action: 'COMMISSION_REVERSED',
          description: `Reversed commission ${comm.id} on refunded/reversed payment ${paymentId}`,
          metadata: { oldStatus, newStatus: 'Reversed', paymentId, reason },
        });
      }
    }

    this.save();
    return { success: true, reversedCount, commissions: matchingCommissions };
  }

  // --- Path A Direct Managed Services Purchase & Monthly Renewal Engine ---

  public createDirectOrder(data: {
    packageId: string;
    fullName: string;
    businessName?: string;
    email: string;
    phone: string;
    websiteUrl?: string;
    requirements?: string;
    referralCode?: string;
  }): {
    success: boolean;
    order?: DirectOrderRecord;
    invoice?: ClientInvoice;
    error?: string;
  } {
    if (!data.fullName?.trim() || !data.email?.trim() || !data.phone?.trim() || !data.packageId?.trim()) {
      return { success: false, error: 'Full name, email, phone/WhatsApp number, and package selection are required.' };
    }

    const cleanEmail = data.email.toLowerCase().trim();
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    // Authoritative Package Catalogue Lookup
    const packageCatalogue: Record<string, { name: string; priceCents: number }> = {
      'hosting-essential': { name: 'Managed Hosting Essential', priceCents: 20000 }, // R200 ex VAT
      'hosting-plus': { name: 'Managed Hosting Plus', priceCents: 100000 }, // R1,000 ex VAT
      'hosting-enterprise': { name: 'Managed Hosting Enterprise', priceCents: 500000 }, // R5,000 ex VAT
      'Managed Hosting': { name: 'Managed Hosting Essential', priceCents: 20000 },
      'Website Care': { name: 'Managed Hosting Plus', priceCents: 100000 },
      'Systems Management': { name: 'Managed Hosting Enterprise', priceCents: 500000 },
    };

    const pkg = packageCatalogue[data.packageId] || packageCatalogue[data.packageId.trim()];
    if (!pkg) {
      return { success: false, error: 'Invalid or unrecognized Managed Services package selection.' };
    }

    const now = new Date().toISOString();
    const orderId = `ord_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const orderNum = `ORD-${new Date().getFullYear()}-${String(this.data.directOrders.length + 1).padStart(4, '0')}`;

    const companySettings = this.getCompanySettings();
    const issueDate = now.split('T')[0];
    const taxPolicy = this.getEffectiveTaxPolicy(issueDate);
    const { subtotalCents, vatRateBps: vatBps, vatRate: vatRatePercent, vatCents: vatAmountCents, totalCents: totalAmountCents } =
      calculatePackageFinancialsBigInt(pkg.priceCents, taxPolicy.effectiveVatRatePercent, taxPolicy.effectiveVatRateBps);

    // Check if client profile already exists for this email
    const client = this.data.clients.find((c) => c.email.toLowerCase() === cleanEmail);
    const clientId = client ? client.id : `cli_temp_${crypto.randomBytes(4).toString('hex')}`;

    // Sequential invoice numbering
    const prefix = (companySettings.invoicePrefix || 'INV').replace(/[^A-Za-z0-9_-]/g, '') || 'INV';
    const invoiceNum = `${prefix}-${new Date().getFullYear()}-${String(this.data.invoices.length + 1).padStart(4, '0')}`;
    const invoiceId = `inv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const invoiceItem: InvoiceLineItem = {
      id: `item_${Date.now()}_1`,
      description: `First Month — ${pkg.name} (${data.websiteUrl || 'Direct Order'})`,
      quantity: 1,
      unitPriceCents: subtotalCents,
      totalCents: subtotalCents,
    };

    const bankingSnapshot = hasConfiguredBankingDetails(companySettings)
      ? { ...toInvoiceBankingSnapshot(companySettings), paymentReference: invoiceNum }
      : { paymentReference: invoiceNum };

    const invoice: ClientInvoice = {
      id: invoiceId,
      clientId,
      clientBusiness: data.businessName?.trim() || data.fullName.trim(),
      clientContact: data.fullName.trim(),
      recipientEmail: cleanEmail,
      invoiceNumber: invoiceNum,
      issueDate,
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      currency: 'ZAR',
      items: [invoiceItem],
      subtotal: subtotalCents / 100,
      vatAmount: vatAmountCents / 100,
      totalAmount: totalAmountCents / 100,
      subtotalCents,
      vatRatePercent,
      vatRateBps: vatBps,
      vatEnabled: taxPolicy.vatActive && vatBps > 0,
      vatAmountCents,
      totalAmountCents,
      amountPaidCents: 0,
      remainingBalanceCents: totalAmountCents,
      status: 'Sent',
      supersedesInvoiceId: null,
      supersededByInvoiceId: null,
      paymentTerms: companySettings.defaultPaymentTerms || 'Due on Receipt',
      bankingDetails: bankingSnapshot,
      createdAt: now,
      updatedAt: now,
    };

    this.data.invoices.unshift(invoice);

    const cleanRefCode = data.referralCode ? String(data.referralCode).toUpperCase().trim() : undefined;
    let affiliateId: string | undefined = undefined;
    if (cleanRefCode) {
      const aff = this.data.affiliates.find((a) => a.referralCode === cleanRefCode && a.status === 'Approved');
      if (aff) affiliateId = aff.id;
    }

    const newOrder: DirectOrderRecord = {
      id: orderId,
      orderNumber: orderNum,
      packageId: data.packageId,
      packageName: pkg.name,
      packagePriceCents: subtotalCents,
      vatAmountCents,
      totalAmountCents,
      customerFullName: data.fullName.trim(),
      customerBusinessName: data.businessName?.trim() || undefined,
      customerEmail: cleanEmail,
      customerPhone: data.phone.trim(),
      websiteUrl: data.websiteUrl?.trim() || undefined,
      requirements: data.requirements?.trim() || undefined,
      status: 'pending_payment',
      invoiceId,
      clientId: client ? client.id : undefined,
      affiliateId,
      referralCode: cleanRefCode,
      createdAt: now,
      updatedAt: now,
    };

    this.data.directOrders.unshift(newOrder);

    // Record referral attribution if ref code supplied
    if (cleanRefCode) {
      this.recordAffiliateReferral(cleanRefCode, {
        id: orderId,
        name: data.fullName.trim(),
        email: cleanEmail,
        service: pkg.name,
      });
    }

    this.addAuditLog({
      actorId: 'public_customer',
      actorName: data.fullName.trim(),
      actorRole: 'client',
      targetType: 'order' as any,
      targetId: orderId,
      action: 'DIRECT_ORDER_CREATED',
      description: `Direct Managed Services order ${orderNum} created for ${pkg.name} (Invoice: ${invoiceNum})`,
      metadata: { orderNumber: orderNum, packageName: pkg.name, totalAmountCents },
    });

    this.save();
    return { success: true, order: newOrder, invoice };
  }

  public fulfillDirectOrderOnPayment(
    invoiceId: string,
    paymentRecord: PaymentRecord
  ): { success: boolean; client?: ClientRecord; service?: ClientManagementService } {
    const order = this.data.directOrders.find((o) => o.invoiceId === invoiceId || o.id === invoiceId);
    if (!order) {
      return { success: false };
    }

    const now = new Date().toISOString();
    const cleanEmail = order.customerEmail.toLowerCase().trim();

    // 1. Locate or provision ClientRecord
    let client = this.data.clients.find((c) => c.email.toLowerCase() === cleanEmail);
    if (!client) {
      const clientId = `cli_${crypto.randomBytes(6).toString('hex')}`;
      const inviteToken = `inv_${crypto.randomBytes(16).toString('hex')}`;
      client = {
        id: clientId,
        businessName: order.customerBusinessName || order.customerFullName,
        contactName: order.customerFullName,
        email: cleanEmail,
        phone: order.customerPhone,
        status: 'Active',
        portalStatus: 'Invited',
        portalInviteToken: inviteToken,
        portalInviteSentAt: now,
        internalNotes: `Acquired via Path A Direct Managed Services Order ${order.orderNumber}`,
        createdAt: now,
        updatedAt: now,
      };
      this.data.clients.unshift(client);

      // Issue single-use portal invitation token
      this.data.invitations.unshift({
        id: `inv_rec_${Date.now()}`,
        clientId: client.id,
        email: cleanEmail,
        inviteToken,
        status: 'pending',
        expiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
        createdBy: 'Path A Direct Order Engine',
        createdAt: now,
      });
    } else {
      client.status = 'Active';
      client.updatedAt = now;
    }

    // 2. Update Invoice to link to final client ID
    const invoice = this.data.invoices.find((i) => i.id === invoiceId);
    if (invoice) {
      invoice.clientId = client.id;
      invoice.clientBusiness = client.businessName;
    }

    // 3. Provision Active Management Service
    const serviceId = `srv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const nextRenewalDate = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];

    const service: ClientManagementService = {
      id: serviceId,
      clientId: client.id,
      serviceType: order.packageName,
      serviceStatus: 'active',
      agreedPriceCents: order.packagePriceCents,
      billingInterval: 'monthly',
      domain: order.websiteUrl,
      startDate: now.split('T')[0],
      createdAt: now,
      updatedAt: now,
    };

    this.data.managementServices.unshift(service);

    // 4. Provision Website record if domain specified
    if (order.websiteUrl) {
      const cleanDomain = order.websiteUrl.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/$/, '');
      const existingWeb = this.data.websites.find((w) => w.domain.toLowerCase() === cleanDomain.toLowerCase());
      if (!existingWeb) {
        this.data.websites.unshift({
          id: `web_${Date.now()}`,
          clientId: client.id,
          domain: cleanDomain,
          websiteName: order.customerBusinessName || order.customerFullName,
          url: order.websiteUrl.startsWith('http') ? order.websiteUrl : `https://${order.websiteUrl}`,
          hostingPlan: order.packageName,
          maintenancePlan: order.packageName,
          sslStatus: 'Active & Verified',
          sslProvider: "Let's Encrypt",
          backupFrequency: 'Daily Automated (Offsite)',
          lastBackupDate: now.split('T')[0],
          phpOrRuntimeVersion: 'PHP 8.3 / Node.js 20',
          status: 'Active',
          nextRenewalDate,
          maintenanceNotes: 'Provisioned via Path A Direct Order Engine',
          isMonitoredManually: false,
        });
      }
    }

    // 5. Update Order status
    order.status = 'paid';
    order.clientId = client.id;
    order.serviceId = service.id;
    order.updatedAt = now;

    // 6. Persistent System Notifications
    this.data.notifications.unshift({
      id: `notif_${Date.now()}_1`,
      clientId: client.id,
      title: 'Managed Service Activated!',
      message: `Your ${order.packageName} service has been activated. Welcome to AVIO CLOUD!`,
      type: 'success',
      link: '/portal/website',
      read: false,
      createdAt: now,
    });

    this.data.notifications.unshift({
      id: `notif_${Date.now()}_2`,
      clientId: 'admin',
      title: 'New Direct Managed Service Purchase',
      message: `${order.customerFullName} (${order.customerBusinessName || 'Client'}) purchased ${order.packageName} via direct online checkout.`,
      type: 'info',
      link: '/admin/services',
      read: false,
      createdAt: now,
    });

    // 7. Trigger 20% Net Affiliate Commission
    if (invoice) {
      this.triggerAffiliateCommissionForPayment(paymentRecord, invoice);
    }

    this.save();
    return { success: true, client, service };
  }

  public processMonthlyRenewals(): {
    success: boolean;
    processedCount: number;
    invoices: ClientInvoice[];
  } {
    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date().toISOString();
    const generatedInvoices: ClientInvoice[] = [];
    let processedCount = 0;

    const companySettings = this.getCompanySettings();
    const taxPolicy = this.getEffectiveTaxPolicy(todayStr);

    // Scan websites and managementServices due for renewal
    for (const service of this.data.managementServices) {
      if (service.serviceStatus === 'active') {
        const client = this.data.clients.find((c) => c.id === service.clientId);
        if (!client) continue;

        // Check if an active (non-cancelled/non-refunded/non-superseded) invoice for this service has already been generated for this month
        const currentYearMonth = todayStr.substring(0, 7); // YYYY-MM
        const alreadyBilled = this.data.invoices.some(
          (inv) =>
            !['Void', 'Refunded', 'Superseded'].includes(inv.status) &&
            !inv.supersededByInvoiceId &&
            ((inv.serviceId === service.id && inv.billingPeriod === currentYearMonth) ||
              (inv.clientId === client.id &&
                inv.issueDate.startsWith(currentYearMonth) &&
                inv.items.some((it) => it.description.includes(service.serviceType))))
        );

        if (!alreadyBilled) {
          const {
            subtotalCents,
            vatRateBps: vatBps,
            vatRate: vatRatePercent,
            vatCents: vatAmountCents,
            totalCents: totalAmountCents,
          } = calculatePackageFinancialsBigInt(
            service.agreedPriceCents,
            taxPolicy.effectiveVatRatePercent,
            taxPolicy.effectiveVatRateBps
          );

          const prefix = (companySettings.invoicePrefix || 'INV').replace(/[^A-Za-z0-9_-]/g, '') || 'INV';
          const invoiceNum = `${prefix}-${new Date().getFullYear()}-${String(this.data.invoices.length + 1).padStart(4, '0')}`;
          const invoiceId = `inv_ren_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          const bankingSnapshot = hasConfiguredBankingDetails(companySettings)
            ? { ...toInvoiceBankingSnapshot(companySettings), paymentReference: invoiceNum }
            : { paymentReference: invoiceNum };

          const invoice: ClientInvoice = {
            id: invoiceId,
            clientId: client.id,
            serviceId: service.id,
            billingPeriod: currentYearMonth,
            clientBusiness: client.businessName,
            clientContact: client.contactName,
            recipientEmail: client.billingEmail || client.email,
            invoiceNumber: invoiceNum,
            issueDate: todayStr,
            dueDate: new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
            currency: 'ZAR',
            items: [
              {
                id: `item_${Date.now()}`,
                description: `Monthly Managed Service Renewal — ${service.serviceType} (${service.domain || 'Hosting'})`,
                quantity: 1,
                unitPriceCents: subtotalCents,
                totalCents: subtotalCents,
              },
            ],
            subtotal: subtotalCents / 100,
            vatAmount: vatAmountCents / 100,
            totalAmount: totalAmountCents / 100,
            subtotalCents,
            vatRatePercent,
            vatRateBps: vatBps,
            vatEnabled: taxPolicy.vatActive && vatBps > 0,
            vatAmountCents,
            totalAmountCents,
            amountPaidCents: 0,
            remainingBalanceCents: totalAmountCents,
            status: 'Sent',
            supersedesInvoiceId: null,
            supersededByInvoiceId: null,
            paymentTerms: companySettings.defaultPaymentTerms || 'Net 14 Days',
            bankingDetails: bankingSnapshot,
            createdAt: now,
            updatedAt: now,
          };

          this.data.invoices.unshift(invoice);
          generatedInvoices.push(invoice);
          processedCount++;

          const vatLabel = vatAmountCents > 0 ? `incl ${vatRatePercent}% VAT` : '0% VAT';

          // Create notification with secure payment link for client (NO AUTOMATIC CARD CHARGE)
          this.data.notifications.unshift({
            id: `notif_${Date.now()}_1`,
            clientId: client.id,
            title: 'Monthly Hosting Invoice Ready',
            message: `Your monthly invoice ${invoiceNum} for ${service.serviceType} (R ${(totalAmountCents / 100).toFixed(2)} ${vatLabel}) is ready for payment.`,
            type: 'info',
            link: '/portal/billing',
            read: false,
            createdAt: now,
          });

          this.data.notifications.unshift({
            id: `notif_${Date.now()}_2`,
            clientId: 'admin',
            title: 'Monthly Renewal Invoice Issued',
            message: `Monthly invoice ${invoiceNum} issued for ${client.businessName} (${service.serviceType}).`,
            type: 'info',
            link: '/admin/billing',
            read: false,
            createdAt: now,
          });
        }
      }
    }

    this.save();
    return { success: true, processedCount, invoices: generatedInvoices };
  }

  public getDirectOrders(): DirectOrderRecord[] {
    return this.data.directOrders || [];
  }
}

export const dbManager = new DatabaseManager();
