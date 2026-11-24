export interface ClientUser {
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
  isAffiliate?: boolean;
  affiliateStatus?: 'Pending' | 'Approved' | 'Rejected' | 'Suspended' | 'Archived';
  affiliateId?: string;
  affiliateCode?: string;
  portalStatus?: 'Active' | 'Invited' | 'Not Invited' | 'Pending';
  statusMessage?: string;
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
  id: string;
  userId?: string;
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
  // Computed in directory query:
  activeProjectsCount?: number;
  totalProjectsCount?: number;
  managedWebsitesCount?: number;
  outstandingBalanceCents?: number;
  outstandingBalanceRands?: number;
  lastActivityDate?: string;
  affiliateId?: string;
  referralCode?: string;
  referredAt?: string;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  status: 'completed' | 'in_progress' | 'upcoming';
  weight?: number;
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
  clientId: string;
  title: string;
  category: string;
  description: string;
  stage: 'Planning' | 'Design' | 'Development' | 'Client Review' | 'Revisions' | 'Testing' | 'Launch' | 'Completed' | 'On Hold';
  estimatedCompletion: string;
  startDate: string;
  progressPercent: number | null;
  milestones: ProjectMilestone[];
  deliverables: ProjectDeliverable[];
  updates: ProjectUpdate[];
  clientBusiness?: string;
  clientEmail?: string;
}

export interface TicketMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'admin' | 'system';
  message: string;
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
  clientBusiness?: string;
  clientEmail?: string;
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
  clientBusiness?: string;
}

export interface InvoiceLineItem {
  id: string;
  packageId?: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  unitPrice?: number;
  total?: number;
}

export interface InvoiceTaxSnapshot {
  vatEnabled?: boolean;
  effectiveVatRateBps?: number;
  effectiveVatRatePercent?: number;
  vatRegistrationNumber?: string | null;
  vatEffectiveDate?: string | null;
  policyAppliedDate?: string | null;
  companyName?: string | null;
  legalEntityName?: string | null;
  companyRegistrationNumber?: string | null;
  physicalAddress?: string | null;
  billingEmail?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  websiteUrl?: string | null;
}

export interface ClientInvoice {
  id: string;
  clientId: string;
  serviceId?: string;
  serviceType?: string;
  serviceBillingInterval?: 'monthly' | 'quarterly' | 'annual' | 'once_off' | string;
  serviceStatus?: string;
  clientBusiness: string;
  clientContact: string;
  recipientEmail: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: 'ZAR';
  items: InvoiceLineItem[];
  subtotalCents: number;
  vatEnabled?: boolean;
  vatRateBps?: number;
  vatRatePercent: number;
  vatAmountCents: number;
  totalAmountCents: number;
  amountPaidCents: number;
  remainingBalanceCents: number;
  status: 'Draft' | 'Sent' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Void' | 'Refunded' | 'Superseded';
  supersedesInvoiceId?: string | null;
  supersededByInvoiceId?: string | null;
  taxSnapshot?: InvoiceTaxSnapshot | null;
  paymentTerms: string;
  bankingDetails: {
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    branchCode?: string;
    accountType?: string;
    paymentReference?: string;
  };
  sentAt?: string;
  sentBy?: string;
  paidAt?: string;
  paymentMethod?: string;
  notes?: string;
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
  // Legacy compatibility:
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
}

