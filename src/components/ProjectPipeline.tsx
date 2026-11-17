import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { Check, ArrowRight } from 'lucide-react';

export const PIPELINE_STAGES = [
  'Planning',
  'Design',
  'Development',
  'Client Review',
  'Revisions',
  'Testing',
  'Launch',
  'Completed',
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

interface ProjectPipelineProps {
  currentStage: string;
  projectName?: string;
  description?: string;
  estimatedCompletion?: string;
  onViewProject?: () => void;
  compact?: boolean;
}

export function ProjectPipeline({
  currentStage,
  projectName,
  description,
  estimatedCompletion,
  onViewProject,
  compact = false,
}: ProjectPipelineProps) {
  const { isDark } = useTheme();

  // Find index of current stage in PIPELINE_STAGES
  const currentIndex = PIPELINE_STAGES.findIndex(
    (s) => s.toLowerCase() === currentStage.toLowerCase()
  );
  // Default to 0 if not matched or 'On Hold'
  const activeIdx = currentIndex >= 0 ? currentIndex : 0;

  return (
    <div
      className={`rounded-2xl border transition-colors shadow-xs ${
        isDark
          ? 'bg-[#141414] border-[#303030]'
          : 'bg-[#FFFFFF] border-[#E2E2E2]'
      } ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}
    >
      {/* Top Header Row (if project info passed) */}
      {(projectName || estimatedCompletion || onViewProject) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-5 border-b border-[#E2E2E2] dark:border-[#303030]">
          <div className="flex flex-col gap-1 min-w-0">
            {projectName && (
              <h3
                className={`text-sm sm:text-base font-bold truncate ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#171717]'
                }`}
              >
                {projectName}
              </h3>
            )}
            {description && (
              <p
                className={`text-xs line-clamp-1 ${
                  isDark ? 'text-[#A3A3A3]' : 'text-[#666666]'
                }`}
              >
                {description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {estimatedCompletion && (
              <span
                className={`text-[11px] font-mono px-2.5 py-1 rounded-md border ${
                  isDark
                    ? 'bg-[#202020] border-[#303030] text-[#A3A3A3]'
                    : 'bg-[#FAFAFA] border-[#E2E2E2] text-[#666666]'
                }`}
              >
                Target: {estimatedCompletion}
              </span>
            )}
            {onViewProject && (
              <button
                type="button"
                onClick={onViewProject}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-[#202020] hover:bg-[#303030] text-[#F5F5F5]'
                    : 'bg-[#F1F1F1] hover:bg-[#E2E2E2] text-[#171717]'
                }`}
              >
                <span>View project</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Visual Pipeline Track */}
      <div className="overflow-x-auto pb-1 -mx-2 px-2 sm:mx-0 sm:px-0">
        <div className="min-w-[540px] sm:min-w-0">
          <div className="relative flex items-center justify-between">
            {/* Connecting Baseline */}
            <div
              className={`absolute top-3.5 left-4 right-4 h-0.5 -translate-y-1/2 ${
                isDark ? 'bg-[#303030]' : 'bg-[#E2E2E2]'
              }`}
              aria-hidden="true"
            />

            {/* Active Progress Fill */}
            <div
              className={`absolute top-3.5 left-4 h-0.5 -translate-y-1/2 transition-all duration-300 ${
                isDark ? 'bg-[#F5F5F5]' : 'bg-[#171717]'
              }`}
              style={{
                width: `${(activeIdx / (PIPELINE_STAGES.length - 1)) * 100}%`,
              }}
              aria-hidden="true"
            />

            {/* Stage Indicators */}
            {PIPELINE_STAGES.map((stage, idx) => {
              const isCompleted = idx < activeIdx;
              const isCurrent = idx === activeIdx;

              return (
                <div
                  key={stage}
                  className="relative z-10 flex flex-col items-center group cursor-default"
                >
                  {/* Step Node */}
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-mono transition-all duration-200 border ${
                      isCompleted
                        ? isDark
                          ? 'bg-[#F5F5F5] border-[#F5F5F5] text-[#090909] font-bold'
                          : 'bg-[#171717] border-[#171717] text-[#FFFFFF] font-bold'
                        : isCurrent
                        ? isDark
                          ? 'bg-[#141414] border-[#F5F5F5] text-[#F5F5F5] font-bold ring-4 ring-[#FFFFFF]/15'
                          : 'bg-[#FFFFFF] border-[#171717] text-[#171717] font-bold ring-4 ring-[#171717]/10'
                        : isDark
                        ? 'bg-[#202020] border-[#303030] text-[#737373]'
                        : 'bg-[#FAFAFA] border-[#E2E2E2] text-[#858585]'
                    }`}
                    aria-current={isCurrent ? 'step' : undefined}
                  >
                    {isCompleted ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <span>{idx + 1}</span>
                    )}
                  </div>

                  {/* Stage Label */}
                  <div className="flex flex-col items-center mt-2 text-center">
                    <span
                      className={`text-[11px] font-medium tracking-tight whitespace-nowrap ${
                        isCurrent
                          ? isDark
                            ? 'text-[#F5F5F5] font-bold'
                            : 'text-[#171717] font-bold'
                          : isCompleted
                          ? isDark
                            ? 'text-[#A3A3A3]'
                            : 'text-[#666666]'
                          : isDark
                          ? 'text-[#737373]'
                          : 'text-[#858585]'
                      }`}
                    >
                      {stage}
                    </span>
                    {isCurrent && (
                      <span
                        className={`text-[9px] font-mono uppercase tracking-wider mt-0.5 px-1.5 py-0.2 rounded ${
                          isDark
                            ? 'bg-[#202020] text-[#A3A3A3]'
                            : 'bg-[#F1F1F1] text-[#666666]'
                        }`}
                      >
                        Active
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
