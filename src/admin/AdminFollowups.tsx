import React, { useState, useEffect, useMemo } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Clock,
  Plus,
  CheckCircle2,
  Calendar,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';

export function AdminFollowups() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  
  const [followups, setFollowups] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadFollowups = async () => {
    if (!token) return;
    try {
      setIsLoading(true);
      const res = await fetch('/api/portal/admin/crm/followups', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setFollowups(json.followups || json.data || []);
        }
      }
    } catch (err) {
      console.warn('Notice loading followups:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadFollowups();
  }, [token]);

  const groupedFollowups = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const overdue: any[] = [];
    const dueToday: any[] = [];
    const upcoming: any[] = [];
    const completed: any[] = [];

    followups.forEach((f) => {
      if (f.completed) {
        completed.push(f);
        return;
      }
      const schedDate = new Date(f.scheduled_at || f.scheduledAt);
      const schedStr = schedDate.toISOString().split('T')[0];

      if (schedDate < now && schedStr !== todayStr) {
        overdue.push(f);
      } else if (schedStr === todayStr) {
        dueToday.push(f);
      } else {
        upcoming.push(f);
      }
    });

    return { overdue, dueToday, upcoming, completed };
  }, [followups]);

  const renderFollowupRow = (fol: any, isOverdue: boolean) => (
    <div key={fol.id} className={`p-3 rounded-xl border flex items-center justify-between ${isDark ? 'bg-[#14141A] border-[#27272A]' : 'bg-white border-[#E4E4E7]'}`}>
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-xs">{fol.title}</span>
        <span className="text-[10px] opacity-60">Scheduled: {new Date(fol.scheduled_at || fol.scheduledAt).toLocaleString()}</span>
      </div>
      <button 
        onClick={() => {}}
        className="px-3 py-1.5 rounded-lg text-[10px] font-bold border border-inherit hover:bg-zinc-500/10 cursor-pointer"
      >
        Complete
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {isLoading ? (
        <div className="py-20 text-center opacity-60"><Loader2 className="w-6 h-6 animate-spin inline-block mr-2"/> Loading...</div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Overdue Section */}
          {groupedFollowups.overdue.length > 0 && (
            <div className="p-5 rounded-2xl border border-red-500/40 bg-red-500/5 flex flex-col gap-3">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-red-600 dark:text-red-400">Overdue Tasks ({groupedFollowups.overdue.length})</h3>
              {groupedFollowups.overdue.map((fol) => renderFollowupRow(fol, true))}
            </div>
          )}

          {/* Today */}
          <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-3">Due Today ({groupedFollowups.dueToday.length})</h3>
            <div className="flex flex-col gap-2.5">
              {groupedFollowups.dueToday.map((fol) => renderFollowupRow(fol, false))}
            </div>
          </div>
          
          {/* Upcoming */}
          <div className={`p-5 rounded-2xl border ${isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'}`}>
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-3">Upcoming ({groupedFollowups.upcoming.length})</h3>
            <div className="flex flex-col gap-2.5">
              {groupedFollowups.upcoming.map((fol) => renderFollowupRow(fol, false))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
