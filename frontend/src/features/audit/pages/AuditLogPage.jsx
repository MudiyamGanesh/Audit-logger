import React, { useState } from 'react';
import {
  History,
  RefreshCw,
  ShieldCheck,
  Download,
  Filter,
  FileSpreadsheet,
  FileCode,
  ChevronDown
} from 'lucide-react';
import { useAuditLogs } from '../hooks/useAuditLogs';
import { useAuditExport } from '../hooks/useAuditExport';
import { AuditFilterDrawer } from '../components/AuditFilterDrawer';
import { AuditLogTable } from '../components/AuditLogTable';
import { AuditDetailDrawer } from '../components/AuditDetailDrawer';
import { Button } from '../../../components/common/Button';
import { Badge } from '../../../components/common/Badge';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from '@/components/ui/dropdown-menu';

export function AuditLogPage() {
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState(null);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);

  const [filters, setFilters] = useState({
    action: 'ALL',
    entityType: 'ALL',
    actorId: '',
    correlationId: '',
    startDate: '',
    endDate: '',
  });

  const { data, isLoading, refetch, isFetching } = useAuditLogs({
    page,
    limit: 25,
    ...filters,
  });

  const { exportToCsv, exportToJson, isExporting } = useAuditExport();

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters({
      action: 'ALL',
      entityType: 'ALL',
      actorId: '',
      correlationId: '',
      startDate: '',
      endDate: '',
    });
    setPage(1);
  };

  const activeFilterCount = [
    filters.action !== 'ALL',
    filters.entityType !== 'ALL',
    Boolean(filters.actorId),
    Boolean(filters.correlationId),
    Boolean(filters.startDate),
    Boolean(filters.endDate),
  ].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
              Audit Log Explorer
            </h1>
            <Badge variant="accent" size="sm">COMPLIANCE LEDGER</Badge>
          </div>
          <p className="text-xs sm:text-sm text-light-text-secondary dark:text-dark-text-secondary mt-1">
            Immutable, append-only log of system mutations, access checks, document revisions, and security events.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Single Filter Icon Button */}
          <Button
            variant={activeFilterCount > 0 ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setIsFilterDrawerOpen(true)}
            title={activeFilterCount > 0 ? `Filters (${activeFilterCount} active)` : 'Filter activity logs'}
            aria-label="Filter activity logs"
            className="h-8 w-8 p-0 flex items-center justify-center relative"
          >
            <Filter className="w-3.5 h-3.5" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-brand-accent text-white text-[9px] font-mono flex items-center justify-center border border-light-surface-1 dark:border-dark-surface-1">
                {activeFilterCount}
              </span>
            )}
          </Button>

          {/* Export Dropdown Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                disabled={isExporting}
                title="Export filtered records"
                className="h-8 px-2.5 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
                <ChevronDown className="w-3 h-3 text-light-text-muted dark:text-dark-text-muted" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40 z-50">
              <DropdownMenuItem
                onClick={() => exportToCsv(filters)}
                className="flex items-center gap-2 cursor-pointer text-xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-brand-accent" />
                <span>Export CSV</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => exportToJson(filters)}
                className="flex items-center gap-2 cursor-pointer text-xs"
              >
                <FileCode className="w-3.5 h-3.5 text-brand-accent" />
                <span>Export JSON</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Refresh Ledger (Icon Only) */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            title="Refresh Ledger"
            aria-label="Refresh Ledger"
            className="h-8 w-8 p-0 flex items-center justify-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Active Filter Tags */}
      {activeFilterCount > 0 && (
        <div className="flex items-center gap-2 text-xs flex-wrap px-1">
          <span className="text-light-text-muted dark:text-dark-text-muted text-[11px] font-medium">
            Active filters ({activeFilterCount}):
          </span>
          {filters.action !== 'ALL' && (
            <Badge variant="neutral" size="sm" className="gap-1">
              <span>Action: {filters.action}</span>
              <button
                type="button"
                onClick={() => handleFilterChange('action', 'ALL')}
                className="hover:text-light-text-primary ml-0.5"
              >
                ×
              </button>
            </Badge>
          )}
          {filters.entityType !== 'ALL' && (
            <Badge variant="neutral" size="sm" className="gap-1">
              <span>Entity: {filters.entityType}</span>
              <button
                type="button"
                onClick={() => handleFilterChange('entityType', 'ALL')}
                className="hover:text-light-text-primary ml-0.5"
              >
                ×
              </button>
            </Badge>
          )}
          {filters.actorId && (
            <Badge variant="neutral" size="sm" className="gap-1">
              <span>Actor: {filters.actorId.substring(0, 8)}</span>
              <button
                type="button"
                onClick={() => handleFilterChange('actorId', '')}
                className="hover:text-light-text-primary ml-0.5"
              >
                ×
              </button>
            </Badge>
          )}
          {filters.correlationId && (
            <Badge variant="neutral" size="sm" className="gap-1">
              <span>Trace: {filters.correlationId.substring(0, 8)}</span>
              <button
                type="button"
                onClick={() => handleFilterChange('correlationId', '')}
                className="hover:text-light-text-primary ml-0.5"
              >
                ×
              </button>
            </Badge>
          )}
          {(filters.startDate || filters.endDate) && (
            <Badge variant="neutral" size="sm" className="gap-1">
              <span>Date: {filters.startDate || '...'} to {filters.endDate || '...'}</span>
              <button
                type="button"
                onClick={() => {
                  handleFilterChange('startDate', '');
                  handleFilterChange('endDate', '');
                }}
                className="hover:text-light-text-primary ml-0.5"
              >
                ×
              </button>
            </Badge>
          )}
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-[11px] text-brand-accent hover:underline font-medium ml-1"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Audit Data Table */}
      <AuditLogTable
        logs={data?.auditLogs || []}
        pagination={data?.pagination || {}}
        isLoading={isLoading}
        onPageChange={(newPage) => setPage(newPage)}
        onSelectLog={(log) => setSelectedLog(log)}
        onFilterTrace={(traceId) => {
          handleFilterChange('correlationId', traceId);
        }}
      />

      {/* Side Viewer Filter Drawer */}
      <AuditFilterDrawer
        isOpen={isFilterDrawerOpen}
        onClose={() => setIsFilterDrawerOpen(false)}
        filters={filters}
        onFilterChange={handleFilterChange}
        onResetFilters={handleResetFilters}
      />

      {/* Audit Detail Drawer */}
      <AuditDetailDrawer
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        log={selectedLog}
        onFilterTrace={(traceId) => handleFilterChange('correlationId', traceId)}
      />
    </div>
  );
}