export interface PaymentRecord {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  clientBusiness: string;
  amountCents: number;
  allocatedVatCents?: number | null;
  currency: 'ZAR';
  paymentMethod: 'EFT' | 'Online Gateway';
  bankReference?: string;
  gatewayProvider?: 'Paystack' | 'Stripe' | 'Standard';
  gatewayTransactionId?: string;
  status: 'Completed' | 'Refunded' | 'Disputed';
  notes?: string;
  recordedBy: string;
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

export interface OverviewDashboardData {
  clientName: string;
  businessName: string;
  metrics: {
    activeProjectCount: number;
    openTicketCount: number;
    outstandingInvoiceTotal: number;
    outstandingInvoiceTotalCents?: number;
    outstandingInvoiceCount: number;
    websiteStatus: string;
    primaryDomain: string | null;
    nextRenewalDate: string | null;
    sslStatus: string | null;
    lastBackupDate: string | null;
  };
  pendingDeliverables: Array<{
    projectId: string;
    projectTitle: string;
    deliverableId: string;
    deliverableTitle: string;
    submittedAt: string;
  }>;
  recentActivity: ClientActivity[];
  notifications: ClientNotification[];
}

export type ManagementLeadStatus =
  | 'new'
  | 'contacted'
  | 'discovery'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

export type AgreementStatus = 'none' | 'drafted' | 'sent' | 'signed';
export type PaymentStatus = 'none' | 'deposit_pending' | 'paid' | 'waived';

export interface AssignableAdminOption {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
}

export interface LeadStageHistoryEntry {
  id: string;
  leadId: string;
  fromStage: ManagementLeadStatus | null;
  toStage: ManagementLeadStatus;
  previous_stage?: ManagementLeadStatus | null;
  new_stage?: ManagementLeadStatus;
  changedBy: string | null;
  reason: string | null;
  actorName: string;
  actor_name?: string;
  createdAt: string;
  created_at?: string;
}

export interface LeadActivityEntry {
  id: string;
  timestamp: string;
  createdAt: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  category: string;
  targetType: string;
  targetId: string | null;
  action: string;
  description: string;
  metadata: Record<string, any>;
  type: string;
}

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
  dealValueCents?: number;
  dealValueRands?: number;
  probabilityPercent?: number;
  websiteUrl?: string;
  requirements: string;
  preferredContactMethod?: string;
  status: ManagementLeadStatus;
  pipelineStage?: ManagementLeadStatus;
  sourcePage: string;
  leadType?: 'management' | 'design' | 'project' | 'general';
  assignedAdminId?: string | null;
  assignedTo?: string | null;
  assignedAdmin?: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  } | null;
  assignedAdminName?: string | null;
  internalNotes?: string;
  notes?: string;
  metadata?: Record<string, any>;
  agreementStatus: AgreementStatus;
  paymentStatus: PaymentStatus;
  contactedAt?: string | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
  invitationSentAt?: string | null;
  convertedClientId?: string | null;
  affiliateId?: string | null;
  referralCode?: string | null;
  affiliateName?: string | null;
  attributionLockedAt?: string | null;
  source?: string;
  leadSource?: string;
  lostReason?: string | null;
  nextFollowupAt?: string | null;
  openFollowupsCount?: number;
  overdueFollowupsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClientManagementService {
  id: string;
  clientId: string;
  packageId?: string | null;
  leadId?: string;
  serviceType: 'Managed Hosting' | 'Website Care' | 'Systems Management' | string;
  serviceStatus: 'pending_activation' | 'active' | 'suspended' | 'cancelled' | 'pending';
  clientBusiness?: string;
  clientContact?: string;
  clientEmail?: string;
  agreedPriceCents: number;
  packagePriceCents?: number;
  billingInterval: 'monthly' | 'annual' | 'quarterly' | string;
  domain?: string;
  scopeNotes?: string;
  startDate?: string;
  nextRenewalDate?: string | null;
  autoBillingStatus?: 'not_enabled' | 'active' | 'needs_attention' | 'revoked' | 'expired' | string;
  autoBillingCardBrand?: string | null;
  autoBillingCardLast4?: string | null;
  autoBillingAmountCents?: number;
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

export type ServicePackageCategory = 'hosting' | 'care' | 'design' | 'custom';
export type ServicePackageBillingInterval = 'monthly' | 'annual' | 'once_off';

export interface ServicePackageReferenceCounts {
  subscriptions: number;
  orders: number;
  invoices: number;
  checkoutSessions: number;
  totalReferences: number;
}

export interface ServicePackage {
  id: string;
  name: string;
  category: ServicePackageCategory;
  description: string;
  subtotalCents: number;
  vatRate: number;
  vatCents: number;
  totalCents: number;
  billingInterval: ServicePackageBillingInterval;
  features: string[];
  isActive: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  referenceCounts?: ServicePackageReferenceCounts;
}

export interface ServicePackageAuditLog {
  id: string;
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  category: string;
  targetType: string;
  targetId: string;
  action: 'PACKAGE_CREATED' | 'PACKAGE_UPDATED' | 'PACKAGE_ACTIVATED' | 'PACKAGE_DEACTIVATED' | 'PACKAGE_DELETED' | string;
  description: string;
  metadata?: {
    packageId?: string;
    actorEmail?: string | null;
    changedFields?: string[];
    previousValues?: Record<string, any> | null;
    newValues?: Record<string, any> | null;
  };
  ipAddress?: string | null;
  createdAt: string;
}

export interface CompanySettings {
  id: number;
  companyName: string;
  legalEntityName: string | null;
  companyRegistrationNumber: string | null;
  vatEnabled: boolean;
  vatRegistrationNumber: string | null;
  vatEffectiveDate: string | null;
  defaultVatRateBps: number;
  defaultVatRatePercent: number;
  defaultCurrency: 'ZAR';
  supportPhone: string;
  supportEmail: string;
  billingEmail: string | null;
  websiteUrl: string | null;
  physicalAddress: string | null;
  postalAddress: string | null;
  bankName: string | null;
  bankAccountHolder: string | null;
  bankAccountNumber: string | null;
  bankBranchCode: string | null;
  bankAccountType: string | null;
  invoicePrefix: string;
  defaultPaymentTerms: string;
  defaultInvoiceNotes: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface EffectiveTaxPolicy {
  vatActive: boolean;
  vatEnabled: boolean;
  effectiveVatRateBps: number;
  effectiveVatRatePercent: number;
  configuredVatRateBps: number;
  configuredVatRatePercent: number;
  vatRegistrationNumber: string | null;
  vatEffectiveDate: string | null;
  currency: 'ZAR';
  evaluationDate: string;
  reason:
    | 'ACTIVE'
    | 'VAT_DISABLED'
    | 'MISSING_VAT_REGISTRATION'
    | 'MISSING_EFFECTIVE_DATE'
    | 'BEFORE_EFFECTIVE_DATE';
}

export interface PublicTaxSettings {
  companyName: string;
  supportEmail: string;
  supportPhone: string;
  defaultCurrency: 'ZAR';
  vatActive: boolean;
  effectiveVatRateBps: number;
  effectiveVatRatePercent: number;
  vatEffectiveDate: string | null;
  vatRegistrationNumber: string | null;
}
