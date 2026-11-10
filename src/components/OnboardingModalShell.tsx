import React, { useEffect, useRef } from 'react';
import { X, Check } from 'lucide-react';

export interface OnboardingModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  badgeTitle: string; // e.g. "DESIGN INQUIRY" or "MANAGEMENT ONBOARDING"
  currentStep: 1 | 2 | 3;
  isSuccess: boolean;
  isSubmitting?: boolean;
  heading?: string;
  supportingText?: string;
  errorMessage?: string | null;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function ThreeSegmentProgress({ currentStep }: { currentStep: 1 | 2 | 3 }) {
  return (
    <div className="grid grid-cols-3 gap-1.5 px-5 sm:px-6 py-2.5 bg-[#F4F6F9] dark:bg-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30">
      {[1, 2, 3].map((stepNumber) => {
        const isFilled = currentStep >= stepNumber;
        return (
          <div
            key={stepNumber}
            className="h-1.5 rounded-full transition-all duration-300 overflow-hidden"
          >
            <div
              className={`h-full w-full rounded-full transition-all duration-300 ${
                isFilled
                  ? 'bg-[#35577D] dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] dark:border dark:border-[#526984]/50'
                  : 'bg-[#D6DEE8] dark:bg-[#101827]'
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
      {/* Success checkmark icon */}
      <div className="w-12 h-12 rounded-full bg-emerald-500/10 dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] text-emerald-600 dark:text-[#F1F4F8] flex items-center justify-center shadow-xs border border-emerald-500/20 dark:border-[#526984]/50">
        <Check className="w-6 h-6 stroke-[2.5]" aria-hidden="true" />
      </div>

      {/* Eyebrow / status label */}
      <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-[#526174] dark:text-[#7F91A8] uppercase">
        {statusLabel}
      </span>

      {/* Prominent heading */}
      <h3
        id="modal-headline"
        className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-snug max-w-md mx-auto text-balance"
      >
        {heading}
      </h3>

      {/* Concise supporting text */}
      <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed max-w-sm sm:max-w-md mx-auto text-balance">
        {supportingText}
      </p>

      {/* Single primary button */}
      <div className="pt-2 sm:pt-4">
        <button
          type="button"
          onClick={onBackToHome}
          className="btn-mirage-primary text-xs uppercase tracking-wider px-8 py-3.5 cursor-pointer"
        >
          <span>Back to Home →</span>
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
  isSuccess,
  isSubmitting = false,
  heading,
  supportingText,
  errorMessage,
  children,
  footer,
}: OnboardingModalShellProps) {
  const modalRef = useRef<HTMLDivElement>(null);

  // Trap body scroll while modal is open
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

  // Handle ESC key to dismiss modal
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-[#0C1421]/80 backdrop-blur-md"
    >
      {/* Background click to dismiss */}
      <div
        className="fixed inset-0 -z-10"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
        aria-hidden="true"
      />

      <div
        ref={modalRef}
        className="relative w-full max-w-xl my-auto rounded-3xl bg-[#FFFFFF] dark:bg-[#172438] border border-[#D6DEE8] dark:border-[#526984]/40 shadow-2xl text-[#172438] dark:text-[#F1F4F8] overflow-hidden transition-all duration-200 flex flex-col max-h-[90vh]"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#D6DEE8] dark:border-[#526984]/30 shrink-0 bg-[#FFFFFF] dark:bg-[#172438]">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-bold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
              AVIO CLOUD
            </span>
            <span className="text-[10px] font-mono font-semibold tracking-wider text-[#526174] dark:text-[#7F91A8] uppercase">
              • {badgeTitle}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {!isSuccess && (
              <span className="text-[10px] font-mono font-semibold tracking-wider text-[#758397] dark:text-[#7F91A8] uppercase">
                STEP {currentStep} OF 3
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="p-1.5 rounded-full text-[#526174] dark:text-[#7F91A8] hover:text-[#172438] dark:hover:text-[#F1F4F8] hover:bg-[#EDF1F5] dark:hover:bg-[#1B2A40] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35577D] cursor-pointer disabled:opacity-50"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 3-Segment Progress Indicator */}
        {!isSuccess && <ThreeSegmentProgress currentStep={currentStep} />}

        {/* Modal Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {/* Header text if present (for steps 1-3) */}
          {!isSuccess && heading && (
            <div className="mb-4 sm:mb-5">
              <h2
                id="modal-headline"
                className="text-lg sm:text-xl font-bold tracking-tight text-[#172438] dark:text-[#F1F4F8]"
              >
                {heading}
              </h2>
              {supportingText && (
                <p className="text-xs sm:text-sm text-[#526174] dark:text-[#AAB7C7] mt-0.5 leading-relaxed">
                  {supportingText}
                </p>
              )}
            </div>
          )}

          {/* Children body */}
          {children}
        </div>

        {/* Footer actions */}
        {!isSuccess && footer && (
          <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-t border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#101827] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
