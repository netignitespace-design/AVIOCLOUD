import React, { useEffect, useRef } from 'react';
import { X, Check } from 'lucide-react';
import { OnboardingStepper, type StepDefinition } from './onboarding/OnboardingStepper';

export interface OnboardingModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  badgeTitle: string;
  currentStep: number;
  totalSteps?: number;
  steps?: StepDefinition[];
  isSuccess: boolean;
  isSubmitting?: boolean;
  heading?: string;
  supportingText?: string;
  errorMessage?: string | null;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function ThreeSegmentProgress({
  currentStep,
  totalSteps = 3,
}: {
  currentStep: number;
  totalSteps?: number;
}) {
  const indices = Array.from({ length: totalSteps }, (_, i) => i + 1);
  return (
    <div
      className="grid gap-1.5 px-5 sm:px-6 py-2.5 bg-[#F4F6F9] dark:bg-[#0C1421] border-b border-[#DCE3EB] dark:border-[#526984]/30"
      style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}
    >
      {indices.map((stepNumber) => {
        const isFilled = currentStep >= stepNumber;
        return (
          <div
            key={stepNumber}
            className="h-1.5 rounded-sm transition-all duration-300 overflow-hidden bg-[#DCE3EB] dark:bg-[#1B2A40]"
          >
            <div
              className={`h-full w-full transition-all duration-300 ${
                isFilled ? 'bg-[#FF5A1F]' : 'bg-transparent'
              }`}
            />
          </div>
        );
      })}
    </div>
  );
}

export interface OnboardingConfirmationProps {
  statusLabel?: string;
  heading?: string;
  supportingText: React.ReactNode;
  onBackToHome: () => void;
}

export function OnboardingConfirmation({
  statusLabel = 'REQUEST RECEIVED',
  heading = "Thank you for choosing AVIO CLOUD. We're looking forward to working with you.",
  supportingText,
  onBackToHome,
}: OnboardingConfirmationProps) {
  return (
    <div className="text-center py-6 sm:py-9 px-3 sm:px-6 flex flex-col items-center gap-3.5 sm:gap-4 transition-all">
      <div className="w-12 h-12 rounded-2xl bg-[#FF5A1F]/12 text-[#FF5A1F] flex items-center justify-center border border-[#FF5A1F]/25">
        <Check className="w-6 h-6 stroke-[2.5]" aria-hidden="true" />
      </div>

      <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-[#526984] dark:text-[#7F91A8] uppercase">
        {statusLabel}
      </span>

      <h3
        id="modal-headline"
        className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-snug max-w-md mx-auto text-balance"
      >
        {heading}
      </h3>

      <p className="text-xs sm:text-sm text-[#526984] dark:text-[#AAB7C7] leading-relaxed max-w-sm sm:max-w-md mx-auto text-balance">
        {supportingText}
      </p>

      <div className="pt-2 sm:pt-4">
        <button
          type="button"
          onClick={onBackToHome}
          className="btn-mirage-primary min-h-[44px] text-xs uppercase tracking-wider px-8 py-3 cursor-pointer"
        >
          <span>Back to Home</span>
        </button>
      </div>
    </div>
  );
}

export function OnboardingModalShell({
  isOpen,
  onClose,
  badgeTitle,
  currentStep,
  totalSteps = 3,
  steps,
  isSuccess,
  isSubmitting = false,
  heading,
  supportingText,
  children,
  footer,
}: OnboardingModalShellProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const resolvedTotal = steps?.length || totalSteps;

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen || isSubmitting) return;
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-headline"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-[#0C1421]/75 backdrop-blur-sm"
    >
      <div
        className="fixed inset-0 -z-10"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
        aria-hidden="true"
      />

      <div
        ref={modalRef}
        className="relative w-full max-w-2xl my-auto rounded-3xl bg-[#FFFFFF] dark:bg-[#172438] border border-[#DCE3EB] dark:border-[#526984]/40 shadow-2xl text-[#172438] dark:text-[#F1F4F8] overflow-hidden transition-all duration-200 flex flex-col max-h-[92vh]"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#DCE3EB] dark:border-[#526984]/30 shrink-0 bg-[#FFFFFF] dark:bg-[#172438]">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xs font-bold tracking-tight text-[#172438] dark:text-[#F1F4F8] shrink-0">
              AVIO CLOUD
            </span>
            <span className="text-[11px] font-mono font-medium tracking-wider text-[#526984] dark:text-[#7F91A8] uppercase truncate">
              · {badgeTitle}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isSuccess && (
              <span className="hidden sm:inline text-[11px] font-mono font-medium tracking-wider text-[#7F8DA0] dark:text-[#7F91A8] uppercase tabular-nums">
                Step {currentStep} of {resolvedTotal}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#526984] dark:text-[#7F91A8] hover:text-[#172438] dark:hover:text-[#F1F4F8] hover:bg-[#EDF1F5] dark:hover:bg-[#1B2A40] transition-colors cursor-pointer disabled:opacity-50"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Step Indicator */}
        {!isSuccess &&
          (steps && steps.length > 0 ? (
            <div className="px-5 sm:px-6 py-3 bg-[#F9FAFC] dark:bg-[#0C1421] border-b border-[#DCE3EB] dark:border-[#526984]/30 shrink-0">
              <OnboardingStepper steps={steps} currentStep={currentStep} />
            </div>
          ) : (
            <ThreeSegmentProgress currentStep={currentStep} totalSteps={resolvedTotal} />
          ))}

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {!isSuccess && heading && (
            <div className="mb-5">
              <h2
                id="modal-headline"
                className="text-lg sm:text-xl font-bold tracking-tight text-[#172438] dark:text-[#F1F4F8]"
              >
                {heading}
              </h2>
              {supportingText && (
                <p className="text-xs sm:text-sm text-[#526984] dark:text-[#AAB7C7] mt-1 leading-relaxed">
                  {supportingText}
                </p>
              )}
            </div>
          )}

          {children}
        </div>

        {/* Sticky Footer */}
        {!isSuccess && footer && (
          <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-[#DCE3EB] dark:border-[#526984]/30 bg-[#F9FAFC] dark:bg-[#101827] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
