import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { Globe, ExternalLink, Loader2 } from 'lucide-react';

export function AdminWebsites() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const [websites, setWebsites] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!token) return;

    async function loadWebsites() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/portal/admin/websites', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load websites');
        const json = await res.json();
        if (json.success && Array.isArray(json.websites)) {
          setWebsites(json.websites);
        }
      } catch (err) {
        console.error(err);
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

  return (
    <div
      className={`rounded-2xl border overflow-hidden ${
        isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
      }`}
    >
      <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
        <h3 className="text-sm font-bold">Managed Production Environments ({websites.length})</h3>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-inherit font-mono text-[10px] uppercase opacity-70">
              <th className="py-3 px-4">Domain</th>
              <th className="py-3 px-4">Client</th>
              <th className="py-3 px-4">Hosting Plan</th>
              <th className="py-3 px-4">SSL Status</th>
              <th className="py-3 px-4">Backups</th>
              <th className="py-3 px-4">Renewal Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-inherit">
            {websites.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-xs opacity-60">
                  No websites recorded yet. Managed domains and hosting will appear here.
                </td>
              </tr>
            ) : (
              websites.map((w) => (
                <tr
                  key={w.id}
                  className={`transition-colors ${
                    isDark ? 'hover:bg-[#1E1E22]' : 'hover:bg-[#F8F9FA]'
                  }`}
                >
                  <td className="py-3.5 px-4 font-bold">
                    <a
                      href={w.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 hover:underline"
                    >
                      <span>{w.domain}</span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                  </td>
                  <td className="py-3.5 px-4">{w.clientBusiness}</td>
                  <td className="py-3.5 px-4 font-mono opacity-80">{w.hostingPlan}</td>
                  <td className="py-3.5 px-4 font-mono text-emerald-600 dark:text-emerald-400">
                    {w.sslStatus}
                  </td>
                  <td className="py-3.5 px-4 opacity-80">{w.backupFrequency}</td>
                  <td className="py-3.5 px-4 font-mono opacity-80">{w.nextRenewalDate}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
