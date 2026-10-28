/**
 * AVIO CLOUD — Live Supabase Portal & CRM Data Service
 *
 * Provides direct, real-time database access to authoritative PostgreSQL tables
 * in Supabase. Ensures zero fabricated/mock records are shown in production.
 */

import { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

// --- 1. Admin Overview ---

export async function getAdminOverviewFromSupabase(supabase: SupabaseClient) {
  const [
    { count: activeClientsCount },
    { count: activeProjectsCount },
    { count: pendingTicketsCount },
    { count: urgentTicketsCount },
    { data: invoicesData },
    { count: managedWebsitesCount },
    { data: recentLeads },
  ] = await Promise.all([
    supabase.from('client_profiles').select('*', { count: 'exact', head: true }).eq('status', 'Active'),
    supabase.from('projects').select('*', { count: 'exact', head: true }).not('stage', 'in', '("Completed","On Hold")'),
    supabase.from('support_tickets').select('*', { count: 'exact', head: true }).in('status', ['Submitted', 'In Progress', 'Waiting for Client']),
    supabase.from('support_tickets').select('*', { count: 'exact', head: true }).eq('priority', 'Urgent').not('status', 'eq', 'Completed'),
    supabase.from('invoices').select('remaining_balance_cents, total_amount_cents, status'),
    supabase.from('websites').select('*', { count: 'exact', head: true }).eq('status', 'Active'),
    supabase.from('management_leads').select('*').order('created_at', { ascending: false }).limit(6),
  ]);

  const activeInvoices = (invoicesData || []).filter((i: any) => i.status !== 'Paid' && i.status !== 'Void');
  const outstandingInvoiceTotalCents = activeInvoices.reduce((sum: number, i: any) => sum + (Number(i.remaining_balance_cents) || 0), 0);
  const outstandingInvoiceTotal = Math.round(outstandingInvoiceTotalCents / 100);
  const outstandingInvoiceCount = activeInvoices.length;

  const recentActivity = (recentLeads || []).map((lead: any) => ({
    id: `act_${lead.id}`,
    timestamp: lead.created_at,
    actorId: lead.id,
    actorName: lead.full_name,
    actorRole: 'system',
    targetType: 'lead',
    targetId: lead.id,
    action: 'Inquiry Received',
    description: `New ${lead.lead_type || 'service'} inquiry: ${lead.requested_service} from ${lead.full_name} (${lead.email})`,
  }));

  return {
    metrics: {
      activeClientsCount: activeClientsCount || 0,
      activeProjectsCount: activeProjectsCount || 0,
      pendingTicketsCount: pendingTicketsCount || 0,
      urgentTicketsCount: urgentTicketsCount || 0,
      tasksDueSoonCount: 0,
      outstandingInvoiceTotal,
      outstandingInvoiceTotalCents,
      outstandingInvoiceCount,
      managedWebsitesCount: managedWebsitesCount || 0,
    },
    recentProjects: [],
    latestTickets: [],
    tasksDueSoon: [],
    upcomingRenewals: [],
    recentActivity,
  };
}

// --- 2. Management Leads & CRM ---

export async function getAllManagementLeadsFromSupabase(
  supabase: SupabaseClient,
  query: { search?: string; status?: string; sortBy?: string; sortOrder?: 'asc' | 'desc'; page?: number; limit?: number }
) {
  let dbQuery = supabase.from('management_leads').select('*', { count: 'exact' });

  if (query.status && query.status !== 'all') {
    dbQuery = dbQuery.eq('status', query.status);
  }

  if (query.search) {
    const s = query.search.trim();
    dbQuery = dbQuery.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,business_name.ilike.%${s}%,requirements.ilike.%${s}%`);
  }

  const sortCol = query.sortBy === 'fullName' ? 'full_name' : 'created_at';
  const ascending = query.sortOrder === 'asc';
  dbQuery = dbQuery.order(sortCol, { ascending });

  const page = query.page || 1;
  const limit = query.limit || 20;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  dbQuery = dbQuery.range(from, to);

  const { data: rows, count: totalCount, error } = await dbQuery;
  if (error) throw error;

  // Compute metrics across all leads
  const { data: allStatuses } = await supabase.from('management_leads').select('status');
  const metrics = {
    totalLeads: allStatuses?.length || 0,
    newLeads: allStatuses?.filter((l: any) => l.status === 'new').length || 0,
    discussionLeads: allStatuses?.filter((l: any) => l.status === 'discussion').length || 0,
    approvedLeads: allStatuses?.filter((l: any) => l.status === 'approved').length || 0,
    activeClients: allStatuses?.filter((l: any) => l.status === 'active_client').length || 0,
  };

  const leads = (rows || []).map((row: any) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    normalizedEmail: row.normalized_email || row.email.toLowerCase(),
    phone: row.phone || '',
    businessName: row.business_name || '',
    requestedService: row.requested_service,
    websiteUrl: row.website_url || '',
    requirements: row.requirements,
    preferredContactMethod: row.preferred_contact_method || 'Email',
    status: row.status,
    sourcePage: row.source_page || '/managed-hosting',
    leadType: row.lead_type || 'management',
    assignedAdminId: row.assigned_admin_id,
    internalNotes: row.internal_notes || '',
    agreementStatus: row.agreement_status || 'none',
    paymentStatus: row.payment_status || 'none',
    contactedAt: row.contacted_at,
    approvedAt: row.approved_at,
    approvedBy: row.approved_by,
    invitationSentAt: row.invitation_sent_at,
    convertedClientId: row.converted_client_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return {
    leads,
    total: totalCount || leads.length,
    page,
    totalPages: Math.ceil((totalCount || leads.length) / limit) || 1,
    metrics,
  };
}

export async function getManagementLeadFromSupabase(supabase: SupabaseClient, id: string) {
  const { data: lead, error } = await supabase.from('management_leads').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!lead) return null;

  return {
    lead: {
      id: lead.id,
      fullName: lead.full_name,
      email: lead.email,
      normalizedEmail: lead.normalized_email || lead.email.toLowerCase(),
      phone: lead.phone || '',
      businessName: lead.business_name || '',
      requestedService: lead.requested_service,
      websiteUrl: lead.website_url || '',
      requirements: lead.requirements,
      preferredContactMethod: lead.preferred_contact_method || 'Email',
      status: lead.status,
      sourcePage: lead.source_page || '/managed-hosting',
      leadType: lead.lead_type || 'management',
      assignedAdminId: lead.assigned_admin_id,
      internalNotes: lead.internal_notes || '',
      agreementStatus: lead.agreement_status || 'none',
      paymentStatus: lead.payment_status || 'none',
      contactedAt: lead.contacted_at,
      approvedAt: lead.approved_at,
      approvedBy: lead.approved_by,
      invitationSentAt: lead.invitation_sent_at,
      convertedClientId: lead.converted_client_id,
      createdAt: lead.created_at,
      updatedAt: lead.updated_at,
    },
    agreement: null,
    invitation: null,
    client: null,
  };
}

export async function updateManagementLeadInSupabase(supabase: SupabaseClient, id: string, updates: any) {
  const payload: any = { updated_at: new Date().toISOString() };
  if (updates.status) payload.status = updates.status;
  if (updates.internalNotes !== undefined) payload.internal_notes = updates.internalNotes;
  if (updates.agreementStatus) payload.agreement_status = updates.agreementStatus;
  if (updates.paymentStatus) payload.payment_status = updates.paymentStatus;
  if (updates.businessName !== undefined) payload.business_name = updates.businessName;
  if (updates.phone !== undefined) payload.phone = updates.phone;

  const { data, error } = await supabase
    .from('management_leads')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return { success: true, lead: data };
}

export async function approveManagementLeadInSupabase(supabase: SupabaseClient, id: string, adminUser: { fullName: string }) {
  const { data, error } = await supabase
    .from('management_leads')
    .update({
      status: 'approved',
      approved_at: new Date().toISOString(),
      approved_by: adminUser.fullName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return { success: true, lead: data };
}

export async function inviteManagementLeadInSupabase(supabase: SupabaseClient, id: string) {
  const { data: lead, error: fetchErr } = await supabase.from('management_leads').select('*').eq('id', id).single();
  if (fetchErr || !lead) throw new Error('Lead not found');

  let clientId = lead.converted_client_id;
  if (!clientId) {
    // Check if client_profiles already has this email
    const { data: existingClient } = await supabase
      .from('client_profiles')
      .select('id')
      .eq('email', lead.email.toLowerCase().trim())
      .maybeSingle();

    if (existingClient) {
      clientId = existingClient.id;
    } else {
      const { data: newClient, error: clientErr } = await supabase
        .from('client_profiles')
        .insert({
          business_name: lead.business_name || lead.full_name,
          contact_name: lead.full_name,
          email: lead.email.toLowerCase().trim(),
          phone: lead.phone || '',
          status: 'Active',
          portal_status: 'Invited',
        })
        .select('id')
        .single();

      if (clientErr) throw clientErr;
      clientId = newClient.id;
    }
  }

  const token = `inv_${crypto.randomBytes(24).toString('hex')}`;
  await supabase.from('portal_invitations').insert({
    client_id: clientId,
    email: lead.email.toLowerCase().trim(),
    token,
    status: 'pending',
  });

  await supabase
    .from('management_leads')
    .update({
      status: 'invitation_sent',
      invitation_sent_at: new Date().toISOString(),
      converted_client_id: clientId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  return {
    success: true,
    inviteLink: `/login?invitation=${token}`,
    token,
    clientId,
  };
}

// --- 3. Client Directory ---

export async function getAllClientsDirectoryFromSupabase(
  supabase: SupabaseClient,
  query: { search?: string; status?: string; hasBalance?: string; sortBy?: string; sortOrder?: 'asc' | 'desc'; page?: number; limit?: number }
) {
  let dbQuery = supabase.from('client_profiles').select('*', { count: 'exact' });

  if (query.status && query.status !== 'all') {
    dbQuery = dbQuery.eq('status', query.status);
  }

  if (query.search) {
    const s = query.search.trim();
    dbQuery = dbQuery.or(`business_name.ilike.%${s}%,contact_name.ilike.%${s}%,email.ilike.%${s}%`);
  }

  const sortCol = query.sortBy === 'businessName' ? 'business_name' : 'created_at';
  const ascending = query.sortOrder === 'asc';
  dbQuery = dbQuery.order(sortCol, { ascending });

  const page = query.page || 1;
  const limit = query.limit || 15;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  dbQuery = dbQuery.range(from, to);

  const { data: rows, count: totalCount, error } = await dbQuery;
  if (error) throw error;

  if (!rows || rows.length === 0) {
    return {
      clients: [],
      total: 0,
      page: 1,
      totalPages: 1,
      metrics: {
        totalClients: 0,
        activeClients: 0,
        leadClients: 0,
        totalOutstandingCents: 0,
        totalOutstandingRands: 0,
      },
    };
  }

  const clientIds = rows.map((r: any) => r.id);
  const [
    { data: allProjects },
    { data: allWebsites },
    { data: allInvoices },
  ] = await Promise.all([
    supabase.from('projects').select('id, client_id, stage').in('client_id', clientIds),
    supabase.from('websites').select('id, client_id').in('client_id', clientIds),
    supabase.from('invoices').select('id, client_id, remaining_balance_cents, status').in('client_id', clientIds),
  ]);

  const clients = rows.map((r: any) => {
    const clientProjects = (allProjects || []).filter((p: any) => p.client_id === r.id);
    const activeProjectsCount = clientProjects.filter((p: any) => p.stage !== 'Completed' && p.stage !== 'On Hold').length;
    const managedWebsitesCount = (allWebsites || []).filter((w: any) => w.client_id === r.id).length;
    const clientInvoices = (allInvoices || []).filter((i: any) => i.client_id === r.id && i.status !== 'Paid' && i.status !== 'Void');
    const outstandingBalanceCents = clientInvoices.reduce((sum: number, i: any) => sum + (Number(i.remaining_balance_cents) || 0), 0);

    return {
      id: r.id,
      userId: r.user_id,
      businessName: r.business_name,
      contactName: r.contact_name,
      email: r.email,
      billingEmail: r.billing_email || r.email,
      phone: r.phone || '',
      vatNumber: r.vat_number || '',
      status: r.status,
      portalStatus: r.portal_status,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      activeProjectsCount,
      totalProjectsCount: clientProjects.length,
      managedWebsitesCount,
      outstandingBalanceCents,
      outstandingBalanceRands: Math.round(outstandingBalanceCents / 100),
      lastActivityDate: r.updated_at,
    };
  });

  const { data: allProfiles } = await supabase.from('client_profiles').select('status');
  const metrics = {
    totalClients: allProfiles?.length || 0,
    activeClients: allProfiles?.filter((p: any) => p.status === 'Active').length || 0,
    leadClients: allProfiles?.filter((p: any) => p.status === 'Lead').length || 0,
    totalOutstandingCents: clients.reduce((sum: number, c: any) => sum + c.outstandingBalanceCents, 0),
    totalOutstandingRands: Math.round(clients.reduce((sum: number, c: any) => sum + c.outstandingBalanceCents, 0) / 100),
  };

  return {
    clients,
    total: totalCount || clients.length,
    page,
    totalPages: Math.ceil((totalCount || clients.length) / limit) || 1,
    metrics,
  };
}

export async function createClientRecordInSupabase(supabase: SupabaseClient, data: any) {
  const { data: newClient, error } = await supabase
    .from('client_profiles')
    .insert({
      business_name: data.businessName.trim(),
      contact_name: data.contactName.trim(),
      email: data.email.trim().toLowerCase(),
      phone: data.phone?.trim() || '',
      billing_email: data.billingEmail?.trim().toLowerCase() || data.email.trim().toLowerCase(),
      vat_number: data.vatNumber?.trim() || null,
      status: data.status || 'Active',
      portal_status: 'Not Invited',
    })
    .select()
    .single();

  if (error) throw error;
  return {
    id: newClient.id,
    businessName: newClient.business_name,
    contactName: newClient.contact_name,
    email: newClient.email,
    phone: newClient.phone,
    status: newClient.status,
    portalStatus: newClient.portal_status,
    createdAt: newClient.created_at,
    updatedAt: newClient.updated_at,
  };
}

export async function updateClientRecordInSupabase(supabase: SupabaseClient, id: string, updates: any) {
  const payload: any = { updated_at: new Date().toISOString() };
  if (updates.businessName !== undefined) payload.business_name = updates.businessName.trim();
  if (updates.contactName !== undefined) payload.contact_name = updates.contactName.trim();
  if (updates.email !== undefined) payload.email = updates.email.trim().toLowerCase();
  if (updates.phone !== undefined) payload.phone = updates.phone.trim();
  if (updates.billingEmail !== undefined) payload.billing_email = updates.billingEmail.trim().toLowerCase();
  if (updates.address !== undefined) payload.address = updates.address.trim();
  if (updates.vatNumber !== undefined) payload.vat_number = updates.vatNumber.trim();
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.portalStatus !== undefined) payload.portal_status = updates.portalStatus;
  if (updates.internalNotes !== undefined) payload.internal_notes = updates.internalNotes;

  const { data, error } = await supabase
    .from('client_profiles')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return {
    id: data.id,
    businessName: data.business_name,
    contactName: data.contact_name,
    email: data.email,
    phone: data.phone,
    status: data.status,
    portalStatus: data.portal_status,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function inviteClientRecordInSupabase(supabase: SupabaseClient, clientId: string) {
  const { data: client, error: cErr } = await supabase
    .from('client_profiles')
    .select('*')
    .eq('id', clientId)
    .single();

  if (cErr || !client) throw new Error('Client record not found.');

  const token = `inv_${crypto.randomBytes(24).toString('hex')}`;
  await supabase.from('portal_invitations').insert({
    client_id: client.id,
    email: client.email.toLowerCase().trim(),
    token,
    status: 'pending',
  });

  await supabase
    .from('client_profiles')
    .update({
      portal_status: 'Invited',
      updated_at: new Date().toISOString(),
    })
    .eq('id', clientId);

  return {
    success: true,
    inviteLink: `/login?invitation=${token}`,
    token,
  };
}

export async function getClientDetailFromSupabase(supabase: SupabaseClient, id: string) {
  const [
    { data: client, error: cErr },
    { data: projects },
    { data: websites },
    { data: invoices },
    { data: tickets },
  ] = await Promise.all([
    supabase.from('client_profiles').select('*').eq('id', id).maybeSingle(),
    supabase.from('projects').select('*').eq('client_id', id),
    supabase.from('websites').select('*').eq('client_id', id),
    supabase.from('invoices').select('*, invoice_items(*)').eq('client_id', id),
    supabase.from('support_tickets').select('*').eq('client_id', id),
  ]);

  if (cErr || !client) return null;

  return {
    client: {
      id: client.id,
      userId: client.user_id,
      businessName: client.business_name,
      contactName: client.contact_name,
      email: client.email,
      billingEmail: client.billing_email || client.email,
      phone: client.phone || '',
      status: client.status,
      portalStatus: client.portal_status,
      vatNumber: client.vat_number,
      createdAt: client.created_at,
      updatedAt: client.updated_at,
    },
    projects: projects || [],
    websites: websites || [],
    invoices: invoices || [],
    tickets: tickets || [],
    services: [],
  };
}

// --- 4. Projects ---

export async function getAllProjectsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('projects')
    .select('*, client_profiles(business_name, email)');

  if (error) throw error;

  return (data || []).map((p: any) => ({
    id: p.id,
    clientId: p.client_id,
    title: p.title,
    category: p.category,
    description: p.description,
    stage: p.stage,
    progressPercent: p.progress_percent,
    startDate: p.start_date,
    estimatedCompletion: p.estimated_completion,
    milestones: p.milestones || [],
    deliverables: p.deliverables || [],
    updates: p.updates || [],
    clientBusiness: p.client_profiles?.business_name || '',
    clientEmail: p.client_profiles?.email || '',
    createdAt: p.created_at,
  }));
}

// --- 5. Invoices & Billing ---

export async function getAllInvoicesFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('invoices')
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((i: any) => ({
    id: i.id,
    invoiceNumber: i.invoice_number,
    clientId: i.client_id,
    clientBusiness: i.client_profiles?.business_name || '',
    clientContact: i.client_profiles?.contact_name || '',
    recipientEmail: i.client_profiles?.email || '',
    issueDate: i.issue_date,
    dueDate: i.due_date,
    currency: i.currency,
    subtotalCents: Number(i.subtotal_cents),
    vatRatePercent: Number(i.vat_rate_percent),
    vatAmountCents: Number(i.vat_amount_cents),
    totalAmountCents: Number(i.total_amount_cents),
    amountPaidCents: Number(i.amount_paid_cents),
    remainingBalanceCents: Number(i.remaining_balance_cents),
    status: i.status,
    paymentTerms: i.payment_terms,
    bankingDetails: i.banking_details,
    sentAt: i.sent_at,
    paidAt: i.paid_at,
    paymentMethod: i.payment_method,
    notes: i.notes,
    items: (i.invoice_items || []).map((it: any) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPriceCents: Number(it.unit_price_cents),
      totalCents: Number(it.total_cents),
    })),
    createdAt: i.created_at,
    updatedAt: i.updated_at,
  }));
}

export async function getAllPaymentsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('payments')
    .select('*, client_profiles(business_name), invoices(invoice_number)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((p: any) => ({
    id: p.id,
    receiptNumber: p.receipt_number,
    invoiceId: p.invoice_id,
    invoiceNumber: p.invoices?.invoice_number || '',
    clientId: p.client_id,
    clientBusiness: p.client_profiles?.business_name || '',
    amountCents: Number(p.amount_cents),
    currency: p.currency,
    paymentMethod: p.payment_method,
    bankReference: p.bank_reference,
    gatewayProvider: p.gateway_provider,
    status: p.status,
    recordedBy: p.recorded_by,
    recordedAt: p.recorded_at,
    previousBalanceCents: Number(p.previous_balance_cents),
    newBalanceCents: Number(p.new_balance_cents),
    notes: p.notes,
  }));
}

export async function getBillingSummaryFromSupabase(supabase: SupabaseClient) {
  const [
    { data: invoices },
    { data: payments },
  ] = await Promise.all([
    supabase.from('invoices').select('total_amount_cents, amount_paid_cents, remaining_balance_cents, status'),
    supabase.from('payments').select('amount_cents, status'),
  ]);

  const activeInvoices = invoices || [];
  const validPayments = payments || [];

  const totalInvoicedCents = activeInvoices.reduce((sum: number, i: any) => sum + (Number(i.total_amount_cents) || 0), 0);
  const totalPaidCents = validPayments.reduce((sum: number, p: any) => sum + (Number(p.amount_cents) || 0), 0);
  const totalOutstandingCents = activeInvoices
    .filter((i: any) => i.status !== 'Paid' && i.status !== 'Void')
    .reduce((sum: number, i: any) => sum + (Number(i.remaining_balance_cents) || 0), 0);

  return {
    totalInvoicedCents,
    totalInvoicedRands: Math.round(totalInvoicedCents / 100),
    totalPaidCents,
    totalPaidRands: Math.round(totalPaidCents / 100),
    totalOutstandingCents,
    totalOutstandingRands: Math.round(totalOutstandingCents / 100),
    invoiceCount: activeInvoices.length,
    paidCount: activeInvoices.filter((i: any) => i.status === 'Paid').length,
    overdueCount: activeInvoices.filter((i: any) => i.status === 'Overdue').length,
  };
}

// --- 6. Support Tickets & Websites ---

export async function getAllTicketsFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, ticket_messages(*), client_profiles(business_name, contact_name)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((t: any) => ({
    id: t.id,
    ticketNumber: t.ticket_number,
    clientId: t.client_id,
    clientBusiness: t.client_profiles?.business_name || '',
    clientContact: t.client_profiles?.contact_name || '',
    category: t.category,
    priority: t.priority,
    status: t.status,
    subject: t.subject,
    description: t.description,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    messages: (t.ticket_messages || []).map((m: any) => ({
      id: m.id,
      senderId: m.sender_id,
      senderName: m.sender_name,
      senderRole: m.sender_role,
      message: m.message,
      attachments: m.attachments || [],
      timestamp: m.created_at,
    })),
  }));
}

export async function getAllWebsitesFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from('websites')
    .select('*, client_profiles(business_name)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((w: any) => ({
    id: w.id,
    clientId: w.client_id,
    clientBusiness: w.client_profiles?.business_name || '',
    domain: w.domain,
    websiteName: w.website_name,
    url: w.url,
    hostingPlan: w.hosting_plan,
    maintenancePlan: w.maintenance_plan,
    status: w.status,
    sslStatus: w.ssl_status,
    sslProvider: w.ssl_provider,
    backupFrequency: w.backup_frequency,
    lastBackupDate: w.last_backup_date,
    phpOrRuntimeVersion: w.php_or_runtime_version,
    nextRenewalDate: w.next_renewal_date,
    maintenanceNotes: w.maintenance_notes || '',
    createdAt: w.created_at,
    updatedAt: w.updated_at,
  }));
}
