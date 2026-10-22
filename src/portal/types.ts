export interface ClientUser {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
  phone: string;
  role: 'client' | 'admin';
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
  clientId: string;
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
  clientBusiness?: string;
  clientEmail?: string;
}

export interface TicketMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'client' | 'support';
  message: string;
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
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  unitPrice?: number;
  total?: number;
}

export interface ClientInvoice {
  id: string;
  clientId: string;
  clientBusiness: string;
  clientContact: string;
  recipientEmail: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  currency: 'ZAR';
  items: InvoiceLineItem[];
  subtotalCents: number;
  vatRatePercent: number;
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
  currency: 'ZAR';
  paymentMethod: 'EFT' | 'Online Gateway';
  bankReference?: string;
  gatewayProvider?: 'Paystack' | 'Stripe' | 'Yoco' | 'Standard';
  gatewayTransactionId?: string;
  status: 'Completed' | 'Refunded';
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
