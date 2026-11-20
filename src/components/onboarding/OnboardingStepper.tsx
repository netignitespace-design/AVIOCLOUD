import React from 'react';
import { Check } from 'lucide-react';

export interface StepDefinition {
  number: number;
  label: string;
}

interface OnboardingStepperProps {
  steps: StepDefinition[];
  currentStep: number;
  className?: string;
}

export function OnboardingStepper({
  steps,
  currentStep,
  className = '',
}: OnboardingStepperProps) {
  return (
    <nav aria-label="Progress" className={className}>
      {/* Desktop / Tablet horizontal stepper */}
      <ol className="hidden sm:flex items-center justify-between gap-2">
        {steps.map((step, index) => {
          const isCompleted = currentStep > step.number;
          const isCurrent = currentStep === step.number;
          const isLast = index === steps.length - 1;

          return (
            <li
              key={step.number}
              className={`flex items-center ${isLast ? '' : 'flex-1'}`}
              aria-current={isCurrent ? 'step' : undefined}
            >
              <div className="flex items-center gap-2.5 shrink-0">
                <span
                  className={`w-7 h-7 rounded-lg text-xs font-mono font-semibold flex items-center justify-center transition-colors border ${
                    isCompleted
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                      : isCurrent
                        ? 'bg-[#FF5A1F] border-[#FF5A1F] text-[#101827] font-bold shadow-xs'
                        : 'bg-[#F4F6F9] dark:bg-[#172438] border-[#DCE3EB] dark:border-[#526984]/40 text-[#7F8DA0] dark:text-[#7F91A8]'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                  ) : (
                    step.number
                  )}
                </span>
                <span
                  className={`text-xs font-medium tracking-tight whitespace-nowrap ${
                    isCurrent
                      ? 'text-[#172438] dark:text-[#F1F4F8] font-semibold'
                      : isCompleted
                        ? 'text-[#526984] dark:text-[#AAB7C7]'
                        : 'text-[#7F8DA0] dark:text-[#7F91A8]'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {!isLast && (
                <div
                  aria-hidden="true"
                  className={`h-px flex-1 mx-3 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-500/40'
                      : 'bg-[#DCE3EB] dark:bg-[#526984]/30'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>

      {/* Mobile compact stepper */}
      <div className="sm:hidden flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono font-semibold uppercase tracking-wider text-[#526984] dark:text-[#AAB7C7]">
            Step {currentStep} of {steps.length}
          </span>
          <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">
            {steps.find((s) => s.number === currentStep)?.label}
          </span>
        </div>
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((step) => {
            const active = currentStep >= step.number;
            return (
              <div
                key={step.number}
                className={`h-1.5 rounded-sm transition-colors ${
                  active ? 'bg-[#FF5A1F]' : 'bg-[#DCE3EB] dark:bg-[#1B2A40]'
                }`}
              />
            );
          })}
        </div>
      </div>
    </nav>
  );
}
