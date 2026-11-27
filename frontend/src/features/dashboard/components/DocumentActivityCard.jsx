import React from 'react';
import { Link } from 'react-router-dom';
import { FileText, ArrowRight, ExternalLink } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { formatRelativeTime, truncateId } from '../../../utils/formatters';

export function DocumentActivityCard({
  documents = [],
  documentStats = { total: 0, draft: 0, inReview: 0, published: 0, archived: 0 },
  isLoading = false,
}) {
  const total = documentStats.total || 1;
  const draftPct = Math.round((documentStats.draft / total) * 100);
  const inReviewPct = Math.round((documentStats.inReview / total) * 100);
  const publishedPct = Math.round((documentStats.published / total) * 100);
  const archivedPct = Math.round((documentStats.archived / total) * 100);

  const recentDocs = documents.slice(0, 5);

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <FileText className="w-4 h-4 text-brand-accent" />
          <span>Document Workflow Distribution</span>
        </CardTitle>
        <Link to="/documents">
          <Button variant="ghost" size="sm" className="h-7 text-xs px-2 text-brand-accent">
            <span>View All</span>
            <ArrowRight className="w-3 h-3 ml-1" />
          </Button>
        </Link>
      </CardHeader>

      <CardContent className="pt-4 space-y-4 text-xs">
        {/* Progress distribution bar */}
        <div>
          <div className="flex items-center justify-between text-[11px] font-mono text-light-text-secondary dark:text-dark-text-secondary mb-1.5">
            <span>Lifecycle Pipeline</span>
            <span>{documentStats.total} total</span>
          </div>
          <div className="h-2 w-full rounded-full bg-light-surface-2 dark:bg-dark-surface-2 overflow-hidden flex">
            <div style={{ width: `${publishedPct}%` }} className="bg-emerald-500" title={`Published: ${documentStats.published}`} />
            <div style={{ width: `${inReviewPct}%` }} className="bg-brand-accent" title={`In Review: ${documentStats.inReview}`} />
            <div style={{ width: `${draftPct}%` }} className="bg-amber-500" title={`Draft: ${documentStats.draft}`} />
            <div style={{ width: `${archivedPct}%` }} className="bg-slate-500" title={`Archived: ${documentStats.archived}`} />
          </div>

          <div className="grid grid-cols-4 gap-2 pt-3 text-center">
            <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20">
              <span className="font-mono text-[9px] uppercase font-bold text-emerald-500 block">Published</span>
              <span className="font-mono font-bold text-emerald-500 text-sm mt-0.5 block">{documentStats.published}</span>
            </div>
            <div className="p-2 rounded bg-brand-accent/10 border border-brand-accent/20">
              <span className="font-mono text-[9px] uppercase font-bold text-brand-accent block">In Review</span>
              <span className="font-mono font-bold text-brand-accent text-sm mt-0.5 block">{documentStats.inReview}</span>
            </div>
            <div className="p-2 rounded bg-amber-500/10 border border-amber-500/20">
              <span className="font-mono text-[9px] uppercase font-bold text-amber-500 block">Draft</span>
              <span className="font-mono font-bold text-amber-500 text-sm mt-0.5 block">{documentStats.draft}</span>
            </div>
            <div className="p-2 rounded bg-slate-500/10 border border-slate-500/20">
              <span className="font-mono text-[9px] uppercase font-bold text-slate-400 block">Archived</span>
              <span className="font-mono font-bold text-slate-400 text-sm mt-0.5 block">{documentStats.archived}</span>
            </div>
          </div>
        </div>

        {/* Recently Modified Documents List */}
        <div className="space-y-2 pt-2 border-t border-light-border dark:border-dark-border">
          <span className="font-mono text-[10px] uppercase font-semibold text-light-text-muted dark:text-dark-text-muted block">
            Recently Updated Documents
          </span>

          {recentDocs.length === 0 ? (
            <p className="italic text-light-text-muted dark:text-dark-text-muted py-2">
              No documents created yet.
            </p>
          ) : (
            recentDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between p-2 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/40 transition-colors gap-2"
              >
                <div className="flex-1 min-w-0">
                  <Link
                    to={`/documents/${doc.id}`}
                    className="font-medium text-light-text-primary dark:text-dark-text-primary hover:text-brand-accent block truncate"
                  >
                    {doc.title}
                  </Link>
                  <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted block">
                    Author: {truncateId(doc.created_by)} &bull; {formatRelativeTime(doc.updated_at || doc.created_at)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <StatusBadge status={doc.status} />
                  <Link to={`/documents/${doc.id}`}>
                    <Button variant="ghost" size="sm" className="p-1 h-7 w-7 text-light-text-muted hover:text-light-text-primary">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
