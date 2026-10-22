import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Users,
  FolderGit2,
  LifeBuoy,
  Clock,
  Receipt,
  Calendar,
  ArrowRight,
  Loader2,
  AlertCircle
} from 'lucide-react';

export function AdminOverview() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [overviewData, setOverviewData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    async function loadAdminOverview() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/portal/admin/overview', {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          throw new Error('Failed to load administrative overview');
        }

        const json = await res.json();
        if (json.success && json.data) {
          setOverviewData(json.data);
        }
      } catch (err: any) {
        setError(err.message || 'Error loading dashboard');
      } finally {
        setIsLoading(false);
      }
    }

    loadAdminOverview();
  }, [token]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading operations...</span>
      </div>
    );
  }

  if (error || !overviewData) {
    return (
      <div
        className={`p-6 rounded-2xl border text-center max-w-md mx-auto ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <AlertCircle className="w-6 h-6 text-[#EF4444] mx-auto mb-2" />
        <p className="text-xs">{error || 'Failed to load administrative data.'}</p>
      </div>
    );
  }

  const { metrics, recentProjects, latestTickets, tasksDueSoon, upcomingRenewals, recentActivity } = overviewData;

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Compact Summary Metrics (6 prioritized key numbers) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* Active Clients */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Active Clients
          </span>
          <span className="text-xl font-bold">{metrics.activeClientsCount}</span>
        </div>

        {/* Active Projects */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Active Projects
          </span>
          <span className="text-xl font-bold">{metrics.activeProjectsCount}</span>
        </div>

        {/* Support Needing Attention */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Support Requests
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-xl font-bold">{metrics.pendingTicketsCount}</span>
            {metrics.urgentTicketsCount > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-red-500/20 text-red-500 font-bold">
                {metrics.urgentTicketsCount} urgent
              </span>
            )}
          </div>
        </div>

        {/* Tasks Due Soon */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Tasks Due Soon
          </span>
          <span className="text-xl font-bold">{metrics.tasksDueSoonCount}</span>
        </div>

        {/* Outstanding Invoices */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Outstanding
          </span>
          <span className="text-lg sm:text-xl font-bold truncate">
            R {metrics.outstandingInvoiceTotal.toLocaleString()}
          </span>
        </div>

        {/* Managed Websites */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border flex flex-col gap-1 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            Live Websites
          </span>
          <span className="text-xl font-bold">{metrics.managedWebsitesCount}</span>
        </div>
      </div>

      {/* 2. Clean Tables / Concise Lists (Recent Projects & Support Requests) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Table: Recent Projects */}
        <div
          className={`rounded-2xl border overflow-hidden ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-tight">Active Projects</h3>
            <button
              onClick={() => navigate('/admin/projects')}
              className={`text-xs hover:underline ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}
            >
              View all
            </button>
          </div>

          <div className="divide-y divide-inherit">
            {recentProjects.map((p: any) => (
              <div
                key={p.id}
                className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs transition-colors ${
                  isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                }`}
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-semibold truncate">{p.title}</span>
                  <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                    {p.clientBusiness} · Target: {p.estimatedCompletion}
                  </span>
                </div>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded shrink-0 ${
                    p.stage === 'Completed'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : isDark
                      ? 'bg-[#27272A] text-[#D4D4D8]'
                      : 'bg-[#F4F4F5] text-[#52525B]'
                  }`}
                >
                  {p.stage}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Table: Latest Support Requests */}
        <div
          className={`rounded-2xl border overflow-hidden ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-tight">Support Requests Needing Attention</h3>
            <button
              onClick={() => navigate('/admin/support')}
              className={`text-xs hover:underline ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}
            >
              View all
            </button>
          </div>

          <div className="divide-y divide-inherit">
            {latestTickets.map((t: any) => (
              <div
                key={t.id}
                onClick={() => navigate('/admin/support')}
                className={`p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs cursor-pointer transition-colors ${
                  isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                }`}
              >
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] opacity-70">{t.ticketNumber}</span>
                    <span className="font-semibold truncate">{t.subject}</span>
                  </div>
                  <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                    {t.clientBusiness} · {t.category}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-semibold ${
                      t.priority === 'Urgent'
                        ? 'bg-red-500/20 text-red-500'
                        : t.priority === 'High'
                        ? 'bg-amber-500/20 text-amber-500'
                        : 'opacity-60'
                    }`}
                  >
                    {t.priority}
                  </span>
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.2 rounded ${
                      t.status === 'Completed'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-blue-500/15 text-blue-500'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Tasks Requiring Attention & Upcoming Renewals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tasks Due Soon */}
        <div
          className={`rounded-2xl border p-5 flex flex-col gap-3 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-inherit">
            <h3 className="text-sm font-bold tracking-tight">Milestones & Tasks Due Soon</h3>
            <Clock className="w-4 h-4 opacity-50" />
          </div>

          {tasksDueSoon.length === 0 ? (
            <p className="text-xs opacity-60 py-4 text-center">No upcoming milestone deadlines.</p>
          ) : (
            <div className="space-y-2">
              {tasksDueSoon.map((task: any, idx: number) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                    isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-semibold truncate">{task.milestoneTitle}</span>
                    <span className={`text-[11px] truncate ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                      {task.projectTitle}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono shrink-0 pl-2 opacity-80">
                    {task.dueDate}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Renewals */}
        <div
          className={`rounded-2xl border p-5 flex flex-col gap-3 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <div className="flex items-center justify-between pb-2 border-b border-inherit">
            <h3 className="text-sm font-bold tracking-tight">Hosting & Domain Renewals</h3>
            <Calendar className="w-4 h-4 opacity-50" />
          </div>

          <div className="space-y-2">
            {upcomingRenewals.map((item: any) => (
              <div
                key={item.id}
                className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                  isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                }`}
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-semibold truncate">{item.domain}</span>
                  <span className={`text-[11px] truncate ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                    {item.clientName} · {item.hostingPlan}
                  </span>
                </div>
                <span className="text-[11px] font-mono shrink-0 pl-2 opacity-80">
                  {item.renewalDate}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
