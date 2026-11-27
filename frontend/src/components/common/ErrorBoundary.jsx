import React from 'react';
import { AlertOctagon, RotateCcw } from 'lucide-react';
import { Button } from './Button';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an unhandled exception:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback({ error: this.state.error, reset: this.handleReset });
      }

      return (
        <div className="min-h-[300px] flex flex-col items-center justify-center p-6 text-center rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-2 my-4">
          <div className="p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-3 text-light-text-primary dark:text-dark-text-primary mb-3">
            <AlertOctagon className="w-8 h-8" />
          </div>
          <h3 className="text-base font-semibold text-light-text-primary dark:text-dark-text-primary mb-1">
            Something went wrong
          </h3>
          <p className="text-xs text-light-text-muted dark:text-dark-text-muted max-w-md mb-4 leading-relaxed">
            An unexpected error occurred while rendering this view. You can reload the component or return to the main workspace.
          </p>
          <div className="flex gap-2">
            <Button variant="primary" size="sm" onClick={this.handleReset}>
              <RotateCcw className="w-3.5 h-3.5" />
              Try Again
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                window.location.href = '/documents';
              }}
            >
              Go to Documents
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
