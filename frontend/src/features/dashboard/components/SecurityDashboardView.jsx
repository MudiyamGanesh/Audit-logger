import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, RefreshCw, ArrowRight } from 'lucide-react';
import { useToast } from '../../../context/ToastContext';
import { fetchDashboardSummary, fetchRecentSecurityActivity, fetchAnomalies } from '../api/dashboardApi';
import { fetchIncidents, triggerInvestigation, escalateAnomaly } from '../../incidents/api/incidentsApi';
import { SecurityMetricsGrid } from './SecurityMetricsGrid';
import { SecurityQuickActions } from './SecurityQuickActions';
import { RecentIncidentsTable } from './RecentIncidentsTable';
import { RecentSecurityActivityList } from './RecentSecurityActivityList';

export function SecurityDashboardView() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [metrics, setMetrics] = useState({
    totalIncidents: 0,
    openIncidents: 0,
    criticalIncidents: 0,
    activeInvestigations: 0
  });
  const [recentIncidents, setRecentIncidents] = useState([]);
  const [securityActivity, setSecurityActivity] = useState([]);
  const [anomalies, setAnomalies] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isInvestigating, setIsInvestigating] = useState(false);
  const [isEscalating, setIsEscalating] = useState(false);
  const [error, setError] = useState(null);

  const loadDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    else setIsRefreshing(true);
    setError(null);

    try {
      const [summaryRes, incidentsRes, activityRes, anomaliesRes] = await Promise.all([
        fetchDashboardSummary(),
        fetchIncidents({ limit: 5 }),
        fetchRecentSecurityActivity(10),
        fetchAnomalies({ limit: 10 })
      ]);

      setMetrics(summaryRes || {
        totalIncidents: 0,
        openIncidents: 0,
        criticalIncidents: 0,
        activeInvestigations: 0
      });
      setRecentIncidents(incidentsRes?.incidents || incidentsRes || []);
      setSecurityActivity(activityRes || []);
      setAnomalies(anomaliesRes || []);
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

  // Quick Action: Investigate incident
  const handleInvestigate = async (incidentId) => {
    if (!incidentId || isInvestigating) return;
    try {
      setIsInvestigating(true);
      showToast('Launching LangGraph AI investigation workflow...', 'info');
      await triggerInvestigation(incidentId);
      showToast('AI investigation completed successfully', 'success');
      await loadDashboardData(true);
    } catch (err) {
      showToast(err.message || 'Failed to execute AI investigation', 'error');
    } finally {
      setIsInvestigating(false);
    }
  };

  // Quick Action: Escalate anomaly
  const handleEscalate = async (anomalyId) => {
    if (!anomalyId || isEscalating) return;
    try {
      setIsEscalating(true);
      showToast('Escalating anomaly to security incident...', 'info');
      await escalateAnomaly(anomalyId);
      showToast('Anomaly escalated to incident successfully', 'success');
      await loadDashboardData(true);
    } catch (err) {
      showToast(err.message || 'Failed to escalate anomaly', 'error');
    } finally {
      setIsEscalating(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Header with operational context and actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-light-border dark:border-dark-border pb-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-brand-accent" />
            <span>Security Operations Dashboard</span>
          </h1>
          <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
            Authoritative situational awareness across security incidents, AI investigations, and active anomalies
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => loadDashboardData(true)}
            disabled={isLoading || isRefreshing}
            className="px-2.5 py-1.5 text-xs font-medium border border-light-border dark:border-dark-border rounded-btn hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${(isLoading || isRefreshing) ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => navigate('/incidents')}
            className="px-3 py-1.5 text-xs font-semibold bg-brand-accent text-white rounded-btn hover:bg-brand-accent-hover flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <span>Incident Console</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Four Essential Metrics (Section 3.A) */}
      <SecurityMetricsGrid
        metrics={metrics}
        isLoading={isLoading}
        error={error}
      />

      {/* 3. Quick Actions (Section 3.D) */}
      <SecurityQuickActions
        incidents={recentIncidents}
        anomalies={anomalies}
        onInvestigate={handleInvestigate}
        onEscalate={handleEscalate}
        isInvestigating={isInvestigating}
        isEscalating={isEscalating}
      />

      {/* 4. Balanced Two-Column Section: Recent Incidents & Recent Security Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
        {/* Left: Recent Incidents (Section 3.C) */}
        <div>
          <RecentIncidentsTable
            incidents={recentIncidents}
            isLoading={isLoading}
            onInvestigate={handleInvestigate}
          />
        </div>

        {/* Right: Recent Security Activity (Section 3.B) */}
        <div>
          <RecentSecurityActivityList
            activity={securityActivity}
            isLoading={isLoading}
          />
        </div>
      </div>
    </div>
  );
}
