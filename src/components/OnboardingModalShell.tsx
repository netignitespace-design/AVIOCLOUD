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
    <div className="grid grid-cols-3 gap-1.5 px-5 sm:px-6 py-2 bg-[#FAFAFA] dark:bg-[#111111] border-b border-[#E2E2E2] dark:border-[#303030]">
      {[1, 2, 3].map((stepNumber) => {
        const isFilled = currentStep >= stepNumber;
        return (
          <div
            key={stepNumber}
            className="h-1 rounded-full transition-all duration-300 overflow-hidden"
          >
            <div
              className={`h-full w-full rounded-full transition-all duration-300 ${
                isFilled
                  ? 'bg-[#171717] dark:bg-[#F5F5F5]'
                  : 'bg-[#E2E2E2] dark:bg-[#262626]'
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
      {/* Subtle success checkmark icon */}
      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#090909] flex items-center justify-center shadow-xs">
        <Check className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" aria-hidden="true" />
      </div>

      {/* Eyebrow / status label */}
      <span className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-[#666666] dark:text-[#A3A3A3] uppercase">
        {statusLabel}
      </span>

      {/* Prominent heading */}
      <h3
        id="modal-headline"
        className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-snug max-w-md mx-auto text-balance"
      >
        {heading}
      </h3>

      {/* Concise supporting text */}
      <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-sm sm:max-w-md mx-auto text-balance">
        {supportingText}
      </p>

      {/* Single primary button */}
      <div className="pt-2 sm:pt-4">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 sm:py-3 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#090909] transition-all shadow-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5]"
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto bg-black/75 backdrop-blur-xs"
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
        className="relative w-full max-w-xl my-auto rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] shadow-2xl text-[#171717] dark:text-[#F5F5F5] overflow-hidden transition-all duration-200 flex flex-col max-h-[90vh]"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3 border-b border-[#E2E2E2] dark:border-[#303030] shrink-0 bg-[#FFFFFF] dark:bg-[#141414]">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              AVIO CLOUD
            </span>
            <span className="text-[10px] font-mono font-semibold tracking-wider text-[#666666] dark:text-[#A3A3A3] uppercase">
              • {badgeTitle}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {!isSuccess && (
              <span className="text-[10px] font-mono font-semibold tracking-wider text-[#858585] dark:text-[#737373] uppercase">
                STEP {currentStep} OF 3
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="p-1 rounded-lg text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] transition-colors focus:outline-none focus:ring-1 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] cursor-pointer disabled:opacity-50"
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
                className="text-lg sm:text-xl font-bold tracking-tight text-[#171717] dark:text-[#F5F5F5]"
              >
                {heading}
              </h2>
              {supportingText && (
                <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] mt-0.5 leading-relaxed">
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
          <div className="flex items-center justify-between px-5 sm:px-6 py-3 border-t border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#111111] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
