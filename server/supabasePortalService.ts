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
    { count: activeClientsCount, error: cErr },
    { count: activeProjectsCount, error: pErr },
    { count: pendingTicketsCount, error: ptErr },
    { count: urgentTicketsCount, error: utErr },
    { data: invoicesData, error: iErr },
    { count: managedWebsitesCount, error: wErr },
    { data: recentLeads, error: lErr },
    { data: recentProjects, error: rpErr },
    { data: latestTickets, error: ltErr },
    { data: websitesRenewals, error: wrErr },
  ] = await Promise.all([
    supabase.from('client_profiles').select('*', { count: 'exact', head: true }).eq('status', 'Active'),
    supabase.from('projects').select('*', { count: 'exact', head: true }).not('stage', 'in', '("Completed","On Hold")'),
    supabase.from('support_tickets').select('*', { count: 'exact', head: true }).in('status', ['Submitted', 'In Progress', 'Waiting for Client']),
    supabase.from('support_tickets').select('*', { count: 'exact', head: true }).eq('priority', 'Urgent').not('status', 'eq', 'Completed'),
    supabase.from('invoices').select('remaining_balance_cents, total_amount_cents, status'),
    supabase.from('websites').select('*', { count: 'exact', head: true }).eq('status', 'Active'),
    supabase.from('management_leads').select('*').order('created_at', { ascending: false }).limit(6),
    supabase.from('projects').select('id, title, stage, estimated_completion, milestones, client_profiles(business_name)').not('stage', 'eq', 'Completed').order('created_at', { ascending: false }).limit(5),
    supabase.from('support_tickets').select('id, ticket_number, subject, priority, status, category, client_profiles(business_name)').not('status', 'eq', 'Completed').order('created_at', { ascending: false }).limit(5),
    supabase.from('websites').select('id, domain, hosting_plan, next_renewal_date, client_profiles(business_name)').order('next_renewal_date', { ascending: true }).limit(5),
  ]);

  if (cErr || pErr || ptErr || utErr || iErr || wErr || lErr || rpErr || ltErr || wrErr) {
    const firstErr = cErr || pErr || ptErr || utErr || iErr || wErr || lErr || rpErr || ltErr || wrErr;
    throw new Error(firstErr?.message || 'Database error querying operations dashboard');
  }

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

  const mappedRecentProjects = (recentProjects || []).map((p: any) => ({
    id: p.id,
    title: p.title,
    stage: p.stage,
    estimatedCompletion: p.estimated_completion || 'Active',
    clientBusiness: (p.client_profiles as any)?.business_name || 'Client',
  }));

  const mappedLatestTickets = (latestTickets || []).map((t: any) => ({
    id: t.id,
    ticketNumber: t.ticket_number,
    subject: t.subject,
    priority: t.priority,
    status: t.status,
    category: t.category,
    clientBusiness: (t.client_profiles as any)?.business_name || 'Client',
  }));

  const mappedRenewals = (websitesRenewals || []).map((w: any) => ({
    id: w.id,
    domain: w.domain,
    hostingPlan: w.hosting_plan,
    renewalDate: w.next_renewal_date || 'Active',
    clientName: (w.client_profiles as any)?.business_name || 'Client',
  }));

  const tasksDueSoon: any[] = [];
  (recentProjects || []).forEach((p: any) => {
    if (Array.isArray(p.milestones)) {
      p.milestones.forEach((m: any) => {
        if (m.status !== 'completed' && m.dueDate) {
          tasksDueSoon.push({
            projectTitle: p.title,
            milestoneTitle: m.title,
            dueDate: m.dueDate,
          });
        }
      });
    }
  });

  return {
    metrics: {
      activeClientsCount: activeClientsCount || 0,
      activeProjectsCount: activeProjectsCount || 0,
      pendingTicketsCount: pendingTicketsCount || 0,
      urgentTicketsCount: urgentTicketsCount || 0,
      tasksDueSoonCount: tasksDueSoon.length,
      outstandingInvoiceTotal,
      outstandingInvoiceTotalCents,
      outstandingInvoiceCount,
      managedWebsitesCount: managedWebsitesCount || 0,
    },
    recentProjects: mappedRecentProjects,
    latestTickets: mappedLatestTickets,
    tasksDueSoon,
    upcomingRenewals: mappedRenewals,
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

export async function declineManagementLeadInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: { id: string; fullName: string },
  reason?: string
) {
  const { data: lead, error: fetchErr } = await supabase
    .from('management_leads')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !lead) {
    throw new Error('Lead not found.');
  }

  const existingNotes = lead.internal_notes || '';
  const timestamp = new Date().toISOString().split('T')[0];
  const declineNote = reason?.trim()
    ? `\n[Declined on ${timestamp} by ${adminUser.fullName}: ${reason.trim()}]`
    : `\n[Declined on ${timestamp} by ${adminUser.fullName}]`;
  const updatedNotes = (existingNotes + declineNote).trim();

  const { data: updatedLead, error: updateErr } = await supabase
    .from('management_leads')
    .update({
      status: 'not_proceeding',
      internal_notes: updatedNotes,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (updateErr) throw updateErr;

  try {
    await supabase.from('audit_events').insert({
      actor_id: adminUser.id,
      actor_name: adminUser.fullName,
      actor_role: 'admin',
      target_type: 'lead',
      target_id: id,
      action: 'LEAD_DECLINED',
      description: `Lead "${lead.full_name}" declined by ${adminUser.fullName}${reason ? `: ${reason.trim()}` : ''}`,
      metadata: { leadId: id, fullName: lead.full_name, email: lead.email, reason: reason?.trim() || null },
    });
  } catch {
    // Non-blocking
  }

  return { success: true, lead: updatedLead };
}

export async function deleteManagementLeadInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: { id: string; fullName: string }
) {
  const { data: lead, error: fetchErr } = await supabase
    .from('management_leads')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !lead) {
    throw new Error('Lead not found.');
  }

  const { error: deleteErr } = await supabase
    .from('management_leads')
    .delete()
    .eq('id', id);

  if (deleteErr) throw deleteErr;

  try {
    await supabase.from('audit_events').insert({
      actor_id: adminUser.id,
      actor_name: adminUser.fullName,
      actor_role: 'admin',
      target_type: 'lead',
      target_id: id,
      action: 'LEAD_DELETED',
      description: `Lead "${lead.full_name}" (${lead.email}) permanently deleted by ${adminUser.fullName}`,
      metadata: { leadId: id, fullName: lead.full_name, email: lead.email },
    });
  } catch {
    // Non-blocking
  }

  return { success: true, message: `Lead "${lead.full_name}" permanently deleted.` };
}

