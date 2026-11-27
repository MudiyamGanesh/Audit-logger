import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { ShieldX, ArrowLeft } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Card, CardContent } from '../../../components/common/Card';

export function UnauthorizedPage() {
  const { role } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 sm:p-6 text-center">
      <Card className="max-w-md w-full shadow-dark-elevation-2">
        <CardContent className="pt-8 pb-6 flex flex-col items-center">
          <div className="p-3.5 rounded-card bg-light-surface-2 dark:bg-dark-surface-3 text-light-text-primary dark:text-dark-text-primary mb-4 border border-light-border dark:border-dark-border">
            <ShieldX className="w-8 h-8 text-brand-neutral" />
          </div>
          <h2 className="text-xl font-bold text-light-text-primary dark:text-dark-text-primary mb-1">
            Access Denied
          </h2>
          <p className="text-xs text-light-text-muted dark:text-dark-text-muted mb-4 max-w-sm leading-relaxed">
            Your current role (<span className="font-mono text-brand-accent">{role || 'USER'}</span>) is not permitted to access this resource or execute this administrative action.
          </p>

          <Button
            variant="primary"
            size="md"
            onClick={() => navigate('/documents')}
            className="gap-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Documents
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
