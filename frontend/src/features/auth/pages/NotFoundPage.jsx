import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, ArrowLeft } from 'lucide-react';
import { Button } from '../../../components/common/Button';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-light-surface-2 dark:bg-dark-surface-1">
      <div className="max-w-md w-full text-center space-y-4 p-8 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-2 shadow-dark-elevation-1">
        <div className="mx-auto w-12 h-12 rounded-full bg-dark-accent-subtle flex items-center justify-center text-brand-accent">
          <FileQuestion className="w-6 h-6" />
        </div>

        <h1 className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary">
          404 — Page Not Found
        </h1>

        <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary">
          The requested system route does not exist or has been relocated.
        </p>

        <div className="pt-2">
          <Link to="/documents">
            <Button variant="primary" size="sm">
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Documents</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
