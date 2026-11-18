import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import { useRouter } from '../router/RouterContext';
import { ProjectPipeline } from '../components/ProjectPipeline';
import { RecordFollowupsPanel } from './components/RecordFollowupsPanel';
import {
  Card,
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  SkeletonCard,
  cn,
} from '../components/portal-ui';
import { FolderGit2, CalendarClock, ChevronDown, ChevronUp } from 'lucide-react';

export function AdminProjects() {
  const { token } = usePortalAuth();
  const { getSearchParam } = useRouter();

  const [projects, setProjects] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);

  const deepLinkedProjectId = getSearchParam('projectId');

  useEffect(() => {
    if (deepLinkedProjectId) {
      setExpandedProjectId(deepLinkedProjectId);
    }
  }, [deepLinkedProjectId]);

  useEffect(() => {
    if (!token) return;

    async function loadProjects() {
      try {
        setIsLoading(true);
        setLoadError(null);
        const res = await fetch('/api/portal/admin/projects', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load projects');
        const json = await res.json();
        if (json.success && Array.isArray(json.projects)) {
          setProjects(json.projects);
        }
      } catch (err: any) {
        console.warn('Notice loading projects data:', err);
        setLoadError(err?.message || 'Unable to load client projects.');
      } finally {
        setIsLoading(false);
      }
    }

    loadProjects();
  }, [token, reloadKey]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <SkeletonCard rows={3} />
        <SkeletonCard rows={3} />
        <SkeletonCard rows={3} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold text-[var(--portal-text)]">
            Active Client Projects
          </h2>
          <Badge tone="neutral" size="sm">
            {projects.length}
          </Badge>
        </div>
      </div>

      {loadError && (
        <ErrorBanner
          title="Unable to load projects"
          message={loadError}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      )}

      {projects.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<FolderGit2 className="w-5 h-5" />}
            title="No projects have been created yet"
            description="When genuine client engagements are approved and launched, their pipelines and milestones will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {projects.map((proj) => {
            const isExpanded = expandedProjectId === proj.id;
            const isHighlighted = deepLinkedProjectId === proj.id;
            return (
              <Card
                key={proj.id}
                padding="md"
                className={cn(
                  'flex flex-col gap-4',
                  isHighlighted && 'border-[#FF5A1F]/60 ring-1 ring-[#FF5A1F]/25'
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[var(--portal-border)]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono uppercase tracking-wider text-[var(--portal-text-muted)]">
                      <span>{proj.clientBusiness}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.category}</span>
                    </div>
                    <h3 className="text-sm sm:text-base font-semibold tracking-tight text-[var(--portal-text)] mt-0.5 truncate">
                      {proj.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {proj.stage && (
                      <Badge tone="neutral" size="sm">
                        Stage: {proj.stage}
                      </Badge>
                    )}
                    {proj.estimatedCompletion && (
                      <Badge tone="info" size="sm">
                        Target: {proj.estimatedCompletion}
                      </Badge>
                    )}
                    <Button
                      variant={isExpanded ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                      rightIcon={
                        isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )
                      }
                      onClick={() => setExpandedProjectId(isExpanded ? null : proj.id)}
                    >
                      Follow-ups
                    </Button>
                  </div>
                </div>

                <ProjectPipeline currentStage={proj.stage} compact />

                {isExpanded && (
                  <div className="pt-4 border-t border-[var(--portal-border)]">
                    <RecordFollowupsPanel
                      recordType="project"
                      recordId={proj.id}
                      recordLabel={`${proj.title} (${proj.clientBusiness})`}
                      defaultCategory="operations"
                      title="Project Deliverables & Operational Follow-ups"
                    />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
