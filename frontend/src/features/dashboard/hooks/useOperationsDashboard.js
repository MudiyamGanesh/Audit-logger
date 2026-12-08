import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchOperationsDashboard } from '../api/dashboardApi';
import { supabase } from '../../../api/supabaseClient';
import { resolveApiUrl } from '../../../api/client';
import { useDemo } from '../../demo/DemoContext';

const CONFIGURED_API_BASE = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '';

export function useOperationsDashboard({ enabled = true } = {}) {
  const demo = useDemo();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [sseConnected, setSseConnected] = useState(false);

  const eventSourceRef = useRef(null);
  const abortControllerRef = useRef(null);
  const pollTimerRef = useRef(null);

  const loadData = useCallback(async (isSilent = false) => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }
    if (demo.isDemoMode) {
      const openIncidents = demo.incidents.filter((i) => i.status !== 'RESOLVED');
      const activeInvestigations = demo.incidents.filter((i) => i.status === 'INVESTIGATING').length;
      setData({
        metrics: {
          auditEventsToday: demo.auditLogs.length,
          activeIncidents: openIncidents.length,
          unreviewedAlerts: openIncidents.filter((i) => i.investigation_status !== 'COMPLETED').length,
          activeInvestigations,
        },
        systemActivity: demo.auditLogs.map((log) => ({
          id: log.id,
          sourceType: 'AUDIT_LOG',
          action: log.action,
          entityType: log.entity_type,
          entityId: log.entity_id,
          author: log.actor_email_snapshot,
          timestamp: log.timestamp,
          rawLog: log,
          link: '/audit-logs',
        })),
        needsAttention: openIncidents.map((inc) => ({
          id: inc.id,
          incidentId: inc.id,
          sourceType: 'INCIDENT',
          sourceId: inc.id,
          title: inc.title,
          description: inc.summary,
          status: inc.severity,
          timestamp: inc.updated_at || inc.created_at,
          link: `/incidents?incident=${inc.id}`,
        })),
      });
      setLastUpdated(new Date());
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    if (!isSilent) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      const result = await fetchOperationsDashboard();
      setData(result);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err?.message || 'Failed to load operations dashboard');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
    return;
  }, [enabled, demo.isDemoMode, demo.auditLogs, demo.incidents]);

  // Set up initial load and SSE real-time stream
  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }

    if (demo.isDemoMode) {
      loadData(false);
      return;
    }

    let isMounted = true;

    // 1. Initial fetch
    loadData(false);

    // 2. Setup SSE connection with Bearer header (no query param token)
    async function initSSE() {
      try {
        let token = null;
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          token = sessionData?.session?.access_token;
        } catch (e) {
          token = null;
        }

        const streamUrl = resolveApiUrl(CONFIGURED_API_BASE, '/dashboard/stream');

        if (token && typeof window !== 'undefined' && window.fetch) {
          const abortController = new AbortController();
          abortControllerRef.current = abortController;

          fetch(streamUrl, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'text/event-stream'
            },
            signal: abortController.signal
          }).then(async (response) => {
            if (!response.ok || !response.body) {
              if (isMounted) setSseConnected(false);
              return;
            }
            if (isMounted) setSseConnected(true);

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                if (line.startsWith('event: update')) {
                  if (isMounted) loadData(true);
                } else if (line.startsWith('event: connected')) {
                  if (isMounted) setSseConnected(true);
                }
              }
            }
          }).catch((err) => {
            if (isMounted && err.name !== 'AbortError') {
              setSseConnected(false);
            }
          });
        }
      } catch (err) {
        if (isMounted) setSseConnected(false);
      }
    }

    initSSE();

    // 3. Fallback 30-second interval polling
    pollTimerRef.current = setInterval(() => {
      if (isMounted) {
        loadData(true);
      }
    }, 30000);

    return () => {
      isMounted = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [loadData]);

  return {
    data,
    metrics: data?.metrics || {
      auditEventsToday: 0,
      activeIncidents: 0,
      unreviewedAlerts: 0,
      activeInvestigations: 0
    },
    systemActivity: data?.systemActivity || [],
    needsAttention: data?.needsAttention || [],
    platformHealth: data?.platformHealth || {
      overallStatus: 'UNKNOWN',
      services: []
    },
    isLoading,
    isRefreshing,
    error,
    lastUpdated,
    sseConnected,
    refresh: () => loadData(true)
  };
}