export async function bulkDeclineManagementLeadsInSupabase(
  supabase: SupabaseClient,
  leadIds: string[],
  adminUser: { id: string; fullName: string },
  reason?: string
) {
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    throw new Error('No leads specified for bulk decline.');
  }

  const validIds = leadIds.filter((id) => typeof id === 'string' && id.trim().length > 0);
  if (validIds.length === 0) {
    throw new Error('No valid lead IDs provided.');
  }

  const { data: leads, error: fetchErr } = await supabase
    .from('management_leads')
    .select('id, full_name, email, internal_notes')
    .in('id', validIds);

  if (fetchErr) throw fetchErr;

  const foundIds = new Set((leads || []).map((l: any) => l.id));
  const failedIds: string[] = [];
  validIds.forEach((id) => {
    if (!foundIds.has(id)) failedIds.push(id);
  });

  const timestamp = new Date().toISOString().split('T')[0];
  const declineSuffix = reason?.trim()
    ? `\n[Bulk declined on ${timestamp} by ${adminUser.fullName}: ${reason.trim()}]`
    : `\n[Bulk declined on ${timestamp} by ${adminUser.fullName}]`;

  let updatedCount = 0;
  for (const lead of (leads || [])) {
    const existingNotes = lead.internal_notes || '';
    const updatedNotes = (existingNotes + declineSuffix).trim();

    const { error: updErr } = await supabase
      .from('management_leads')
      .update({
        status: 'not_proceeding',
        internal_notes: updatedNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', lead.id);

    if (updErr) {
      failedIds.push(lead.id);
    } else {
      updatedCount++;
    }
  }

  try {
    await supabase.from('audit_events').insert({
      actor_id: adminUser.id,
      actor_name: adminUser.fullName,
      actor_role: 'admin',
      target_type: 'lead',
      target_id: 'bulk',
      action: 'LEADS_BULK_DECLINED',
      description: `Bulk declined ${updatedCount} leads by ${adminUser.fullName}${reason ? `: ${reason.trim()}` : ''}`,
      metadata: { updatedCount, failedCount: failedIds.length, leadIds: validIds, reason: reason?.trim() || null },
    });
  } catch {
    // Non-blocking
  }

  return {
    success: true,
    updatedCount,
    failedCount: failedIds.length,
    failedIds,
    message: `${updatedCount} lead${updatedCount === 1 ? '' : 's'} successfully declined.${failedIds.length > 0 ? ` ${failedIds.length} failed.` : ''}`,
  };
}

export async function bulkDeleteManagementLeadsInSupabase(
  supabase: SupabaseClient,
  leadIds: string[],
  adminUser: { id: string; fullName: string }
) {
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    throw new Error('No leads specified for bulk deletion.');
  }

  const validIds = leadIds.filter((id) => typeof id === 'string' && id.trim().length > 0);
  if (validIds.length === 0) {
    throw new Error('No valid lead IDs provided.');
  }

  const { data: leads, error: fetchErr } = await supabase
    .from('management_leads')
    .select('id, full_name, email')
    .in('id', validIds);

  if (fetchErr) throw fetchErr;

  const foundIds = (leads || []).map((l: any) => l.id);
  const notFoundIds = validIds.filter((id) => !foundIds.includes(id));

  if (foundIds.length === 0) {
    return {
      success: false,
      deletedCount: 0,
      failedCount: notFoundIds.length,
      failedIds: notFoundIds,
      message: 'None of the specified leads were found in the database.',
    };
  }

  const { error: delErr } = await supabase
    .from('management_leads')
    .delete()
    .in('id', foundIds);

  if (delErr) {
    throw delErr;
  }

  try {
    await supabase.from('audit_events').insert({
      actor_id: adminUser.id,
      actor_name: adminUser.fullName,
      actor_role: 'admin',
      target_type: 'lead',
      target_id: 'bulk',
      action: 'LEADS_BULK_DELETED',
      description: `Bulk deleted ${foundIds.length} leads by ${adminUser.fullName}`,
      metadata: { deletedCount: foundIds.length, leadIds: foundIds },
    });
  } catch {
    // Non-blocking
  }

  return {
    success: true,
    deletedCount: foundIds.length,
    failedCount: notFoundIds.length,
    failedIds: notFoundIds,
    message: `${foundIds.length} lead${foundIds.length === 1 ? '' : 's'} permanently deleted.${notFoundIds.length > 0 ? ` ${notFoundIds.length} not found.` : ''}`,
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

// --- 7. Live Supabase Invoice Creation & Lifecycle ---

export async function createInvoiceInSupabase(
  supabase: SupabaseClient,
  _adminUser: { id: string; fullName: string },
  data: any
) {
  if (!data.clientId) {
    throw new Error('Client selection is required.');
  }

  // Verify client exists
  const { data: client, error: cErr } = await supabase
    .from('client_profiles')
    .select('id, business_name, contact_name, email')
    .eq('id', data.clientId)
    .single();

  if (cErr || !client) {
    throw new Error('Client record not found.');
  }

  const { count } = await supabase.from('invoices').select('*', { count: 'exact', head: true });
  const nextNum = `INV-2026-${String((count || 0) + 1).padStart(3, '0')}`;

  const rawItems = Array.isArray(data.items) && data.items.length > 0 ? data.items : [];
  const items = rawItems.map((it: any) => {
    const quantity = Number(it.quantity) || 1;
    const unitPriceCents =
      it.unitPriceCents !== undefined
        ? Math.round(Number(it.unitPriceCents))
        : Math.round((Number(it.unitPrice) || 0) * 100);
    const totalCents = Math.round(quantity * unitPriceCents);
    return {
      description: String(it.description || 'Professional Services').trim(),
      quantity,
      unitPriceCents,
      totalCents,
    };
  });

  if (items.length === 0) {
    throw new Error('At least one valid line item is required.');
  }

  const subtotalCents = items.reduce((s: number, it: any) => s + it.totalCents, 0);
  const vatRatePercent = data.vatRatePercent !== undefined ? Number(data.vatRatePercent) : 15;
  const vatAmountCents = Math.round((subtotalCents * vatRatePercent) / 100);
  const totalAmountCents = subtotalCents + vatAmountCents;
  const remainingBalanceCents = totalAmountCents;
  const amountPaidCents = 0;

  const bankingDetails = {
    bankName: 'First National Bank (FNB)',
    accountHolder: 'AVIO CLOUD (PTY) LTD',
    accountNumber: '62849102914',
    branchCode: '250655',
    accountType: 'Commercial Cheque Account',
    paymentReference: nextNum,
  };

  const { data: invRow, error: invErr } = await supabase
    .from('invoices')
    .insert({
      invoice_number: nextNum,
      client_id: client.id,
      issue_date: data.issueDate || new Date().toISOString().split('T')[0],
      due_date: data.dueDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
      currency: 'ZAR',
      subtotal_cents: subtotalCents,
      vat_rate_percent: vatRatePercent,
      vat_amount_cents: vatAmountCents,
      total_amount_cents: totalAmountCents,
      amount_paid_cents: amountPaidCents,
      remaining_balance_cents: remainingBalanceCents,
      status: 'Draft',
      payment_terms: data.paymentTerms || 'Net 15 Days',
      banking_details: bankingDetails,
      notes: data.notes || 'Payment due within invoice terms via EFT transfer.',
      internal_notes: data.internalNotes || '',
    })
    .select('*, client_profiles(business_name, contact_name, email)')
    .single();

  if (invErr) throw invErr;

  const itemRows = items.map((it: any) => ({
    invoice_id: invRow.id,
    description: it.description,
    quantity: it.quantity,
    unit_price_cents: it.unitPriceCents,
    total_cents: it.totalCents,
  }));

  const { data: insertedItems, error: itemsErr } = await supabase
    .from('invoice_items')
    .insert(itemRows)
    .select('*');

  if (itemsErr) throw itemsErr;

  return {
    id: invRow.id,
    invoiceNumber: invRow.invoice_number,
    clientId: invRow.client_id,
    clientBusiness: client.business_name,
    clientContact: client.contact_name,
    recipientEmail: client.email,
    issueDate: invRow.issue_date,
    dueDate: invRow.due_date,
    currency: invRow.currency,
    subtotalCents: Number(invRow.subtotal_cents),
    vatRatePercent: Number(invRow.vat_rate_percent),
    vatAmountCents: Number(invRow.vat_amount_cents),
    totalAmountCents: Number(invRow.total_amount_cents),
    amountPaidCents: Number(invRow.amount_paid_cents),
    remainingBalanceCents: Number(invRow.remaining_balance_cents),
    status: invRow.status,
    paymentTerms: invRow.payment_terms,
    bankingDetails: invRow.banking_details,
    notes: invRow.notes,
    items: (insertedItems || []).map((it: any) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPriceCents: Number(it.unit_price_cents),
      totalCents: Number(it.total_cents),
    })),
    createdAt: invRow.created_at,
    updatedAt: invRow.updated_at,
  };
}

