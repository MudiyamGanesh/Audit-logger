import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { ShieldAlert, LogOut } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';

export function SuspendedPage() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen w-full flex flex-col justify-center items-center p-4 sm:p-6 bg-light-canvas dark:bg-dark-canvas transition-colors">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-3 text-light-text-primary dark:text-dark-text-primary shadow-dark-elevation-1 mb-3 border border-light-border dark:border-dark-border">
            <ShieldAlert className="w-7 h-7 text-brand-neutral" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Account Suspended
          </h1>
          <p className="text-xs text-light-text-muted dark:text-dark-text-muted mt-1 font-mono">
            {user?.email || 'Authorized Operator'}
          </p>
        </div>

        <Card className="shadow-dark-elevation-2">
          <CardHeader className="pb-3 border-b-0">
            <CardTitle className="text-sm font-semibold">Access Notice</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
            <p>
              Your account has been placed into <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">SUSPENDED</span> status by a system administrator.
            </p>
            <p>
              While in this state, all operations—including document management, attachment access, and audit log exploration—are restricted to protect compliance invariants.
            </p>
            <div className="p-3 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-3/40 text-[11px] text-light-text-muted dark:text-dark-text-muted">
              To request account review or reactivation, please contact your security team or systems administrator.
            </div>

            <div className="pt-2">
              <Button variant="outline" size="md" onClick={logout} className="w-full">
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
