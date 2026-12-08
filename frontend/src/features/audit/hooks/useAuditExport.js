import { useState } from 'react';
import { apiClient } from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import { useDemo } from '../../demo/DemoContext';

export function useAuditExport() {
  const [isExporting, setIsExporting] = useState(false);
  const { addToast } = useToast();
  const demo = useDemo();

  const fetchExportData = async (filters = {}) => {
    if (demo.isDemoMode) {
      let filtered = [...demo.auditLogs];
      if (filters.action && filters.action !== 'ALL') filtered = filtered.filter((l) => l.action === filters.action);
      if (filters.entityType && filters.entityType !== 'ALL') filtered = filtered.filter((l) => l.entity_type === filters.entityType);
      return filtered;
    }
    // Fetch with high limit to ensure comprehensive snapshot
    const params = {
      ...filters,
      limit: 100,
      page: 1,
    };
    if (params.action === 'ALL') delete params.action;
    if (params.entityType === 'ALL') delete params.entityType;

    const response = await apiClient.get('/api/v1/audit-logs', { params });
    return response?.auditLogs || response?.data?.auditLogs || [];
  };

  const triggerDownload = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportToCsv = async (filters = {}) => {
    setIsExporting(true);
    try {
      const logs = await fetchExportData(filters);
      if (logs.length === 0) {
        addToast({
          title: 'Export Empty',
          message: 'No audit records match the selected filters.',
          variant: 'warning',
        });
        return;
      }

      const headers = [
        'ID',
        'Timestamp',
        'Action',
        'Entity Type',
        'Entity ID',
        'Actor ID',
        'Actor Email',
        'Actor Role',
        'Correlation ID',
        'IP Address',
      ];

      const csvRows = [
        headers.join(','),
        ...logs.map((log) => {
          const row = [
            `"${log.id || ''}"`,
            `"${log.timestamp || ''}"`,
            `"${log.action || ''}"`,
            `"${log.entity_type || ''}"`,
            `"${log.entity_id || ''}"`,
            `"${log.actor_id || ''}"`,
            `"${(log.actor_email_snapshot || '').replace(/"/g, '""')}"`,
            `"${log.actor_role_snapshot || ''}"`,
            `"${log.correlation_id || ''}"`,
            `"${log.ip_address || ''}"`,
          ];
          return row.join(',');
        }),
      ];

      const blob = new Blob([csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const filename = `audit_logs_${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
      triggerDownload(blob, filename);

      addToast({
        title: 'Export Complete',
        message: `Successfully exported ${logs.length} audit records to CSV`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Export Failed',
        message: err.message || 'Failed to generate CSV export',
        variant: 'error',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const exportToJson = async (filters = {}) => {
    setIsExporting(true);
    try {
      const logs = await fetchExportData(filters);
      if (logs.length === 0) {
        addToast({
          title: 'Export Empty',
          message: 'No audit records match the selected filters.',
          variant: 'warning',
        });
        return;
      }

      const blob = new Blob([JSON.stringify(logs, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const filename = `audit_logs_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      triggerDownload(blob, filename);

      addToast({
        title: 'Export Complete',
        message: `Successfully exported ${logs.length} audit records to JSON`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Export Failed',
        message: err.message || 'Failed to generate JSON export',
        variant: 'error',
      });
    } finally {
      setIsExporting(false);
    }
  };

  return {
    exportToCsv,
    exportToJson,
    isExporting,
  };
}