export async function sendInvoiceInSupabase(
  supabase: SupabaseClient,
  id: string,
  adminUser: { id: string; fullName: string }
) {
  const { data, error } = await supabase
    .from('invoices')
    .update({
      status: 'Sent',
      sent_at: new Date().toISOString(),
      sent_by: adminUser.fullName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .single();

  if (error) throw error;
  return data;
}

export async function voidInvoiceInSupabase(
  supabase: SupabaseClient,
  id: string,
  _adminUser: { id: string; fullName: string },
  reason?: string
) {
  const { data, error } = await supabase
    .from('invoices')
    .update({
      status: 'Void',
      internal_notes: reason ? `Voided: ${reason}` : 'Voided by administrator',
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .single();

  if (error) throw error;
  return data;
}

export async function recordEftPaymentInSupabase(
  supabase: SupabaseClient,
  adminUser: { id: string; fullName: string },
  data: {
    invoiceId: string;
    amountCents: number;
    bankReference?: string;
    receivedDate?: string;
    notes?: string;
  }
) {
  const { data: invoice, error: invErr } = await supabase
    .from('invoices')
    .select('*, client_profiles(business_name)')
    .eq('id', data.invoiceId)
    .single();

  if (invErr || !invoice) throw new Error('Invoice not found');

  const amountCents = Math.round(Number(data.amountCents));
  if (!amountCents || amountCents <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const currentRemaining = Number(invoice.remaining_balance_cents);
  if (amountCents > currentRemaining) {
    throw new Error(
      `Payment amount (R ${(amountCents / 100).toFixed(2)}) exceeds remaining invoice balance (R ${(currentRemaining / 100).toFixed(2)}).`
    );
  }

  const newAmountPaid = Number(invoice.amount_paid_cents) + amountCents;
  const newRemaining = Number(invoice.total_amount_cents) - newAmountPaid;
  const newStatus = newRemaining === 0 ? 'Paid' : 'Partially Paid';

  const { count: payCount } = await supabase.from('payments').select('*', { count: 'exact', head: true });
  const receiptNumber = `RCT-2026-${String((payCount || 0) + 1).padStart(3, '0')}`;

  const { data: paymentRow, error: payErr } = await supabase
    .from('payments')
    .insert({
      receipt_number: receiptNumber,
      invoice_id: invoice.id,
      client_id: invoice.client_id,
      amount_cents: amountCents,
      currency: 'ZAR',
      payment_method: 'EFT',
      bank_reference: data.bankReference?.trim() || `EFT-${Date.now().toString().slice(-6)}`,
      status: 'Completed',
      recorded_by: adminUser.fullName,
      previous_balance_cents: currentRemaining,
      new_balance_cents: newRemaining,
      notes: data.notes?.trim() || '',
    })
    .select('*, client_profiles(business_name), invoices(invoice_number)')
    .single();

  if (payErr) throw payErr;

  const { data: updatedInvoice, error: updateErr } = await supabase
    .from('invoices')
    .update({
      amount_paid_cents: newAmountPaid,
      remaining_balance_cents: newRemaining,
      status: newStatus,
      paid_at: newRemaining === 0 ? new Date().toISOString() : invoice.paid_at,
      payment_method: 'EFT',
      updated_at: new Date().toISOString(),
    })
    .eq('id', invoice.id)
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .single();

  if (updateErr) throw updateErr;

  return {
    success: true,
    payment: {
      id: paymentRow.id,
      receiptNumber: paymentRow.receipt_number,
      invoiceId: paymentRow.invoice_id,
      invoiceNumber: paymentRow.invoices?.invoice_number || invoice.invoice_number,
      clientId: paymentRow.client_id,
      clientBusiness: paymentRow.client_profiles?.business_name || invoice.client_profiles?.business_name || '',
      amountCents: Number(paymentRow.amount_cents),
      currency: paymentRow.currency,
      paymentMethod: paymentRow.payment_method,
      bankReference: paymentRow.bank_reference,
      status: paymentRow.status,
      recordedBy: paymentRow.recorded_by,
      recordedAt: paymentRow.created_at,
      previousBalanceCents: Number(paymentRow.previous_balance_cents),
      newBalanceCents: Number(paymentRow.new_balance_cents),
      notes: paymentRow.notes,
    },
    invoice: {
      id: updatedInvoice.id,
      invoiceNumber: updatedInvoice.invoice_number,
      clientId: updatedInvoice.client_id,
      clientBusiness: updatedInvoice.client_profiles?.business_name || '',
      totalAmountCents: Number(updatedInvoice.total_amount_cents),
      amountPaidCents: Number(updatedInvoice.amount_paid_cents),
      remainingBalanceCents: Number(updatedInvoice.remaining_balance_cents),
      status: updatedInvoice.status,
    },
  };
}

export async function getReceiptByIdFromSupabase(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase
    .from('payments')
    .select('*, invoices(*), client_profiles(*)')
    .or(`id.eq.${id},receipt_number.eq.${id}`)
    .maybeSingle();

  if (error || !data) return null;

  return {
    payment: {
      id: data.id,
      receiptNumber: data.receipt_number,
      invoiceId: data.invoice_id,
      invoiceNumber: data.invoices?.invoice_number || '',
      clientId: data.client_id,
      clientBusiness: data.client_profiles?.business_name || '',
      amountCents: Number(data.amount_cents),
      currency: data.currency,
      paymentMethod: data.payment_method,
      bankReference: data.bank_reference,
      gatewayProvider: data.gateway_provider,
      status: data.status,
      recordedBy: data.recorded_by,
      recordedAt: data.created_at,
      previousBalanceCents: Number(data.previous_balance_cents),
      newBalanceCents: Number(data.new_balance_cents),
      notes: data.notes,
    },
    invoice: data.invoices,
    client: data.client_profiles,
  };
}

// --- 8. Client Portal Direct Supabase Access ---

export async function getClientOverviewFromSupabase(
  supabase: SupabaseClient,
  clientId: string,
  clientName: string,
  businessName: string
) {
  const [
    { data: projects, error: pErr },
    { data: tickets, error: tErr },
    { data: websites, error: wErr },
    { data: invoices, error: iErr },
  ] = await Promise.all([
    supabase.from('projects').select('*').eq('client_id', clientId),
    supabase.from('support_tickets').select('*').eq('client_id', clientId),
    supabase.from('websites').select('*').eq('client_id', clientId),
    supabase.from('invoices').select('*').eq('client_id', clientId),
  ]);

  if (pErr || tErr || wErr || iErr) {
    const err = pErr || tErr || wErr || iErr;
    throw new Error(err?.message || 'Database error querying client overview');
  }

  const clientProjects = projects || [];
  const clientTickets = tickets || [];
  const clientWebsites = websites || [];
  const clientInvoices = invoices || [];

  const activeProjects = clientProjects.filter((p: any) => p.stage !== 'Completed');
  const openTickets = clientTickets.filter((t: any) => t.status !== 'Completed');
  const outstandingInvoices = clientInvoices.filter((i: any) => i.status !== 'Paid' && i.status !== 'Void');
  const outstandingTotalCents = outstandingInvoices.reduce((sum: number, i: any) => sum + (Number(i.remaining_balance_cents) || 0), 0);

  const pendingDeliverables: Array<{
    projectId: string;
    projectTitle: string;
    deliverableId: string;
    deliverableTitle: string;
    submittedAt: string;
  }> = [];

  clientProjects.forEach((proj: any) => {
    if (Array.isArray(proj.deliverables)) {
      proj.deliverables.forEach((del: any) => {
        if (del.status === 'pending_review') {
          pendingDeliverables.push({
            projectId: proj.id,
            projectTitle: proj.title,
            deliverableId: del.id,
            deliverableTitle: del.title,
            submittedAt: del.submittedAt || proj.created_at,
          });
        }
      });
    }
  });

  const primaryWebsite = clientWebsites[0] || null;

  return {
    clientName,
    businessName,
    metrics: {
      activeProjectCount: activeProjects.length,
      openTicketCount: openTickets.length,
      outstandingInvoiceTotal: Math.round(outstandingTotalCents / 100),
      outstandingInvoiceTotalCents: outstandingTotalCents,
      outstandingInvoiceCount: outstandingInvoices.length,
      websiteStatus: primaryWebsite ? primaryWebsite.status : 'No Website Linked',
      primaryDomain: primaryWebsite ? primaryWebsite.domain : null,
      nextRenewalDate: primaryWebsite ? primaryWebsite.next_renewal_date : null,
      sslStatus: primaryWebsite ? primaryWebsite.ssl_status : null,
      lastBackupDate: primaryWebsite ? primaryWebsite.last_backup_date : null,
    },
    pendingDeliverables,
    recentActivity: [],
    notifications: [],
  };
}

export async function getClientProjectsFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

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
    createdAt: p.created_at,
  }));
}

export async function getClientProjectFromSupabase(supabase: SupabaseClient, clientId: string, projectId: string) {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    clientId: data.client_id,
    title: data.title,
    category: data.category,
    description: data.description,
    stage: data.stage,
    progressPercent: data.progress_percent,
    startDate: data.start_date,
    estimatedCompletion: data.estimated_completion,
    milestones: data.milestones || [],
    deliverables: data.deliverables || [],
    updates: data.updates || [],
    createdAt: data.created_at,
  };
}

