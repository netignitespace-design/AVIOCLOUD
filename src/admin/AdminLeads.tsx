import React, { useState, useEffect, useMemo } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRouter } from '../router/RouterContext';
import { ManagementLead } from '../portal/types';
import {
  Plus,
  AlertCircle,
  Loader2,
  X,
  CheckCircle2,
} from 'lucide-react';
import { LeadDetailView } from './pages/LeadDetailView';

const STAGES = [
  { key: 'new', label: '1. New Enquiry', color: 'border-blue-500/30 bg-blue-500/5 text-blue-600 dark:text-blue-400' },
  { key: 'in_progress', label: '2. In Progress', color: 'border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400' },
  { key: 'quote_sent', label: '3. Quote Sent', color: 'border-orange-500/30 bg-orange-500/5 text-orange-600 dark:text-orange-400' },
  { key: 'awaiting_payment', label: '4. Awaiting Payment', color: 'border-indigo-500/30 bg-indigo-500/5 text-indigo-600 dark:text-indigo-400' },
  { key: 'active_client', label: '5. Won', color: 'border-green-500/30 bg-green-500/5 text-green-600 dark:text-green-400' },
];

export function AdminLeads() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { path, getSearchParam, navigate } = useRouter();

  const [leads, setLeads] = useState<ManagementLead[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showLostLeads, setShowLostLeads] = useState(false);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [leadForLostReason, setLeadForLostReason] = useState<ManagementLead | null>(null);
  const [lostReason, setLostReason] = useState('Price too high');

  const selectedLeadId = path.startsWith('/admin/crm/leads/')
    ? path.replace('/admin/crm/leads/', '').split('?')[0]
    : getSearchParam('leadId');

  const loadLeads = async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const res = await fetch('/api/portal/admin/management-leads?limit=200', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.leads) {
          const mappedLeads = (json.leads as any[]).map((l: any) => {
            let status = l.status;
            if (status === 'contacted' || status === 'discussion' || status === 'discovery') status = 'in_progress';
            if (status === 'awaiting_agreement' || status === 'approved' || status === 'proposal') status = 'quote_sent';
            if (status === 'invitation_sent' || status === 'negotiation') status = 'awaiting_payment';
            if (status === 'won') status = 'active_client';
            if (status === 'lost') status = 'not_proceeding';
            return { ...l, status };
          });
          setLeads(mappedLeads);
        }
      }
    } catch (err) {
      console.warn('Notice loading leads:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLeads();
  }, [token]);

  const handleUpdateLeadStatus = async (leadId: string, newStage: string, reason?: string) => {
    try {
      const res = await fetch(`/api/portal/admin/management-leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: newStage, reason }),
      });
      if (res.ok) loadLeads();
    } catch (err) {
      console.error('Update failed', err);
    } finally {
      setLeadForLostReason(null);
    }
  };

  if (selectedLeadId) {
    return <LeadDetailView leadId={selectedLeadId} onBack={() => navigate('/admin/crm')} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between border-b border-inherit pb-3">
        <h2 className="text-sm font-bold">Pipeline</h2>
        <label className="flex items-center gap-2 text-xs font-mono cursor-pointer">
          <input type="checkbox" checked={showLostLeads} onChange={(e) => setShowLostLeads(e.target.checked)} />
          Show Lost Leads
        </label>
      </div>

      <div className="overflow-x-auto pb-4 pt-1">
        <div className="flex gap-4 min-w-[1000px] items-stretch">
          {STAGES.map((col) => (
            <div key={col.key} className={`flex-1 min-w-[200px] rounded-2xl border p-3 flex flex-col gap-3 ${col.color} ${isDark ? 'bg-[#14141A]' : 'bg-[#FAFAFA]'}`}>
              <div className="flex items-center justify-between pb-2 border-b border-inherit">
                <span className="text-xs font-bold">{col.label}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-zinc-500/10">{leads.filter((l) => l.status === col.key).length}</span>
              </div>
              <div className="flex flex-col gap-2.5">
                {leads.filter((l) => l.status === col.key).map((lead) => (
                  <div key={lead.id} onClick={() => navigate(`/admin/crm/leads/${lead.id}`)} className="p-3 rounded-xl border cursor-pointer hover:shadow-sm">
                    <div className="font-bold text-xs truncate">{lead.businessName || lead.fullName}</div>
                    <div className="text-[11px] opacity-70 truncate">{lead.fullName}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {showLostLeads && (
             <div className={`flex-1 min-w-[200px] rounded-2xl border p-3 flex flex-col gap-3 border-zinc-500/30 bg-zinc-500/5`}>
               <div className="flex items-center justify-between pb-2 border-b border-inherit">
                 <span className="text-xs font-bold text-zinc-500">Lost</span>
               </div>
               <div className="flex flex-col gap-2.5">
                {leads.filter((l) => l.status === 'not_proceeding').map((lead) => (
                  <div key={lead.id} onClick={() => navigate(`/admin/crm/leads/${lead.id}`)} className="p-3 rounded-xl border cursor-pointer hover:shadow-sm">
                    <div className="font-bold text-xs truncate">{lead.businessName || lead.fullName}</div>
                  </div>
                ))}
               </div>
             </div>
          )}
        </div>
      </div>
    </div>
  );
}
