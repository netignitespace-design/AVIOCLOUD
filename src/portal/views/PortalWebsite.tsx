import React, { useState, useEffect } from 'react';
import { useRouter } from '../../router/RouterContext';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientWebsite } from '../types';
import {
  Globe,
  ShieldCheck,
  Server,
  Calendar,
  ExternalLink,
  LifeBuoy,
  Database,
  Loader2,
  Info
} from 'lucide-react';

export function PortalWebsite() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();
  const { navigate } = useRouter();

  const [websites, setWebsites] = useState<ClientWebsite[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    async function loadWebsites() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/portal/websites', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load websites');
        const json = await res.json();
        if (json.success && Array.isArray(json.websites)) {
          setWebsites(json.websites);
        }
      } catch (err: any) {
        setError(err.message || 'Error loading website data');
      } finally {
        setIsLoading(false);
      }
    }

    loadWebsites();
  }, [token]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading websites...</span>
      </div>
    );
  }

  if (error || websites.length === 0) {
    return (
      <div
        className={`p-8 rounded-2xl border text-center max-w-md mx-auto ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <p className="text-xs opacity-70">No websites linked to this account.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Verified Notice */}
      <div
        className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
          isDark ? 'bg-[#18181B] border-[#27272A] text-[#A1A1AA]' : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#71717A]'
        }`}
      >
        <Info className="w-4 h-4 shrink-0" />
        <span>Verified maintenance records managed directly by AVIO CLOUD cloud engineering.</span>
      </div>

      {/* Website Cards */}
      <div className="space-y-6">
        {websites.map((site) => (
          <div
            key={site.id}
            className={`p-6 sm:p-7 rounded-2xl border flex flex-col gap-6 transition-colors ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-inherit">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                  <h3 className="text-lg font-bold">{site.domain}</h3>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    {site.status}
                  </span>
                </div>
                <span className={`text-xs ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                  {site.websiteName}
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <a
                  href={site.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    isDark
                      ? 'bg-[#1F1F23] border-[#2E2E33] hover:border-[#404046]'
                      : 'bg-[#F4F4F5] border-[#E4E4E7] hover:border-[#D4D4D8]'
                  }`}
                >
                  <span>Visit site</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <button
                  type="button"
                  onClick={() => navigate('/portal/support')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-xs ${
                    isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                  }`}
                >
                  <LifeBuoy className="w-3 h-3" />
                  <span>Request update</span>
                </button>
              </div>
            </div>

            {/* Technical Specifications Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div
                className={`p-3.5 rounded-xl border flex flex-col gap-1 ${
                  isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                  Hosting Plan
                </span>
                <span className="text-xs font-semibold">{site.hostingPlan}</span>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex flex-col gap-1 ${
                  isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                  SSL Encryption
                </span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {site.sslStatus}
                </span>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex flex-col gap-1 ${
                  isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                  Backups
                </span>
                <span className="text-xs font-semibold">{site.backupFrequency}</span>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex flex-col gap-1 ${
                  isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                }`}
              >
                <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                  Renewal
                </span>
                <span className="text-xs font-semibold">{site.nextRenewalDate}</span>
              </div>
            </div>

            {/* Maintenance Notes */}
            <div
              className={`p-4 rounded-xl border flex flex-col gap-1.5 text-xs ${
                isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">Maintenance status</span>
                <span className={`font-mono text-[10px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                  Runtime: {site.phpOrRuntimeVersion}
                </span>
              </div>
              <p className={`text-[11px] leading-relaxed ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                {site.maintenanceNotes}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
