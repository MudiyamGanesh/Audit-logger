import React from 'react';
import { Search, Filter } from 'lucide-react';
import { Input, Select } from '../../../components/common/Input';

export function DocumentFilters({
  search,
  onSearchChange,
  status,
  onStatusChange,
  includeDeleted,
  onIncludeDeletedChange,
  canIncludeDeleted = false,
}) {
  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
      {/* Search Bar */}
      <div className="flex-1">
        <Input
          type="text"
          placeholder="Search documents by title..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          rightElement={<Search className="w-4 h-4 text-light-text-muted dark:text-dark-text-muted" />}
          className="h-10 text-xs"
        />
      </div>

      {/* Status Filter */}
      <div className="w-full sm:w-44">
        <Select
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          className="h-10 text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="IN_REVIEW">In Review</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
      </div>

      {/* Admin Soft-Deleted Toggle */}
      {canIncludeDeleted && (
        <label className="flex items-center gap-2 text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary cursor-pointer select-none px-2 py-2 sm:py-0">
          <input
            type="checkbox"
            checked={includeDeleted}
            onChange={(e) => onIncludeDeletedChange(e.target.checked)}
            className="rounded border-light-border dark:border-dark-border text-brand-accent focus:ring-brand-accent focus:ring-offset-0 w-4 h-4"
          />
          <span>Include Deleted</span>
        </label>
      )}
    </div>
  );
}
