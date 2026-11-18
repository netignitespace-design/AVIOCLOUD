import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react';
import { Button, Card } from '../../components/portal-ui';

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
        <Card
          padding="lg"
          className="max-w-xl mx-auto mt-6 border-rose-500/30 text-center flex flex-col items-center gap-3"
        >
          <div className="w-10 h-10 rounded-lg border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold tracking-tight text-[var(--portal-text)]">
            Unable to display this view
          </h2>
          <p className="text-xs text-[var(--portal-text-secondary)] max-w-md leading-relaxed">
            {this.state.errorMessage ||
              'A rendering error interrupted this page. Your session and navigation remain active.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={this.handleRetry}
            >
              Retry View
            </Button>
            {this.props.onNavigatePipeline && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                onClick={() => {
                  this.handleRetry();
                  this.props.onNavigatePipeline?.();
                }}
              >
                Return to Pipeline
              </Button>
            )}
          </div>
        </Card>
      );
    }

    return this.props.children;
  }
}
