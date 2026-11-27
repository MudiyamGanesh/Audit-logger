import React from 'react';
import { Filter, RotateCcw, X, Check } from 'lucide-react';
import { Drawer } from '../../../components/common/Drawer';
import { Input, Select } from '../../../components/common/Input';
import { Button } from '../../../components/common/Button';

export function AuditFilterDrawer({
  isOpen,
  onClose,
  filters,
  onFilterChange,
  onResetFilters,
}) {
  const activeCount = [
    filters.action !== 'ALL',
    filters.entityType !== 'ALL',
    Boolean(filters.actorId),
    Boolean(filters.correlationId),
    Boolean(filters.startDate),
    Boolean(filters.endDate),
  ].filter(Boolean).length;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Filter Audit Activity Logs"
      description="Apply criteria to narrow down system mutations and immutable audit events."
      size="sm"
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onResetFilters}
            className="text-xs text-light-text-muted hover:text-light-text-primary"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={onClose}
            className="text-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply Filters</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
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
          label="Target Entity"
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
          placeholder="Filter by UUID or email..."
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

        {/* Date Range */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Start Date"
            type="date"
            value={filters.startDate || ''}
            onChange={(e) => onFilterChange('startDate', e.target.value)}
            className="h-9 text-xs"
          />

          <Input
            label="End Date"
            type="date"
            value={filters.endDate || ''}
            onChange={(e) => onFilterChange('endDate', e.target.value)}
            className="h-9 text-xs"
          />
        </div>
      </div>
    </Drawer>
  );
}
