import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Cpu, CheckCircle2, ArrowRight } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { Skeleton } from '../../../components/common/LoadingSkeleton';

export function InvestigationStatusCard({
  activeCount = 0,
  isLoading = false,
  runningInvestigation = null
}) {
  const navigate = useNavigate();

  return (
    <Card className="border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 rounded-card shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-brand-accent" strokeWidth={1.5} />
          <CardTitle className="text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Active investigation status
          </CardTitle>
        </div>
        <span
          className={`px-1.5 py-0.5 text-[10px] uppercase border rounded-badge font-mono ${
            activeCount > 0
              ? 'bg-brand-accent/10 text-brand-accent border-brand-accent/30 font-semibold'
              : 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border'
          }`}
        >
          {activeCount > 0 ? `${activeCount} Running` : 'Standby'}
        </span>
      </CardHeader>

      <CardContent className="pt-3 pb-3 px-4">
        {isLoading ? (
          <Skeleton className="h-14 w-full rounded-btn" />
        ) : activeCount > 0 ? (
          <div className="p-2.5 rounded-btn border border-brand-accent/30 bg-dark-accent-subtle/30 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-brand-accent truncate">
                {runningInvestigation?.title || 'Forensic analysis in progress'}
              </p>
              <p className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary font-mono mt-0.5">
                LangGraph Multi-Agent Orchestrator • Groq LLM
              </p>
            </div>
            <button
              onClick={() => navigate('/incidents')}
              className="text-xs text-brand-accent hover:underline flex items-center gap-1 font-medium shrink-0"
            >
              <span>Inspect</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1 rounded-full bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted shrink-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-light-text-primary dark:text-dark-text-primary truncate">
                  No active investigations running
                </p>
                <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted truncate mt-0.5">
                  LangGraph automated reasoning pipeline nominal
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate('/incidents')}
              className="text-xs text-brand-accent hover:underline flex items-center gap-1 font-medium shrink-0"
            >
              <span>Console</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
