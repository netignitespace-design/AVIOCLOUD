import React from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { Card, Badge, Button, cn } from './portal-ui';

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
  const isOnHold = currentStage.toLowerCase() === 'on hold';
  const currentIndex = PIPELINE_STAGES.findIndex(
    (s) => s.toLowerCase() === currentStage.toLowerCase()
  );
  const activeIdx = currentIndex >= 0 ? currentIndex : 0;

  return (
    <Card padding={compact ? 'sm' : 'md'}>
      {/* Header Row */}
      {(projectName || estimatedCompletion || onViewProject) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-[var(--portal-border)]">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              {projectName && (
                <h3 className="text-sm sm:text-base font-semibold tracking-tight text-[var(--portal-text)] truncate">
                  {projectName}
                </h3>
              )}
              {isOnHold ? (
                <Badge tone="warning" size="sm">
                  On Hold
                </Badge>
              ) : (
                <Badge tone={currentStage === 'Completed' ? 'success' : 'neutral'} size="sm">
                  {currentStage}
                </Badge>
              )}
            </div>
            {description && (
              <p className="text-xs text-[var(--portal-text-secondary)] line-clamp-1">
                {description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            {estimatedCompletion && (
              <span className="text-xs font-mono tabular-nums text-[var(--portal-text-muted)]">
                Target: {estimatedCompletion}
              </span>
            )}
            {onViewProject && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onViewProject}
                rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              >
                View project
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Visual Pipeline Stepper */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="min-w-[560px] sm:min-w-0">
          <div className="relative flex items-start justify-between">
            {/* Connecting Baseline */}
            <div
              className="absolute top-3.5 left-4 right-4 h-0.5 bg-[var(--portal-border)]"
              aria-hidden="true"
            />

            {/* Active Progress Fill */}
            <div
              className="absolute top-3.5 left-4 h-0.5 bg-[var(--portal-text)] transition-all duration-300"
              style={{
                width: `calc((100% - 2rem) * ${
                  isOnHold ? 0 : activeIdx / (PIPELINE_STAGES.length - 1)
                })`,
              }}
              aria-hidden="true"
            />

            {PIPELINE_STAGES.map((stage, idx) => {
              const isCompleted = !isOnHold && (idx < activeIdx || (activeIdx === PIPELINE_STAGES.length - 1 && idx === activeIdx));
              const isCurrent = !isOnHold && idx === activeIdx && currentStage !== 'Completed';

              return (
                <div
                  key={stage}
                  className="relative z-10 flex flex-col items-center flex-1 min-w-0 px-1"
                >
                  {/* Step Node */}
                  <div
                    aria-current={isCurrent ? 'step' : undefined}
                    className={cn(
                      'w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-mono tabular-nums transition-colors duration-200 border',
                      isCompleted &&
                        'bg-[var(--portal-btn-primary-bg)] border-[var(--portal-btn-primary-bg)] text-[var(--portal-btn-primary-text)] font-semibold',
                      isCurrent &&
                        'bg-[var(--portal-surface)] border-[var(--portal-accent)] text-[var(--portal-accent)] font-semibold ring-4 ring-[var(--portal-accent-soft)]',
                      !isCompleted &&
                        !isCurrent &&
                        'bg-[var(--portal-surface-subtle)] border-[var(--portal-border)] text-[var(--portal-text-muted)]'
                    )}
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
                      className={cn(
                        'text-[11px] tracking-tight whitespace-nowrap',
                        isCurrent
                          ? 'text-[var(--portal-text)] font-semibold'
                          : isCompleted
                          ? 'text-[var(--portal-text-secondary)] font-medium'
                          : 'text-[var(--portal-text-muted)] font-normal'
                      )}
                    >
                      {stage}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-mono text-[var(--portal-accent-text)] mt-0.5 whitespace-nowrap">
                        Current
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Card>
  );
}
