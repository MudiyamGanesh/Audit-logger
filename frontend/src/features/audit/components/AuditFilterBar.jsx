import React from 'react';
import { Filter, RotateCcw, Search } from 'lucide-react';
import { Input, Select } from '../../../components/common/Input';
import { Button } from '../../../components/common/Button';

export function AuditFilterBar({
  filters,
  onFilterChange,
  onResetFilters,
}) {
  return (
    <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm space-y-3 text-xs">
      <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <span className="font-semibold text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-brand-accent" />
          Filter Audit Activity Logs
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={onResetFilters}
          className="h-7 text-xs text-light-text-muted hover:text-light-text-primary"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset Filters</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {/* Action Type */}
        <Select
          label="Action"
          value={filters.action || 'ALL'}
          onChange={(e) => onFilterChange('action', e.target.value)}
          className="h-9 text-xs"
        >
          <option value="ALL">All Actions</option>
          <option value="CREATE">CREATE</option>
          <option value="UPDATE">UPDATE</option>
          <option value="DELETE">DELETE</option>
          <option value="SOFT_DELETE">SOFT_DELETE</option>
          <option value="RESTORE">RESTORE</option>
          <option value="INVITE">INVITE</option>
          <option value="ACTIVATE">ACTIVATE</option>
          <option value="SUSPEND">SUSPEND</option>
          <option value="REACTIVATE">REACTIVATE</option>
          <option value="ROLE_CHANGE">ROLE_CHANGE</option>
          <option value="ATTACHMENT_UPLOAD">ATTACHMENT_UPLOAD</option>
          <option value="ATTACHMENT_DELETE">ATTACHMENT_DELETE</option>
        </Select>

        {/* Entity Type */}
        <Select
          label="Entity Type"
          value={filters.entityType || 'ALL'}
          onChange={(e) => onFilterChange('entityType', e.target.value)}
          className="h-9 text-xs"
        >
          <option value="ALL">All Entities</option>
          <option value="documents">documents</option>
          <option value="document_attachments">document_attachments</option>
          <option value="profiles">profiles</option>
        </Select>

        {/* Operator / Actor ID */}
        <Input
          label="Operator / Actor ID"
          placeholder="Filter by UUID..."
          value={filters.actorId || ''}
          onChange={(e) => onFilterChange('actorId', e.target.value)}
          className="h-9 text-xs"
        />

        {/* Correlation ID */}
        <Input
          label="Correlation ID"
          placeholder="Filter by trace ID..."
          value={filters.correlationId || ''}
          onChange={(e) => onFilterChange('correlationId', e.target.value)}
          className="h-9 text-xs"
        />

        {/* Start Date */}
        <Input
          label="Start Date"
          type="date"
          value={filters.startDate || ''}
          onChange={(e) => onFilterChange('startDate', e.target.value)}
          className="h-9 text-xs"
        />

        {/* End Date */}
        <Input
          label="End Date"
          type="date"
          value={filters.endDate || ''}
          onChange={(e) => onFilterChange('endDate', e.target.value)}
          className="h-9 text-xs"
        />
      </div>
    </div>
  );
}
