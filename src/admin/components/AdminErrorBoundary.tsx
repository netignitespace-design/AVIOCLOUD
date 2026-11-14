import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react';

interface AdminErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  onNavigatePipeline?: () => void;
}

interface AdminErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class AdminErrorBoundary extends Component<
  AdminErrorBoundaryProps,
  AdminErrorBoundaryState
> {
  public state: AdminErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  public static getDerivedStateFromError(error: Error): AdminErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred while rendering this view.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AdminPortal view error boundary caught exception:', error, info);
  }

  public componentDidUpdate(prevProps: AdminErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-xl mx-auto mt-6 p-8 rounded-xl border border-rose-500/30 bg-white dark:bg-[#172438] text-[#172438] dark:text-[#F1F4F8] text-center flex flex-col items-center gap-3 shadow-sm">
          <AlertCircle className="w-9 h-9 text-rose-500" />
          <h2 className="text-base font-bold">Unable to display this view</h2>
          <p className="text-xs text-[#526984] dark:text-[#AAB7C7] max-w-md leading-relaxed">
            {this.state.errorMessage ||
              'A rendering error interrupted this page. Your session and navigation remain active.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE3EB] dark:border-[#526984]/50 text-xs font-semibold hover:bg-[#F4F6F9] dark:hover:bg-white/5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry View</span>
            </button>
            {this.props.onNavigatePipeline && (
              <button
                type="button"
                onClick={() => {
                  this.handleRetry();
                  this.props.onNavigatePipeline?.();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#E94B16] text-[#101827] text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Pipeline</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