export async function approveDeliverableInSupabase(supabase: SupabaseClient, clientId: string, projectId: string, deliverableId: string) {
  const project = await getClientProjectFromSupabase(supabase, clientId, projectId);
  if (!project) throw new Error('Project not found');

  const deliverables = project.deliverables.map((d: any) =>
    d.id === deliverableId
      ? { ...d, status: 'approved', approvedAt: new Date().toISOString() }
      : d
  );

  const { error } = await supabase
    .from('projects')
    .update({ deliverables, updated_at: new Date().toISOString() })
    .eq('id', projectId)
    .eq('client_id', clientId);

  if (error) throw error;
  const target = deliverables.find((d: any) => d.id === deliverableId);
  return { success: true, deliverable: target };
}

export async function submitDeliverableFeedbackInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  projectId: string,
  deliverableId: string,
  feedback: string
) {
  const project = await getClientProjectFromSupabase(supabase, clientId, projectId);
  if (!project) throw new Error('Project not found');

  const deliverables = project.deliverables.map((d: any) =>
    d.id === deliverableId
      ? { ...d, status: 'revisions_requested', feedback: feedback.trim() }
      : d
  );

  const { error } = await supabase
    .from('projects')
    .update({ deliverables, updated_at: new Date().toISOString() })
    .eq('id', projectId)
    .eq('client_id', clientId);

  if (error) throw error;
  const target = deliverables.find((d: any) => d.id === deliverableId);
  return { success: true, deliverable: target };
}

