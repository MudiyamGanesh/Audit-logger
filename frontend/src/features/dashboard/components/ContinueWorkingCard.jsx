import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, FileText, Clock, FileEdit } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { formatRelativeTime, truncateId } from '../../../utils/formatters';

/**
 * Continue Working Component
 * Provides immediate entry point to recently modified or authored documents.
 * High-signal, compact layout. No full table recreation.
 */
export function ContinueWorkingCard({
  documents = [],
  isLoading = false,
  role = 'USER',
}) {
  const recentDocs = documents.slice(0, 3);

  return (
    <Card className="shadow-sm bg-light-surface-1 dark:bg-dark-surface-1 border-light-border dark:border-dark-border">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <div>
          <CardTitle className="text-xs sm:text-sm font-semibold flex items-center gap-2 text-light-text-primary dark:text-dark-text-primary">
            <FileEdit className="w-3.5 h-3.5 text-brand-accent" />
            <span>Continue Working</span>
          </CardTitle>
          <p className="text-[10px] text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
            Recently modified documents in your workspace
          </p>
        </div>
        <Link to="/documents">
          <Button variant="ghost" size="sm" className="h-6 text-[11px] px-2 text-brand-accent hover:text-brand-accent">
            <span>View All</span>
            <ArrowRight className="w-3 h-3 ml-1" />
          </Button>
        </Link>
      </CardHeader>

      <CardContent className="pt-2 text-xs">
        {isLoading ? (
          <div className="space-y-1.5 py-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-9 w-full rounded-card bg-light-surface-2 dark:bg-dark-surface-2 animate-pulse" />
            ))}
          </div>
        ) : recentDocs.length === 0 ? (
          <div className="py-6 text-center text-light-text-muted dark:text-dark-text-muted italic border border-dashed border-light-border dark:border-dark-border rounded-card my-1">
            <FileText className="w-5 h-5 mx-auto mb-1 opacity-40" />
            <span className="text-[11px]">No documents found in this workspace yet.</span>
          </div>
        ) : (
          <div className="divide-y divide-light-border/60 dark:divide-dark-border/60">
            {recentDocs.map((doc) => {
              const isWorkingPaper = doc.metadata?.type === 'WORKING_PAPER';

              return (
                <div
                  key={doc.id}
                  className="py-1.5 flex items-center justify-between gap-2.5 hover:bg-light-surface-2/40 dark:hover:bg-dark-surface-2/40 px-2 rounded-card transition-colors group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        to={`/documents/${doc.id}`}
                        className="font-medium text-[11px] sm:text-xs text-light-text-primary dark:text-dark-text-primary hover:text-brand-accent dark:hover:text-brand-accent transition-colors truncate max-w-xs sm:max-w-md block"
                      >
                        {doc.title}
                      </Link>
                      {isWorkingPaper && (
                        <Badge variant="working-paper" size="sm">WORKING PAPER</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted">
                      {doc.created_by && <span>Author: {truncateId(doc.created_by)} &bull;</span>}
                      <span className="flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5 text-light-text-muted" />
                        {formatRelativeTime(doc.updated_at || doc.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={doc.status} />
                    <Link to={`/documents/${doc.id}`}>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[11px] text-light-text-secondary hover:text-light-text-primary"
                        title="Open document"
                      >
                        <span className="hidden sm:inline mr-1">Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
