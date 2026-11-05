import React, { useState, useEffect } from 'react';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ClientProject, ProjectDeliverable } from '../types';
import { ProjectPipeline } from '../../components/ProjectPipeline';
import {
  CheckCircle2,
  Clock,
  Calendar,
  ExternalLink,
  ThumbsUp,
  MessageSquare,
  FileCheck,
  Loader2,
  X,
  AlertCircle
} from 'lucide-react';

export function PortalProjects() {
  const { token } = usePortalAuth();
  const { isDark } = useTheme();

  const [projects, setProjects] = useState<ClientProject[]>([]);
  const [selectedProject, setSelectedProject] = useState<ClientProject | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Deliverable action modal states
  const [activeDeliverable, setActiveDeliverable] = useState<ProjectDeliverable | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'feedback' | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    async function loadProjects() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/portal/projects', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to fetch projects');
        const json = await res.json();
        if (json.success && Array.isArray(json.projects)) {
          setProjects(json.projects);
          if (json.projects.length > 0) {
            setSelectedProject(json.projects[0]);
          }
        }
      } catch (err: any) {
        setError(err.message || 'Error loading projects');
      } finally {
        setIsLoading(false);
      }
    }

    loadProjects();
  }, [token]);

  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);

  const handleApprove = async () => {
    if (!token || !selectedProject || !activeDeliverable) return;

    try {
      setIsSubmittingAction(true);
      setActionErrorMessage(null);
      const res = await fetch(
        `/api/portal/projects/${selectedProject.id}/deliverables/${activeDeliverable.id}/approve`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to approve deliverable');
      }

      setSelectedProject((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          deliverables: prev.deliverables.map((d) =>
            d.id === activeDeliverable.id
              ? { ...d, status: 'approved', approvedAt: new Date().toISOString() }
              : d
          ),
        };
      });

      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id
            ? {
                ...p,
                deliverables: p.deliverables.map((d) =>
                  d.id === activeDeliverable.id
                    ? { ...d, status: 'approved', approvedAt: new Date().toISOString() }
                    : d
                ),
              }
            : p
        )
      );

      setActionSuccessMessage(`Deliverable "${activeDeliverable.title}" approved.`);
      setActionType(null);
      setActiveDeliverable(null);
    } catch (err: any) {
      setActionErrorMessage(err.message || 'Error approving deliverable');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedProject || !activeDeliverable || !feedbackText.trim()) return;

    try {
      setIsSubmittingAction(true);
      setActionErrorMessage(null);
      const res = await fetch(
        `/api/portal/projects/${selectedProject.id}/deliverables/${activeDeliverable.id}/feedback`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ feedback: feedbackText }),
        }
      );

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to submit feedback');
      }

      setSelectedProject((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          deliverables: prev.deliverables.map((d) =>
            d.id === activeDeliverable.id
              ? { ...d, status: 'revisions_requested', feedback: feedbackText }
              : d
          ),
          updates: [
            {
              id: `upd_${Date.now()}`,
              date: new Date().toISOString().split('T')[0],
              stage: prev.stage,
              title: `Revision requested: ${activeDeliverable.title}`,
              description: feedbackText,
              author: 'Client Feedback',
            },
            ...prev.updates,
          ],
        };
      });

      setActionSuccessMessage('Feedback submitted to the engineering team.');
      setActionType(null);
      setActiveDeliverable(null);
      setFeedbackText('');
    } catch (err: any) {
      setActionErrorMessage(err.message || 'Error submitting feedback');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  if (isLoading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 opacity-60">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span className="text-xs font-mono uppercase tracking-wider">Loading projects...</span>
      </div>
    );
  }

  if (error || projects.length === 0) {
    return (
      <div
        className={`p-8 rounded-2xl border text-center max-w-md mx-auto ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
        }`}
      >
        <p className="text-xs opacity-75">No projects currently linked to this account.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Alert */}
      {actionSuccessMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
            isDark
              ? 'bg-[#132E22] border-[#1D4A37] text-[#34D399]'
              : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionSuccessMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccessMessage(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionErrorMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
            isDark
              ? 'bg-red-500/15 border-red-500/30 text-red-400'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionErrorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionErrorMessage(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Project Selector tabs (if multiple) */}
      {projects.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {projects.map((proj) => (
            <button
              key={proj.id}
              onClick={() => setSelectedProject(proj)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border ${
                selectedProject?.id === proj.id
                  ? isDark
                    ? 'bg-[#FFFFFF] text-[#0A0A0A] border-[#FFFFFF] font-bold'
                    : 'bg-[#18181B] text-[#FFFFFF] border-[#18181B] font-bold'
                  : isDark
                  ? 'bg-[#18181B] text-[#A1A1AA] border-[#27272A] hover:text-[#FFFFFF]'
                  : 'bg-[#FFFFFF] text-[#71717A] border-[#E4E4E7] hover:text-[#18181B]'
              }`}
            >
              {proj.title}
            </button>
          ))}
        </div>
      )}

      {!selectedProject && (
        <div
          className={`p-12 rounded-2xl border text-center flex flex-col items-center justify-center gap-3 ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
          }`}
        >
          <FileCheck className="w-8 h-8 opacity-40" />
          <p className="text-sm font-medium">No projects currently linked to this account.</p>
          <p className={`text-xs max-w-sm ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
            When your engagement starts and project milestones are established, your visual delivery pipeline and deliverables will appear here.
          </p>
        </div>
      )}

      {selectedProject && (
        <div className="flex flex-col gap-6">
          {/* Visual Project Pipeline */}
          <ProjectPipeline
            currentStage={selectedProject.stage}
            projectName={selectedProject.title}
            description={selectedProject.description}
            estimatedCompletion={selectedProject.estimatedCompletion}
          />

          {/* Deliverables for Review */}
          <div
            className={`rounded-2xl border overflow-hidden transition-colors ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="p-4 sm:p-5 border-b border-inherit flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold tracking-tight">Deliverables & sign-off</h3>
                <p className={`text-xs ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                  Review staged work and provide approval or revision requests.
                </p>
              </div>
              <FileCheck className="w-4 h-4 opacity-60" />
            </div>

            <div className="divide-y divide-inherit">
              {selectedProject.deliverables.map((del) => (
                <div
                  key={del.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold">{del.title}</span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                          del.status === 'approved'
                            ? isDark
                              ? 'bg-[#132E22] text-[#34D399] border-[#1D4A37]'
                              : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                            : del.status === 'revisions_requested'
                            ? isDark
                              ? 'bg-[#2E1812] text-[#FB923C] border-[#4A261D]'
                              : 'bg-[#FFF7ED] text-[#C2410C] border-[#FFEDD5]'
                            : isDark
                            ? 'bg-[#2A2312] text-[#FBBF24] border-[#4A3C1D]'
                            : 'bg-[#FFFBEB] text-[#D97706] border-[#FEF3C7]'
                        }`}
                      >
                        {del.status === 'approved'
                          ? 'Approved'
                          : del.status === 'revisions_requested'
                          ? 'Revisions requested'
                          : 'Pending review'}
                      </span>
                    </div>
                    <span className={`text-[11px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                      {del.type}
                    </span>
                    {del.feedback && (
                      <p className={`text-xs mt-1 italic ${isDark ? 'text-[#D4D4D8]' : 'text-[#52525B]'}`}>
                        Note: {del.feedback}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {del.previewUrl && (
                      <a
                        href={del.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          isDark
                            ? 'bg-[#1F1F23] border-[#2E2E33] hover:border-[#404046]'
                            : 'bg-[#F4F4F5] border-[#E4E4E7] hover:border-[#D4D4D8]'
                        }`}
                      >
                        <span>Preview</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    {del.status === 'pending_review' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDeliverable(del);
                            setActionType('feedback');
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            isDark
                              ? 'bg-[#1F1F23] border-[#2E2E33] hover:text-[#FFFFFF]'
                              : 'bg-[#F4F4F5] border-[#E4E4E7] hover:text-[#18181B]'
                          }`}
                        >
                          Request revision
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDeliverable(del);
                            setActionType('approve');
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors shadow-xs ${
                            isDark
                              ? 'bg-[#FFFFFF] hover:bg-[#E4E4E7] text-[#0A0A0A]'
                              : 'bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF]'
                          }`}
                        >
                          Approve
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Two-Column: Milestones & Engineering Updates */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Milestones Roadmap */}
            <div
              className={`rounded-2xl border p-5 flex flex-col gap-4 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h3 className="text-sm font-bold tracking-tight">Milestones</h3>
              <div className="space-y-3">
                {selectedProject.milestones.map((ms) => (
                  <div
                    key={ms.id}
                    className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                      isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {ms.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                      ) : (
                        <Clock className="w-4 h-4 text-[#F59E0B]" />
                      )}
                    </div>
                    <div className="flex flex-col gap-0.5 min-w-0 flex-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{ms.title}</span>
                        <span className={`font-mono text-[10px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                          {ms.dueDate}
                        </span>
                      </div>
                      <p className={`text-[11px] leading-relaxed ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                        {ms.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Updates Log */}
            <div
              className={`rounded-2xl border p-5 flex flex-col gap-4 ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
              }`}
            >
              <h3 className="text-sm font-bold tracking-tight">Project updates</h3>
              <div className="space-y-3">
                {selectedProject.updates.map((upd) => (
                  <div
                    key={upd.id}
                    className={`p-3.5 rounded-xl border flex flex-col gap-1 text-xs ${
                      isDark ? 'bg-[#141417] border-[#222226]' : 'bg-[#F8F9FA] border-[#ECECEF]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{upd.title}</span>
                      <span className={`font-mono text-[10px] ${isDark ? 'text-[#71717A]' : 'text-[#A1A1AA]'}`}>
                        {upd.date}
                      </span>
                    </div>
                    <p className={`text-[11px] leading-relaxed ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                      {upd.description}
                    </p>
                    <span className={`text-[10px] italic ${isDark ? 'text-[#52525B]' : 'text-[#A1A1AA]'}`}>
                      {upd.author}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Action Modals */}
      {actionType === 'approve' && activeDeliverable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setActionType(null)} />
          <div
            className={`relative w-full max-w-sm p-6 rounded-2xl border z-10 flex flex-col gap-3 shadow-xl ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <h3 className="text-sm font-bold">Approve deliverable</h3>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
              Confirm approval for &ldquo;{activeDeliverable.title}&rdquo;? This authorizes progression to the next milestone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionType(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium opacity-70 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApprove}
                disabled={isSubmittingAction}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider ${
                  isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                }`}
              >
                {isSubmittingAction ? 'Approving...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {actionType === 'feedback' && activeDeliverable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setActionType(null)} />
          <div
            className={`relative w-full max-w-md p-6 rounded-2xl border z-10 flex flex-col gap-3 shadow-xl ${
              isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Request revision</h3>
              <button onClick={() => setActionType(null)} className="opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs ${isDark ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
              Detail the adjustments needed for &ldquo;{activeDeliverable.title}&rdquo;.
            </p>

            <form onSubmit={handleFeedback} className="flex flex-col gap-3 pt-1">
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Specific adjustments, copy edits, or design requests..."
                rows={4}
                required
                className={`w-full p-3 rounded-xl border text-xs focus:outline-none focus:ring-2 resize-none ${
                  isDark
                    ? 'bg-[#121214] border-[#2E2E33] text-[#F4F4F5] focus:ring-[#FFFFFF]/20'
                    : 'bg-[#FFFFFF] border-[#D4D4D8] text-[#18181B] focus:ring-[#18181B]/15'
                }`}
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActionType(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium opacity-70 hover:opacity-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAction || !feedbackText.trim()}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider ${
                    isDark ? 'bg-[#FFFFFF] text-[#0A0A0A]' : 'bg-[#18181B] text-[#FFFFFF]'
                  }`}
                >
                  {isSubmittingAction ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