export async function getClientTicketsFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, ticket_messages(*)')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((t: any) => ({
    id: t.id,
    ticketNumber: t.ticket_number,
    clientId: t.client_id,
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

export async function getClientTicketFromSupabase(supabase: SupabaseClient, clientId: string, ticketId: string) {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, ticket_messages(*)')
    .eq('id', ticketId)
    .eq('client_id', clientId)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    ticketNumber: data.ticket_number,
    clientId: data.client_id,
    category: data.category,
    priority: data.priority,
    status: data.status,
    subject: data.subject,
    description: data.description,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    messages: (data.ticket_messages || []).map((m: any) => ({
      id: m.id,
      senderId: m.sender_id,
      senderName: m.sender_name,
      senderRole: m.sender_role,
      message: m.message,
      attachments: m.attachments || [],
      timestamp: m.created_at,
    })),
  };
}

export async function createTicketInSupabase(
  supabase: SupabaseClient,
  clientId: string,
  clientName: string,
  data: {
    category: string;
    priority: string;
    subject: string;
    description: string;
  }
) {
  const ticketNumber = `AC-${Math.floor(1000 + Math.random() * 9000)}`;

  const { data: ticketRow, error: tErr } = await supabase
    .from('support_tickets')
    .insert({
      ticket_number: ticketNumber,
      client_id: clientId,
      category: data.category,
      priority: data.priority,
      status: 'Submitted',
      subject: data.subject.trim(),
      description: data.description.trim(),
    })
    .select()
    .single();

  if (tErr) throw tErr;

  const { data: msgRow, error: mErr } = await supabase
    .from('ticket_messages')
    .insert({
      ticket_id: ticketRow.id,
      sender_id: clientId,
      sender_name: clientName,
      sender_role: 'client',
      message: data.description.trim(),
    })
    .select()
    .single();

  if (mErr) throw mErr;

  return {
    id: ticketRow.id,
    ticketNumber: ticketRow.ticket_number,
    clientId: ticketRow.client_id,
    category: ticketRow.category,
    priority: ticketRow.priority,
    status: ticketRow.status,
    subject: ticketRow.subject,
    description: ticketRow.description,
    createdAt: ticketRow.created_at,
    updatedAt: ticketRow.updated_at,
    messages: [
      {
        id: msgRow.id,
        senderId: msgRow.sender_id,
        senderName: msgRow.sender_name,
        senderRole: msgRow.sender_role,
        message: msgRow.message,
        attachments: [],
        timestamp: msgRow.created_at,
      },
    ],
  };
}

export async function addTicketReplyInSupabase(
  supabase: SupabaseClient,
  ticketId: string,
  senderId: string,
  senderName: string,
  senderRole: 'client' | 'support',
  message: string
) {
  const { data: msgRow, error: mErr } = await supabase
    .from('ticket_messages')
    .insert({
      ticket_id: ticketId,
      sender_id: senderId,
      sender_name: senderName,
      sender_role: senderRole,
      message: message.trim(),
    })
    .select()
    .single();

  if (mErr) throw mErr;

  const nextStatus = senderRole === 'client' ? 'In Progress' : 'Waiting for Client';

  await supabase
    .from('support_tickets')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', ticketId);

  const { data: updatedTicket, error: fetchErr } = await supabase
    .from('support_tickets')
    .select('*, ticket_messages(*)')
    .eq('id', ticketId)
    .single();

  if (fetchErr) throw fetchErr;

  return {
    id: updatedTicket.id,
    ticketNumber: updatedTicket.ticket_number,
    clientId: updatedTicket.client_id,
    category: updatedTicket.category,
    priority: updatedTicket.priority,
    status: updatedTicket.status,
    subject: updatedTicket.subject,
    description: updatedTicket.description,
    createdAt: updatedTicket.created_at,
    updatedAt: updatedTicket.updated_at,
    messages: (updatedTicket.ticket_messages || []).map((m: any) => ({
      id: m.id,
      senderId: m.sender_id,
      senderName: m.sender_name,
      senderRole: m.sender_role,
      message: m.message,
      attachments: m.attachments || [],
      timestamp: m.created_at,
    })),
  };
}

