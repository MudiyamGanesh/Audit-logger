import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, RefreshCw, ArrowRight, Activity } from 'lucide-react';
import { useToast } from '../../../context/ToastContext';
import { fetchDashboardSummary, fetchAnomalies } from '../api/dashboardApi';
import { fetchIncidents } from '../../incidents/api/incidentsApi';
import { SecurityMetricsGrid } from './SecurityMetricsGrid';
import { PriorityIncidentsCard } from './PriorityIncidentsCard';
import { AlertDistributionCard } from './AlertDistributionCard';
import { InvestigationStatusCard } from './InvestigationStatusCard';

export function SecurityDashboardView() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [rawMetrics, setRawMetrics] = useState({
    totalIncidents: 0,
    openIncidents: 0,
    criticalIncidents: 0,
    activeInvestigations: 0
  });
  const [incidents, setIncidents] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    else setIsRefreshing(true);
    setError(null);

    try {
      const [summaryRes, incidentsRes, anomaliesRes] = await Promise.all([
        fetchDashboardSummary(),
        fetchIncidents({ limit: 20 }),
        fetchAnomalies({ limit: 50 })
      ]);

      setRawMetrics(summaryRes || {
        totalIncidents: 0,
        openIncidents: 0,
        criticalIncidents: 0,
        activeInvestigations: 0
      });
      setIncidents(incidentsRes?.incidents || incidentsRes || []);
      setAnomalies(anomaliesRes || []);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message || 'Failed to load security dashboard data');
      showToast(err.message || 'Failed to load dashboard data', 'error');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Derived metrics
  const unreviewedAlertsCount = useMemo(() => {
    return anomalies.filter((a) => a.status === 'DETECTED').length;
  }, [anomalies]);

  const dashboardMetrics = useMemo(() => ({
    openIncidents: rawMetrics.openIncidents,
    criticalIncidents: rawMetrics.criticalIncidents,
    activeInvestigations: rawMetrics.activeInvestigations,
    unreviewedAlerts: unreviewedAlertsCount,
  }), [rawMetrics, unreviewedAlertsCount]);

  // Format freshness time in tabular format
  const formattedFreshness = useMemo(() => {
    if (!lastUpdated) return 'Syncing...';
    return lastUpdated.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }, [lastUpdated]);

  return (
    <div className="space-y-4">
      {/* 1. Header: Height 52-56px, Security overview, data freshness, Refresh & Incident Console */}
      <header className="h-[52px] sm:h-14 flex items-center justify-between border-b border-light-border dark:border-dark-border px-0 pb-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-5 h-5 text-brand-accent shrink-0" strokeWidth={1.5} />
            <h1 className="text-base sm:text-lg font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary truncate">
              Security overview
            </h1>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-badge bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="tabular-nums">Updated {formattedFreshness}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => loadDashboardData(true)}
            disabled={isLoading || isRefreshing}
            aria-label="Refresh dashboard data"
            className="px-2.5 py-1.5 text-xs font-medium border border-light-border dark:border-dark-border rounded-btn bg-light-surface-1 dark:bg-dark-surface-1 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            <span className="hidden xs:inline">Refresh</span>
          </button>

          <button
            onClick={() => navigate('/incidents')}
            className="px-3 py-1.5 text-xs font-semibold bg-brand-accent text-white rounded-btn hover:bg-brand-accent-hover flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <span>Incident Console</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* 2. Four Operational Metrics */}
      <section aria-label="Security Metrics Summary">
        <SecurityMetricsGrid
          metrics={dashboardMetrics}
          isLoading={isLoading}
          error={error}
        />
      </section>

      {/* 3. Main Content: 60% Left Column (Priority Incidents) + 40% Right Column (Alerts & Investigations) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Column (60% / 7 cols): Exactly Three Priority Incidents */}
        <div className="lg:col-span-7 flex flex-col">
          <PriorityIncidentsCard
            incidents={incidents}
            isLoading={isLoading}
          />
        </div>

        {/* Right Column (40% / 5 cols): Alert Severity Distribution & Active Investigation Status */}
        <div className="lg:col-span-5 flex flex-col gap-4 justify-between">
          <AlertDistributionCard
            anomalies={anomalies}
            isLoading={isLoading}
          />

          <InvestigationStatusCard
            activeCount={rawMetrics.activeInvestigations}
            isLoading={isLoading}
          />
        </div>
      </section>
    </div>
  );
}
