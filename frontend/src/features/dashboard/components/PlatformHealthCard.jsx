import React from 'react';
import { Skeleton } from '../../../components/common/LoadingSkeleton';
import { getStatusTextColor } from './dashboardStyles';

export function PlatformHealthCard({ platformHealth = {}, isLoading = false }) {
  const services = platformHealth.services || [];

  return (
    <section className="bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-card p-4 sm:p-5 flex flex-col">
      {/* Header */}
      <div className="pb-3 border-b border-light-border dark:border-dark-border">
        <h2 className="text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
          Platform health
        </h2>
        <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
          Active system services & node connectivity
        </p>
      </div>

      {/* Services List */}
      <div className="mt-3 divide-y divide-light-border dark:divide-dark-border">
        {isLoading ? (
          <div className="space-y-3 py-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center justify-between py-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : services.length === 0 ? (
          <div className="py-6 text-center text-xs text-light-text-muted dark:text-dark-text-muted">
            No health signals available.
          </div>
        ) : (
          services.map((svc) => (
            <div key={svc.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-light-text-primary dark:text-dark-text-primary">
                  {svc.name}
                </div>
                <div className="text-[11px] text-light-text-muted dark:text-dark-text-muted truncate">
                  {svc.description}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className={getStatusTextColor(svc.status)}>
                  {svc.status === 'OPERATIONAL'
                    ? 'Operational'
                    : svc.status === 'DEGRADED'
                    ? 'Degraded'
                    : svc.status === 'UNAVAILABLE'
                    ? 'Unavailable'
                    : 'Unknown'}
                </div>
                {svc.latencyMs != null && (
                  <div className="text-[10px] font-mono tabular-nums text-light-text-muted dark:text-dark-text-muted">
                    {svc.latencyMs}ms
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