export async function getClientWebsitesFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('websites')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data || []).map((w: any) => ({
    id: w.id,
    clientId: w.client_id,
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

export async function getClientInvoicesFromSupabase(supabase: SupabaseClient, clientId: string) {
  const { data, error } = await supabase
    .from('invoices')
    .select('*, invoice_items(*), client_profiles(business_name, contact_name, email)')
    .eq('client_id', clientId)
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

export async function getInvoiceByIdFromSupabase(supabase: SupabaseClient, id: string) {
  const { data, error } = await supabase
    .from('invoices')
    .select('*, invoice_items(*), client_profiles(id, business_name, contact_name, email)')
    .eq('id', id)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    invoiceNumber: data.invoice_number,
    clientId: data.client_id,
    clientBusiness: data.client_profiles?.business_name || '',
    clientContact: data.client_profiles?.contact_name || '',
    recipientEmail: data.client_profiles?.email || '',
    issueDate: data.issue_date,
    dueDate: data.due_date,
    currency: data.currency || 'ZAR',
    subtotalCents: Number(data.subtotal_cents),
    vatRatePercent: Number(data.vat_rate_percent),
    vatAmountCents: Number(data.vat_amount_cents),
    totalAmountCents: Number(data.total_amount_cents),
    amountPaidCents: Number(data.amount_paid_cents),
    remainingBalanceCents: Number(data.remaining_balance_cents),
    status: data.status,
    paymentTerms: data.payment_terms,
    bankingDetails: data.banking_details,
    sentAt: data.sent_at,
    paidAt: data.paid_at,
    paymentMethod: data.payment_method,
    notes: data.notes,
    items: (data.invoice_items || []).map((it: any) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPriceCents: Number(it.unit_price_cents),
      totalCents: Number(it.total_cents),
    })),
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function processYocoPaymentInSupabase(
  supabase: SupabaseClient,
  data: {
    eventId: string;
    invoiceId: string;
    amountCents: number;
    transactionId: string;
    customerEmail?: string;
    paymentMethodDetails?: any;
  }
): Promise<{ success: boolean; duplicate?: boolean; payment?: any; error?: string }> {
  // 1. Transaction Idempotency Check in Supabase payments table
  if (data.transactionId) {
    const { data: existingTxn } = await supabase
      .from('payments')
      .select('*, invoices(invoice_number), client_profiles(business_name)')
      .eq('bank_reference', data.transactionId)
      .maybeSingle();

    if (existingTxn) {
      if (existingTxn.invoice_id !== data.invoiceId || Number(existingTxn.amount_cents) !== data.amountCents) {
        return {
          success: false,
          error: 'Idempotency conflict: transaction ID already recorded with differing invoice or amount.',
        };
      }
      return { success: true, duplicate: true, payment: existingTxn };
    }
  }

  // 2. Fetch target invoice from Supabase
  const { data: invoice, error: invErr } = await supabase
    .from('invoices')
    .select('*, client_profiles(business_name, contact_name, email)')
    .eq('id', data.invoiceId)
    .single();

  if (invErr || !invoice) {
    return { success: false, error: `Invoice "${data.invoiceId}" not found in database.` };
  }

  if (invoice.status === 'Void') {
    return { success: false, error: 'Cannot record payment on voided invoice.' };
  }

  const currentRemaining = Number(invoice.remaining_balance_cents);
  if (currentRemaining <= 0) {
    return { success: false, error: `Invoice ${invoice.invoice_number} is already settled in full.` };
  }

  if (data.amountCents <= 0) {
    return { success: false, error: 'Payment amount must be greater than zero cents.' };
  }

  if (data.amountCents > currentRemaining) {
    return {
      success: false,
      error: `Payment amount (R ${(data.amountCents / 100).toFixed(2)}) exceeds remaining balance (R ${(currentRemaining / 100).toFixed(2)}).`,
    };
  }

  const paymentAmountCents = Math.round(data.amountCents);
  const newAmountPaid = Number(invoice.amount_paid_cents) + paymentAmountCents;
  const newRemaining = Math.max(0, currentRemaining - paymentAmountCents);
  const newStatus = newRemaining === 0 ? 'Paid' : 'Partially Paid';

  // 3. Sequential Receipt Numbering
  const { count: payCount } = await supabase.from('payments').select('*', { count: 'exact', head: true });
  const currentYear = new Date().getFullYear();
  const receiptNumber = `RCT-${currentYear}-${String((payCount || 0) + 1).padStart(3, '0')}`;

  // 4. Insert Verified Payment Record in Supabase
  const { data: paymentRow, error: payErr } = await supabase
    .from('payments')
    .insert({
      receipt_number: receiptNumber,
      invoice_id: invoice.id,
      client_id: invoice.client_id,
      amount_cents: paymentAmountCents,
      currency: 'ZAR',
      payment_method: 'Yoco',
      bank_reference: data.transactionId,
      gateway_provider: 'yoco',
      status: 'Completed',
      recorded_by: 'Yoco Webhook',
      previous_balance_cents: currentRemaining,
      new_balance_cents: newRemaining,
      notes: `Verified Yoco online card payment (Txn: ${data.transactionId})`,
    })
    .select('*, client_profiles(business_name), invoices(invoice_number)')
    .single();

  if (payErr) {
    console.error('Error inserting Yoco payment record to Supabase:', payErr);
    return { success: false, error: payErr.message };
  }

  // 5. Update Invoice Balance & Status in Supabase
  const { error: updateErr } = await supabase
    .from('invoices')
    .update({
      amount_paid_cents: newAmountPaid,
      remaining_balance_cents: newRemaining,
      status: newStatus,
      paid_at: newRemaining === 0 ? new Date().toISOString() : invoice.paid_at,
      payment_method: 'Yoco',
      updated_at: new Date().toISOString(),
    })
    .eq('id', invoice.id);

  if (updateErr) {
    console.error('Error updating invoice status after Yoco payment:', updateErr);
    return { success: false, error: updateErr.message };
  }

  return {
    success: true,
    payment: {
      id: paymentRow.id,
      receiptNumber: paymentRow.receipt_number,
      invoiceId: paymentRow.invoice_id,
      invoiceNumber: paymentRow.invoices?.invoice_number || invoice.invoice_number,
      clientId: paymentRow.client_id,
      clientBusiness: paymentRow.client_profiles?.business_name || '',
      amountCents: Number(paymentRow.amount_cents),
      currency: paymentRow.currency,
      paymentMethod: paymentRow.payment_method,
      bankReference: paymentRow.bank_reference,
      gatewayProvider: paymentRow.gateway_provider,
      status: paymentRow.status,
      recordedBy: paymentRow.recorded_by,
      recordedAt: paymentRow.recorded_at,
      previousBalanceCents: Number(paymentRow.previous_balance_cents),
      newBalanceCents: Number(paymentRow.new_balance_cents),
      notes: paymentRow.notes,
    },
  };
}

// ==========================================
// 8. Authoritative Supabase Affiliate Services
// ==========================================

export async function getAdminAffiliatesOverviewFromSupabase(supabase: SupabaseClient) {
  const [
    { count: totalCount, error: totalErr },
    { count: activeCount, error: activeErr },
    { count: pendingCount, error: pendingErr },
    { count: suspendedCount, error: suspendedErr },
    { count: archivedCount, error: archivedErr },
    { count: totalReferralsCount, error: refErr },
    { count: convertedReferralsCount, error: convErr },
    { data: commissions, error: commsErr },
    { data: payouts, error: payoutsErr },
  ] = await Promise.all([
    supabase.from('affiliates').select('*', { count: 'exact', head: true }),
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).eq('status', 'Approved').not('status', 'eq', 'Archived'),
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).eq('status', 'Pending'),
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).eq('status', 'Suspended'),
    supabase.from('affiliates').select('*', { count: 'exact', head: true }).or('status.eq.Archived,is_archived.eq.true'),
    supabase.from('affiliate_referrals').select('*', { count: 'exact', head: true }),
    supabase.from('affiliate_referrals').select('*', { count: 'exact', head: true }).or('status.eq.Active Client,converted_at.not.is.null'),
    supabase.from('affiliate_commissions').select('status, qualifying_amount_cents, commission_amount_cents'),
    supabase.from('affiliate_payouts').select('amount_cents'),
  ]);

  if (totalErr || commsErr || payoutsErr) {
    const firstErr = totalErr || commsErr || payoutsErr || activeErr || pendingErr || suspendedErr || archivedErr || refErr || convErr;
    throw new Error(firstErr?.message || 'Database error querying affiliate overview metrics');
  }

  const commList = commissions || [];
  const nonReversed = commList.filter((c: any) => c.status !== 'Reversed');
  const totalRevenueAttributedCents = nonReversed.reduce((sum: number, c: any) => sum + (Number(c.qualifying_amount_cents) || 0), 0);

  const pendingCommissionCents = commList
    .filter((c: any) => c.status === 'Pending')
    .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

  const approvedCommissionCents = commList
    .filter((c: any) => c.status === 'Approved')
    .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

  const paidCommissionCents = commList
    .filter((c: any) => c.status === 'Paid')
    .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

  const reversedCommissionCents = commList
    .filter((c: any) => c.status === 'Reversed')
    .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

  const totalPaidOutCents = (payouts || []).reduce((sum: number, p: any) => sum + (Number(p.amount_cents) || 0), 0);

  return {
    totalAffiliates: totalCount || 0,
    pendingApplications: pendingCount || 0,
    activeAffiliates: activeCount || 0,
    suspendedAffiliates: suspendedCount || 0,
    archivedAffiliates: archivedCount || 0,
    totalReferrals: totalReferralsCount || 0,
    convertedReferrals: convertedReferralsCount || 0,
    totalRevenueAttributedCents,
    pendingCommissionCents,
    approvedCommissionCents,
    paidCommissionCents,
    reversedCommissionCents,
    totalPaidOutCents,
  };
}

