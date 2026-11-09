import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useTheme } from '../context/ThemeContext';
import { ProjectPipeline } from '../components/ProjectPipeline';
import { FolderGit2, Loader2 } from 'lucide-react';

export function AdminProjects() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const [projects, setProjects] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!token) return;

    async function loadProjects() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/portal/admin/projects', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load projects');
        const json = await res.json();
        if (json.success && Array.isArray(json.projects)) {
          setProjects(json.projects);
        }
      } catch (err) {
        console.warn('Notice loading projects data:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadProjects();
  }, [token]);

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading projects...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <span className={`text-xs font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
        Active Client Projects ({projects.length})
      </span>

      {projects.length === 0 ? (
        <div
          className={`p-12 rounded-2xl border text-center flex flex-col items-center justify-center gap-3 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <FolderGit2 className="w-8 h-8 opacity-40" />
          <p className="text-sm font-medium">No projects have been created yet.</p>
          <p className={`text-xs max-w-sm ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            When genuine client engagements are approved and launched, their pipelines and milestones will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {projects.map((proj) => (
            <div
              key={proj.id}
              className={`p-5 rounded-2xl border flex flex-col gap-4 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-inherit">
                <div>
                  <span className={`text-[10px] font-mono uppercase tracking-wider ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                    {proj.clientBusiness} · {proj.category}
                  </span>
                  <h3 className="text-base font-bold">{proj.title}</h3>
                </div>
                <span className="text-xs font-mono opacity-80">
                  Target: {proj.estimatedCompletion}
                </span>
              </div>

              <ProjectPipeline
                currentStage={proj.stage}
                compact
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
