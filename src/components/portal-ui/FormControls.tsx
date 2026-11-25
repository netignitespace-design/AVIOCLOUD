import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from './cn';

export interface FieldProps {
  label?: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function Field({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="text-xs font-medium text-[var(--portal-text)] flex items-center gap-1"
        >
          <span>{label}</span>
          {required && (
            <span className="text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-[var(--portal-text-muted)] leading-snug">{hint}</p>
      ) : null}
    </div>
  );
}

const BASE_CONTROL_CLASSES =
  'w-full rounded-lg border text-xs sm:text-sm text-[var(--portal-text)] placeholder-[var(--portal-text-muted)] transition-colors duration-150 ' +
  'bg-[var(--portal-surface)] border-[var(--portal-border)] ' +
  'hover:border-[var(--portal-border-strong)] ' +
  'focus:outline-none focus:border-[var(--portal-accent)] focus:ring-2 focus:ring-[var(--portal-accent-soft)] ' +
  'disabled:opacity-55 disabled:cursor-not-allowed disabled:bg-[var(--portal-surface-subtle)]';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ hasError = false, leftIcon, rightSlot, className, ...props }, ref) => {
    if (leftIcon || rightSlot) {
      return (
        <div className="relative flex items-center w-full">
          {leftIcon && (
            <span
              className="absolute left-3 text-[var(--portal-text-muted)] pointer-events-none inline-flex"
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            aria-invalid={hasError || undefined}
            className={cn(
              BASE_CONTROL_CLASSES,
              'min-h-[38px] py-2',
              leftIcon ? 'pl-9' : 'px-3',
              rightSlot ? 'pr-9' : 'pr-3',
              hasError && 'border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20',
              className
            )}
            {...props}
          />
          {rightSlot && (
            <span className="absolute right-2.5 inline-flex items-center">{rightSlot}</span>
          )}
        </div>
      );
    }

    return (
      <input
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          BASE_CONTROL_CLASSES,
          'min-h-[38px] px-3 py-2',
          hasError && 'border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ hasError = false, className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          BASE_CONTROL_CLASSES,
          'min-h-[38px] px-3 py-2 cursor-pointer',
          hasError && 'border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20',
          className
        )}
        {...props}
      >
        {children}
      </select>
    );
  }
);

Select.displayName = 'Select';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ hasError = false, className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          BASE_CONTROL_CLASSES,
          'px-3 py-2.5 leading-relaxed',
          hasError && 'border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20',
          className
        )}
        {...props}
      />
    );
  }
);

Textarea.displayName = 'Textarea';

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
}

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = 'Search...',
  className,
  ...props
}: SearchInputProps) {
  return (
    <Input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      leftIcon={<Search className="w-3.5 h-3.5" />}
      rightSlot={
        value ? (
          <button
            type="button"
            onClick={() => {
              onChange('');
              onClear?.();
            }}
            aria-label="Clear search"
            className="p-1 rounded-md text-[var(--portal-text-muted)] hover:text-[var(--portal-text)] hover:bg-[var(--portal-surface-subtle)] cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : undefined
      }
      className={className}
      {...props}
    />
  );
}