export async function getAdminAffiliatesListFromSupabase(
  supabase: SupabaseClient,
  query?: { search?: string; status?: string; page?: number; limit?: number }
) {
  let queryBuilder = supabase.from('affiliates').select('*', { count: 'exact' });

  if (query?.status && query.status !== 'All') {
    if (query.status.toLowerCase() === 'archived') {
      queryBuilder = queryBuilder.or('status.eq.Archived,is_archived.eq.true');
    } else {
      queryBuilder = queryBuilder.eq('status', query.status);
    }
  }

  if (query?.search && query.search.trim()) {
    const s = query.search.trim();
    queryBuilder = queryBuilder.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,referral_code.ilike.%${s}%,promotional_platform.ilike.%${s}%`);
  }

  const page = Math.max(1, query?.page || 1);
  const limit = Math.max(1, query?.limit || 20);
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  queryBuilder = queryBuilder.order('created_at', { ascending: false }).range(from, to);

  const { data: rows, count, error } = await queryBuilder;
  if (error) {
    throw new Error(error.message || 'Error fetching affiliates list');
  }

  const affIds = (rows || []).map((r: any) => r.id);

  // Fetch linked aggregate statistics in parallel
  const [clicksRes, refsRes, commsRes] = await Promise.all([
    affIds.length ? supabase.from('affiliate_clicks').select('affiliate_id') : { data: [] },
    affIds.length ? supabase.from('affiliate_referrals').select('affiliate_id, status, converted_at') : { data: [] },
    affIds.length ? supabase.from('affiliate_commissions').select('affiliate_id, status, commission_amount_cents') : { data: [] },
  ]);

  const clicks = (clicksRes as any).data || [];
  const referrals = (refsRes as any).data || [];
  const commissions = (commsRes as any).data || [];

  const enriched = (rows || []).map((aff: any) => {
    const aClicks = clicks.filter((c: any) => c.affiliate_id === aff.id).length;
    const aRefs = referrals.filter((r: any) => r.affiliate_id === aff.id);
    const aComms = commissions.filter((c: any) => c.affiliate_id === aff.id);

    const approvedUnpaidCents = aComms
      .filter((c: any) => c.status === 'Approved')
      .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

    const totalPaidCents = aComms
      .filter((c: any) => c.status === 'Paid')
      .reduce((sum: number, c: any) => sum + (Number(c.commission_amount_cents) || 0), 0);

    return {
      id: aff.id,
      fullName: aff.full_name,
      email: aff.email,
      normalizedEmail: aff.normalized_email,
      whatsapp: aff.whatsapp,
      country: aff.country,
      businessName: aff.business_name,
      promotionalPlatform: aff.promotional_platform,
      promotionalUrl: aff.promotional_url,
      audienceSize: aff.audience_size,
      audienceDescription: aff.audience_description,
      promotionStrategy: aff.promotion_strategy,
      preferredContactMethod: aff.preferred_contact_method || 'Email',
      termsAccepted: aff.terms_accepted ?? true,
      referralCode: aff.referral_code,
      status: aff.status,
      archived: aff.is_archived || aff.status === 'Archived',
      archivedAt: aff.archived_at,
      reviewNotes: aff.review_notes,
      clicksCount: aClicks,
      referralsCount: aRefs.length,
      convertedCount: aRefs.filter((r: any) => r.status === 'Active Client' || !!r.converted_at).length,
      approvedUnpaidCents,
      totalPaidCents,
      createdAt: aff.created_at,
      updatedAt: aff.updated_at,
      approvedAt: aff.approved_at,
      approvedBy: aff.approved_by,
      payoutDetails: aff.payout_bank_name ? {
        bankName: aff.payout_bank_name,
        accountHolder: aff.payout_account_holder,
        accountNumber: aff.payout_account_number,
        branchCode: aff.payout_branch_code,
        accountType: aff.payout_account_type,
      } : undefined,
    };
  });

  const overview = await getAdminAffiliatesOverviewFromSupabase(supabase);

  return {
    affiliates: enriched,
    totalCount: count || 0,
    page,
    totalPages: Math.ceil((count || 0) / limit),
    overview,
  };
}

export async function canDeleteAffiliateInSupabase(supabase: SupabaseClient, affiliateId: string) {
  const [
    { data: affiliate, error: affErr },
    { data: commissions, error: commsErr },
    { data: payouts, error: payoutsErr },
    { data: referrals, error: refsErr },
  ] = await Promise.all([
    supabase.from('affiliates').select('id, full_name, email').eq('id', affiliateId).maybeSingle(),
    supabase.from('affiliate_commissions').select('id, status').eq('affiliate_id', affiliateId),
    supabase.from('affiliate_payouts').select('id').eq('affiliate_id', affiliateId),
    supabase.from('affiliate_referrals').select('id, client_id, status').eq('affiliate_id', affiliateId),
  ]);

  if (affErr || !affiliate) {
    return { canDelete: false, reason: 'Affiliate partner not found.', linkedReferralsCount: 0, linkedCommissionsCount: 0, linkedPayoutsCount: 0 };
  }

  const commList = commissions || [];
  const payoutList = payouts || [];
  const refList = referrals || [];
  const convertedReferrals = refList.filter((r: any) => !!r.client_id || r.status === 'Active Client' || r.status === 'Completed');

  const hasFinancialRecords = commList.length > 0 || payoutList.length > 0;
  const hasActiveClients = convertedReferrals.length > 0;

  if (hasFinancialRecords || hasActiveClients) {
    const details = [];
    if (commList.length > 0) details.push(`${commList.length} commission record(s)`);
    if (payoutList.length > 0) details.push(`${payoutList.length} payout record(s)`);
    if (convertedReferrals.length > 0) details.push(`${convertedReferrals.length} active client contract(s)`);

    return {
      canDelete: false,
      reason: `Cannot delete partner ${affiliate.full_name}: linked to ${details.join(', ')}. Permanent deletion is blocked to protect financial audit and client contract integrity. Please archive this partner instead.`,
      linkedReferralsCount: refList.length,
      linkedCommissionsCount: commList.length,
      linkedPayoutsCount: payoutList.length,
      hasActiveClientReferrals: hasActiveClients,
    };
  }

  return {
    canDelete: true,
    linkedReferralsCount: refList.length,
    linkedCommissionsCount: 0,
    linkedPayoutsCount: 0,
    hasActiveClientReferrals: false,
  };
}

export async function deleteAffiliateSafelyInSupabase(
  supabase: SupabaseClient,
  affiliateId: string
) {
  const { data, error } = await supabase.rpc('delete_affiliate_safely', {
    target_id: affiliateId,
  });

  if (error) {
    return { success: false, error: error.message };
  }

  if (data && typeof data === 'object') {
    return data;
  }

  return { success: true, message: 'Affiliate partner permanently deleted.' };
}

export async function bulkDeleteAffiliatesInSupabase(
  supabase: SupabaseClient,
  affiliateIds: string[]
) {
  if (!Array.isArray(affiliateIds) || affiliateIds.length === 0) {
    return { success: false, deletedCount: 0, deleted: [], blockedCount: 0, blocked: [] };
  }

  const deleted: { id: string; name: string; email: string }[] = [];
  const blocked: { id: string; name: string; email: string; reason: string }[] = [];

  for (const id of affiliateIds) {
    const { data: a } = await supabase.from('affiliates').select('full_name, email').eq('id', id).maybeSingle();
    const result = await deleteAffiliateSafelyInSupabase(supabase, id);

    if (result && result.success) {
      deleted.push({ id, name: a?.full_name || id, email: a?.email || '' });
    } else {
      blocked.push({
        id,
        name: a?.full_name || id,
        email: a?.email || '',
        reason: result?.error || 'Blocked due to linked financial history.',
      });
    }
  }

  return {
    success: true,
    deletedCount: deleted.length,
    deleted,
    blockedCount: blocked.length,
    blocked,
  };
}

