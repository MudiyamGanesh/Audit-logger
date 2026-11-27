import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  History,
  Copy,
  Check,
  User,
  Clock,
  Network,
  ExternalLink,
  ShieldCheck,
  Terminal,
  FileText,
  Search
} from 'lucide-react';
import { Drawer } from '../../../components/common/Drawer';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { ChangeViewer } from './ChangeViewer';
import { formatTimestamp, generateHumanSummary } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

export function AuditDetailDrawer({
  isOpen,
  onClose,
  log,
  onFilterTrace,
}) {
  const [copiedTrace, setCopiedTrace] = useState(false);
  const [copiedLogId, setCopiedLogId] = useState(false);
  const [showRawRecord, setShowRawRecord] = useState(false);

  if (!log) return null;

  const humanSummary = generateHumanSummary(log.action, log.entity_type, log.old_data, log.new_data);

  const handleCopyTrace = () => {
    if (log.correlation_id) {
      navigator.clipboard.writeText(log.correlation_id);
      setCopiedTrace(true);
      setTimeout(() => setCopiedTrace(false), 2000);
    }
  };

  const handleCopyLogId = () => {
    if (log.id) {
      navigator.clipboard.writeText(log.id);
      setCopiedLogId(true);
      setTimeout(() => setCopiedLogId(false), 2000);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Audit Event Deep Inspection"
      description="Cryptographic event record of state transition, operator context, and payload delta."
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full">
          {log.correlation_id && onFilterTrace && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onFilterTrace(log.correlation_id);
                onClose();
              }}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Trace Correlation ({truncateId(log.correlation_id)})</span>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onClose} className="ml-auto">
            Close Panel
          </Button>
        </div>
      }
    >
      <div className="space-y-6 text-xs p-1">
        {/* Human Summary Callout */}
        <div className="p-4 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border shadow-sm">
          <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
            Plain Language Event Summary
          </span>
          <p className="font-semibold text-light-text-primary dark:text-dark-text-primary mt-1 text-sm leading-relaxed">
            {humanSummary}
          </p>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Action & Entity Card */}
          <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Action & Target Entity
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <StatusBadge status={log.action} />
              <span className="font-mono font-bold text-light-text-primary dark:text-dark-text-primary">
                {log.entity_type}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-border/60 dark:border-dark-border/60">
              <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted truncate">
                Entity ID: {truncateId(log.entity_id || 'N/A')}
              </span>
              {log.entity_type === 'documents' && log.entity_id && (
                <Link
                  to={`/documents/${log.entity_id}`}
                  className="inline-flex items-center gap-1 text-[11px] text-brand-accent hover:underline font-medium"
                >
                  <span>View Doc</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
            </div>
          </div>

          {/* Actor Profile Card */}
          <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Operator Context
            </span>
            <div className="flex items-center gap-2 truncate">
              <User className="w-4 h-4 text-brand-accent shrink-0" />
              <span className="font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
                {log.actor_email_snapshot || log.actor_name_snapshot || 'System Operator'}
              </span>
              {log.actor_role_snapshot && (
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-dark-accent-subtle text-brand-accent font-bold">
                  {log.actor_role_snapshot}
                </span>
              )}
            </div>

            <div className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted pt-1 border-t border-light-border/60 dark:border-dark-border/60">
              Actor ID: {truncateId(log.actor_id || 'System')}
            </div>
          </div>

          {/* Timestamp & System Identification */}
          <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-1.5">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Temporal & Event ID
            </span>
            <div className="flex items-center gap-2 font-mono text-light-text-primary dark:text-dark-text-primary">
              <Clock className="w-3.5 h-3.5 text-light-text-muted shrink-0" />
              <span>{formatTimestamp(log.timestamp)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-border/60 dark:border-dark-border/60">
              <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted truncate">
                Log ID: {truncateId(log.id)}
              </span>
              <button
                type="button"
                onClick={handleCopyLogId}
                className="text-light-text-muted hover:text-light-text-primary transition-colors text-[11px] flex items-center gap-1"
                title="Copy event UUID"
              >
                {copiedLogId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Correlation Trace */}
          <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-1.5">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Distributed Trace Correlation
            </span>
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[11px] text-light-text-primary dark:text-dark-text-primary truncate font-semibold">
                {log.correlation_id || 'None'}
              </span>
              {log.correlation_id && (
                <button
                  type="button"
                  onClick={handleCopyTrace}
                  className="text-light-text-muted hover:text-light-text-primary transition-colors p-1"
                  title="Copy correlation trace ID"
                >
                  {copiedTrace ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            <div className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted pt-1 border-t border-light-border/60 dark:border-dark-border/60">
              Links multi-table operations across audit boundary.
            </div>
          </div>
        </div>

        {/* Network & Client Context if present */}
        {(log.ip_address || log.user_agent) && (
          <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-1 text-light-text-secondary dark:text-dark-text-secondary">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Network Context
            </span>
            <div className="flex items-center gap-4 text-xs font-mono flex-wrap">
              {log.ip_address && (
                <span>
                  IP: <strong className="text-light-text-primary dark:text-dark-text-primary">{log.ip_address}</strong>
                </span>
              )}
              {log.user_agent && (
                <span className="truncate max-w-md" title={log.user_agent}>
                  Client: {log.user_agent}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Change Delta Viewer */}
        <div className="space-y-2">
          <h4 className="font-semibold text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-accent" />
            <span>State Delta & Field Modifications</span>
          </h4>
          <ChangeViewer oldData={log.old_data} newData={log.new_data} />
        </div>

        {/* Raw Record Collapsible */}
        <div className="pt-2 border-t border-light-border dark:border-dark-border">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowRawRecord(!showRawRecord)}
            className="text-light-text-muted hover:text-light-text-primary h-7 text-xs px-1"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>{showRawRecord ? 'Hide' : 'Show'} Complete Raw Audit Log Record</span>
          </Button>

          {showRawRecord && (
            <pre className="mt-2 p-3.5 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border font-mono text-[10px] text-light-text-secondary dark:text-dark-text-secondary overflow-x-auto max-h-96">
              {JSON.stringify(log, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </Drawer>
  );
}
