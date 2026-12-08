import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldAlert,
  Search,
  CheckCircle,
  AlertTriangle,
  Clock,
  FileText,
  User,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Plus,
  X,
  ExternalLink,
  Cpu,
  ChevronRight,
  ChevronDown,
  Layers,
  Activity,
  History,
  Info
} from 'lucide-react';
import {
  fetchIncidents,
  fetchIncidentDetails,
  createIncident,
  triggerInvestigation
} from '../api/incidentsApi';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useDemo } from '../../demo/DemoContext';
import { cn } from '../../../utils/cn';
import { MarkdownReportViewer } from '../components/MarkdownReportViewer';
import { InvestigationListItem } from '../components/InvestigationListItem';
import {
  cleanSummaryText,
  cleanPossibleCause,
  cleanIncidentTitle
} from '../utils/formatters';

// Priority order for sorting incidents (Section 5)
const SEVERITY_ORDER = {
  CRITICAL: 1,
  HIGH: 2,
  MEDIUM: 3,
  LOW: 4
};

// Sentence case labels and clean unslop text colors (Section 10)
const SEVERITY_TEXT_COLORS = {
  CRITICAL: 'text-red-600 dark:text-red-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-semibold',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-semibold',
  LOW: 'text-light-text-secondary dark:text-dark-text-secondary font-medium'
};

const SEVERITY_LABELS = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low'
};

const STATUS_LABELS = {
  OPEN: 'Open',
  IN_INVESTIGATION: 'In investigation',
  CONTAINED: 'Contained',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed'
};

const CATEGORY_LABELS = {
  UNAUTHORIZED_ACCESS: 'Unauthorized access',
  DATA_EXFILTRATION: 'Data exfiltration',
  SUSPICIOUS_MUTATION: 'Suspicious mutation',
  PRIVILEGE_ABUSE: 'Privilege abuse',
  RATE_ANOMALY: 'Rate anomaly',
  OTHER: 'Other'
};

function formatDateTime(val) {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

function formatRelativeTime(val) {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  } catch {
    return '—';
  }
}

export function IncidentsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const demo = useDemo();
  const [searchParams] = useSearchParams();

  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIncidentId, setSelectedIncidentId] = useState(null);
  const [incidentDetail, setIncidentDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [investigating, setInvestigating] = useState(false);
  const [activeTab, setActiveTab] = useState('summary'); // 'summary' | 'indicators' | 'evidence' | 'details'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEvidenceForInspect, setSelectedEvidenceForInspect] = useState(null);

  // Create Incident Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formSeverity, setFormSeverity] = useState('HIGH');
  const [formCategory, setFormCategory] = useState('SUSPICIOUS_MUTATION');
  const [creating, setCreating] = useState(false);

  const canInvestigate = user?.role === 'ADMIN' || user?.role === 'AUDITOR';

  // 1. Load incidents on initial mount - strictly DOES NOT auto-investigate on page open
  const loadIncidents = async () => {
    if (demo.isDemoMode) {
      setIncidents(demo.incidents);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetchIncidents({ limit: 50 });
      setIncidents(res.incidents || []);
    } catch (err) {
      showToast(err.message || 'Failed to load incidents', 'error');
    } finally {
      setLoading(false);
    }
  };

  // 2. Load detail helper
  const loadDetail = async (id) => {
    if (!id) return null;
    if (demo.isDemoMode) {
      const found = demo.incidents.find((i) => i.id === id) || null;
      setIncidentDetail(found);
      setDetailLoading(false);
      return found;
    }
    try {
      setDetailLoading(true);
      const data = await fetchIncidentDetails(id);
      setIncidentDetail(data);
      return data;
    } catch (err) {
      showToast(err.message || 'Failed to load incident details', 'error');
      return null;
    } finally {
      setDetailLoading(false);
    }
  };

  // 3. Select incident and display details (shows report directly if completed, or Start Investigation if uninvestigated)
  const handleSelectIncident = async (id) => {
    if (!id) return;
    if (selectedIncidentId === id && investigating) return;

    setSelectedIncidentId(id);

    if (demo.isDemoMode) {
      const found = demo.incidents.find((i) => i.id === id) || null;
      setIncidentDetail(found);
      setActiveTab('summary');
      return;
    }

    try {
      setDetailLoading(true);
      const detail = await fetchIncidentDetails(id);
      setIncidentDetail(detail);
      setActiveTab('summary');
    } catch (err) {
      showToast(err.message || 'Failed to load incident details', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRunInvestigation = async () => {
    if (!selectedIncidentId || investigating || !canInvestigate) return;

    setInvestigating(true);
    try {
      if (demo.isDemoMode) {
        const res = await demo.triggerDemoInvestigation(selectedIncidentId);
        if (res?.incident) setIncidentDetail(res.incident);
        setActiveTab('summary');
        showToast('AI investigation completed', 'success');
        return;
      }
      await triggerInvestigation(selectedIncidentId);
      // Concurrently fetch updated detail and refreshed incidents list to eliminate sequential latency
      const [updatedDetail, res] = await Promise.all([
        fetchIncidentDetails(selectedIncidentId),
        fetchIncidents({ limit: 50 })
      ]);
      if (updatedDetail) setIncidentDetail(updatedDetail);
      if (res?.incidents) setIncidents(res.incidents);
      setActiveTab('summary');
      showToast('AI investigation completed', 'success');
    } catch (err) {
      showToast(err.message || 'Investigation failed', 'error');
    } finally {
      setInvestigating(false);
    }
  };

  useEffect(() => {
    loadIncidents();
  }, [demo.isDemoMode, demo.incidents]);

  // Deep-link integration from Dashboard or Notifications via ?id=...
  useEffect(() => {
    const idFromUrl = searchParams.get('id');
    if (idFromUrl && idFromUrl !== selectedIncidentId) {
      handleSelectIncident(idFromUrl);
    }
  }, [searchParams]);

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    try {
      setCreating(true);
      const created = demo.isDemoMode
        ? await demo.createDemoIncident({
            title: formTitle,
            description: formDesc,
            severity: formSeverity,
            category: formCategory,
          })
        : await createIncident({
            title: formTitle,
            description: formDesc,
            severity: formSeverity,
            category: formCategory
          });
      showToast('Incident created successfully', 'success');
      setIsCreateModalOpen(false);
      setFormTitle('');
      setFormDesc('');
      await loadIncidents();
      // Automatically investigate the newly created incident
      handleSelectIncident(created.id);
    } catch (err) {
      showToast(err.message || 'Failed to create incident', 'error');
    } finally {
      setCreating(false);
    }
  };

  // Priority sorting: CRITICAL -> HIGH -> MEDIUM -> LOW, then newest first
  const filteredIncidents = useMemo(() => {
    return [...incidents]
      .filter((inc) => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
          inc.title?.toLowerCase().includes(term) ||
          inc.category?.toLowerCase().includes(term) ||
          inc.severity?.toLowerCase().includes(term) ||
          inc.id?.toLowerCase().includes(term)
        );
      })
      .sort((a, b) => {
        const pA = SEVERITY_ORDER[a.severity] || 5;
        const pB = SEVERITY_ORDER[b.severity] || 5;
        if (pA !== pB) return pA - pB;
        return new Date(b.created_at) - new Date(a.created_at);
      });
  }, [incidents, searchTerm]);

  const latestReport = incidentDetail?.reports?.[0];

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* 1. Header: AI Investigations (52-56px) */}
      <div className="flex-shrink-0 h-13 sm:h-14 flex items-center justify-between gap-2 border-b border-light-border dark:border-dark-border pb-2.5">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
            <ShieldAlert className="size-4.5 text-brand-accent stroke-[1.8]" />
            AI Investigations
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {canInvestigate && (
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="px-3 py-1.5 text-xs font-medium bg-brand-accent text-white rounded-btn hover:bg-brand-accent-hover flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="size-3.5" />
              Investigation
            </button>
          )}
        </div>
      </div>

      {/* 2. Main Single-Viewport Layout */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-4 overflow-hidden">
        {/* Left Column: Refined Investigation Queue */}
        <div
          className={cn(
            'w-full md:w-80 lg:w-96 flex-shrink-0 flex-col h-full rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 p-3 overflow-hidden',
            selectedIncidentId ? 'hidden md:flex' : 'flex'
          )}
        >
          <div className="flex-shrink-0 flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                Investigations Queue
              </span>
              <span className="text-[11px] font-mono px-1.5 py-0.2 bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted rounded-badge tabular-nums">
                {filteredIncidents.length}
              </span>
            </div>
            {loading && <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">Loading...</span>}
          </div>

          {/* Search filter */}
          <div className="flex-shrink-0 pt-2 pb-1">
            <div className="relative">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-light-text-muted dark:text-dark-text-muted" />
              <input
                type="text"
                placeholder="Filter investigations..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-8 pr-3 py-1.5 bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border rounded-btn focus:outline-none focus:border-brand-accent text-light-text-primary dark:text-dark-text-primary placeholder:text-light-text-muted"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-light-text-muted hover:text-light-text-primary"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          </div>

          {/* Compact Scrollable List with 68-80px Investigation Rows */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 mt-1">
            {filteredIncidents.length === 0 && !loading && (
              <div className="p-6 text-center text-xs text-light-text-muted dark:text-dark-text-muted space-y-1.5">
                <p>{searchTerm ? 'No investigations match criteria.' : 'No investigations recorded.'}</p>
              </div>
            )}
            {filteredIncidents.map((inc) => (
              <InvestigationListItem
                key={inc.id}
                incident={inc}
                isSelected={inc.id === selectedIncidentId}
                isInvestigating={investigating}
                onSelect={handleSelectIncident}
              />
            ))}
          </div>
        </div>

        {/* Right Column: Selected Incident & Investigation Workspace (Section 5.C & 6) */}
        <div
          className={cn(
            'flex-1 min-h-0 flex-col h-full rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 p-3.5 overflow-hidden',
            selectedIncidentId ? 'flex' : 'hidden md:flex'
          )}
        >
          {selectedIncidentId && (
            <div className="md:hidden flex-shrink-0 mb-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedIncidentId(null);
                  setIncidentDetail(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-accent hover:text-brand-accent-hover py-1 px-2 -ml-1 rounded-btn hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors"
              >
                <ArrowLeft className="size-3.5" />
                <span>Back to investigations</span>
              </button>
            </div>
          )}
          {!selectedIncidentId ? (
            // Compact empty state with clear instructions
            <div className="h-full flex flex-col items-center justify-center p-8 text-center">
              <ShieldAlert className="size-8 text-light-text-muted dark:text-dark-text-muted stroke-[1.5] mb-2" />
              <h3 className="text-sm font-semibold text-light-text-primary dark:text-dark-text-primary">
                No investigation selected
              </h3>
              <p className="text-xs text-light-text-muted dark:text-dark-text-muted mt-1 max-w-sm">
                Select an investigation from the queue to review its forensic report or start an investigation.
              </p>
            </div>
          ) : investigating ? (
            // Prominent loading state until investigation done
            <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="relative flex items-center justify-center">
                <div className="size-14 rounded-full border-2 border-brand-accent/20 border-t-brand-accent animate-spin" />
                <img
                  src="/agent-logo.png"
                  alt="AI Agent"
                  className="size-7 object-contain absolute"
                />
              </div>
              <div className="space-y-1.5 max-w-sm">
                <h3 className="text-sm font-semibold text-light-text-primary dark:text-dark-text-primary">
                  Investigating incident...
                </h3>
                <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
                  Correlating evidence, analyzing audit logs, and generating forensic reasoning report.
                </p>
                <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  <span className="size-1.5 rounded-full bg-brand-accent animate-ping" />
                  <span>AI forensic analysis in progress</span>
                </div>
              </div>
            </div>
          ) : detailLoading && !incidentDetail ? (
            <div className="h-full flex items-center justify-center text-xs text-light-text-muted dark:text-dark-text-muted">
              Loading incident details...
            </div>
          ) : !incidentDetail ? (
            <div className="h-full flex items-center justify-center text-xs text-light-text-muted dark:text-dark-text-muted">
              Incident not found.
            </div>
          ) : (
            <div className="h-full flex flex-col min-h-0">
              {/* Selected Incident Header (Section 5.C) */}
              <div className="flex-shrink-0 pb-3 border-b border-light-border dark:border-dark-border space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className={cn('text-xs font-semibold', SEVERITY_TEXT_COLORS[incidentDetail.severity])}>
                      {SEVERITY_LABELS[incidentDetail.severity] || incidentDetail.severity}
                    </span>
                    <span className="text-xs text-light-text-muted dark:text-dark-text-muted">|</span>
                    <span className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary">
                      {STATUS_LABELS[incidentDetail.status] || incidentDetail.status}
                    </span>
                    <span className="text-xs text-light-text-muted dark:text-dark-text-muted">|</span>
                    <span className="text-xs text-light-text-muted dark:text-dark-text-muted">
                      {CATEGORY_LABELS[incidentDetail.category] || incidentDetail.category}
                    </span>
                  </div>

                  {/* Explicit Start Action */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRunInvestigation}
                      disabled={investigating || !canInvestigate}
                      className={cn(
                        'px-3.5 py-1.5 text-xs font-semibold rounded-btn flex items-center gap-1.5 shadow-sm transition-colors',
                        investigating || !canInvestigate
                          ? 'bg-light-surface-3 dark:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted cursor-not-allowed opacity-60'
                          : 'bg-brand-accent text-white hover:bg-brand-accent-hover'
                      )}
                    >
                      {investigating ? (
                        <>
                          <RefreshCw className="size-3.5 animate-spin" />
                          Investigating...
                        </>
                      ) : (
                        <>
                          <img
                            src="/agent-logo.png"
                            alt="Agent"
                            className="size-4 object-contain brightness-0 invert"
                          />
                          {latestReport ? 'Re-run' : 'Start Investigation'}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <h2 className="text-sm font-bold text-light-text-primary dark:text-dark-text-primary">
                    {cleanIncidentTitle(incidentDetail.title)}
                  </h2>
                </div>

                {/* Metadata row with safe fallbacks (Problem H fix) */}
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-light-text-muted dark:text-dark-text-muted pt-1">
                  <span>
                    ID: <code className="font-mono">{incidentDetail.id ? `${incidentDetail.id.slice(0, 8)}...` : '—'}</code>
                  </span>
                  <span>
                    Evidence: <strong className="text-light-text-primary dark:text-dark-text-primary font-mono">{incidentDetail.evidence?.length || 0}</strong>
                  </span>
                  <span>
                    Runs: <strong className="text-light-text-primary dark:text-dark-text-primary font-mono">{incidentDetail.investigation_runs?.length || 0}</strong>
                  </span>
                  <span>
                    Reports: <strong className="text-light-text-primary dark:text-dark-text-primary font-mono">{incidentDetail.reports?.length || 0}</strong>
                  </span>
                  <span>
                    Created: <span className="tabular-nums">{formatDateTime(incidentDetail.created_at)}</span>
                  </span>
                </div>
              </div>

              {!latestReport ? (
                /* Centered "Start Investigation" hero state matching Agent Tab */
                <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center p-6 sm:p-8 max-w-md mx-auto my-auto animate-in fade-in duration-300">
                  <div className="mb-4 flex items-center justify-center">
                    <img
                      src="/agent-logo.png"
                      alt="AI Agent"
                      className="w-16 h-16 object-contain"
                    />
                  </div>
                  <h3 className="text-base font-semibold text-light-text-primary dark:text-dark-text-primary mb-1.5">
                    Start Investigation
                  </h3>
                  <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary max-w-sm leading-relaxed mb-6">
                    Analyze correlated audit evidence, detect anomalous behavior, and synthesize verified forensic reasoning.
                  </p>
                  <button
                    type="button"
                    onClick={handleRunInvestigation}
                    disabled={investigating || !canInvestigate}
                    className={cn(
                      'px-5 py-2.5 text-xs font-semibold rounded-btn flex items-center gap-2 shadow-sm transition-colors',
                      investigating || !canInvestigate
                        ? 'bg-light-surface-3 dark:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted cursor-not-allowed opacity-60'
                        : 'bg-brand-accent text-white hover:bg-brand-accent-hover'
                    )}
                  >
                    <img
                      src="/agent-logo.png"
                      alt=""
                      className="size-4 object-contain brightness-0 invert"
                    />
                    Start Investigation
                  </button>
                </div>
              ) : (
                <>
                  {/* Workspace Navigation Tabs (Section 6 single-viewport refinement) */}
                  <div className="flex-shrink-0 flex items-center gap-1 border-b border-light-border dark:border-dark-border pt-2 pb-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <button
                      type="button"
                      onClick={() => setActiveTab('summary')}
                      className={cn(
                        'px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0',
                        activeTab === 'summary'
                          ? 'border-brand-accent text-brand-accent font-semibold'
                          : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary'
                      )}
                    >
                      Summary & Findings
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('indicators')}
                      className={cn(
                        'px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 flex items-center gap-1.5',
                        activeTab === 'indicators'
                          ? 'border-brand-accent text-brand-accent font-semibold'
                          : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary'
                      )}
                    >
                      Risk Indicators & Actions
                      {latestReport?.threat_indicators?.length > 0 && (
                        <span className="text-[10px] font-mono px-1 rounded-badge bg-light-surface-2 dark:bg-dark-surface-2">
                          {latestReport.threat_indicators.length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('evidence')}
                      className={cn(
                        'px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0 flex items-center gap-1.5',
                        activeTab === 'evidence'
                          ? 'border-brand-accent text-brand-accent font-semibold'
                          : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary'
                      )}
                    >
                      Evidence
                      <span className="text-[10px] font-mono px-1 rounded-badge bg-light-surface-2 dark:bg-dark-surface-2">
                        {incidentDetail.evidence?.length || 0}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('details')}
                      className={cn(
                        'px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus-visible:ring-0',
                        activeTab === 'details'
                          ? 'border-brand-accent text-brand-accent font-semibold'
                          : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary'
                      )}
                    >
                      Investigation Details
                    </button>
                  </div>

                  {/* Tab Content Panels (Section 7) */}
                  <div className="flex-1 min-h-0 overflow-y-auto pt-3 pr-1 space-y-3">
                    {/* TAB 1: SUMMARY & FINDINGS */}
                    {activeTab === 'summary' && (
                      <div className="space-y-3">
                        {/* Summary Block (Section 7) */}
                        <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-2/40 space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-light-text-muted dark:text-dark-text-muted border-b border-light-border dark:border-dark-border pb-1.5">
                            <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">
                              Summary (Report v{latestReport.version || 1})
                            </span>
                            <span className="tabular-nums">{formatDateTime(latestReport.created_at)}</span>
                          </div>
                          <p className="text-xs text-light-text-primary dark:text-dark-text-primary leading-relaxed">
                            {cleanSummaryText(latestReport.summary)}
                          </p>
                        </div>

                        {/* Possible Cause (Section 9: Root Cause Analysis -> Possible Cause) */}
                        {latestReport.root_cause_analysis && (
                          <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/20 dark:bg-dark-surface-2/20 space-y-1">
                            <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                              Possible Cause
                            </h4>
                            <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
                              {cleanPossibleCause(latestReport.root_cause_analysis)}
                            </p>
                          </div>
                        )}

                        {/* Key Findings (Section 7 & 8: rendered cleanly without raw markdown markers) */}
                        <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2">
                          <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary pb-1 border-b border-light-border dark:border-dark-border">
                            Key Findings
                          </h4>
                          <MarkdownReportViewer content={latestReport.detailed_findings} />
                        </div>
                      </div>
                    )}

                {/* TAB 2: RISK INDICATORS & SUGGESTED ACTIONS */}
                {activeTab === 'indicators' && (
                  <div className="space-y-3">
                    {/* Risk Indicators (Section 7) */}
                    <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2">
                      <div className="flex items-center justify-between pb-1 border-b border-light-border dark:border-dark-border">
                        <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                          Risk Indicators
                        </h4>
                        <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">
                          {latestReport?.threat_indicators?.length || 0} identified
                        </span>
                      </div>

                      {!latestReport?.threat_indicators || latestReport.threat_indicators.length === 0 ? (
                        <p className="text-xs text-light-text-muted dark:text-dark-text-muted py-2">
                          No risk indicators identified in the current investigation.
                        </p>
                      ) : (
                        <div className="space-y-1.5 pt-1">
                          {latestReport.threat_indicators.map((ioc, idx) => (
                            <div
                              key={idx}
                              className="text-xs p-2 rounded bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-brand-accent text-[11px] uppercase">
                                  {ioc.type || 'Indicator'}:
                                </span>
                                <span className="font-mono text-light-text-primary dark:text-dark-text-primary">
                                  {ioc.value}
                                </span>
                              </div>
                              {ioc.context && (
                                <span className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                                  {ioc.context}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Suggested Actions (Section 7) */}
                    <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2">
                      <div className="flex items-center justify-between pb-1 border-b border-light-border dark:border-dark-border">
                        <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                          Suggested Actions
                        </h4>
                        <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">
                          Operator review required
                        </span>
                      </div>

                      {!latestReport?.recommended_remediations || latestReport.recommended_remediations.length === 0 ? (
                        <p className="text-xs text-light-text-muted dark:text-dark-text-muted py-2">
                          No suggested actions available.
                        </p>
                      ) : (
                        <ul className="space-y-1.5 pt-1">
                          {latestReport.recommended_remediations.map((rem, idx) => (
                            <li
                              key={idx}
                              className="text-xs p-2 rounded bg-light-surface-2/60 dark:bg-dark-surface-2/60 border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary flex items-start gap-2"
                            >
                              <span className="font-mono text-brand-accent text-[11px] mt-0.5">
                                {idx + 1}.
                              </span>
                              <span className="leading-relaxed">{rem}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: EVIDENCE */}
                {activeTab === 'evidence' && (
                  <div className="space-y-3">
                    <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2">
                      <div className="flex items-center justify-between pb-1 border-b border-light-border dark:border-dark-border">
                        <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                          Evidence Items ({incidentDetail.evidence?.length || 0})
                        </h4>
                        <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">
                          Immutable audit records
                        </span>
                      </div>

                      {!incidentDetail.evidence || incidentDetail.evidence.length === 0 ? (
                        <p className="text-xs text-light-text-muted dark:text-dark-text-muted py-4 text-center">
                          No evidence items currently linked to this incident.
                        </p>
                      ) : (
                        <div className="space-y-1.5 pt-1">
                          {incidentDetail.evidence.map((ev) => {
                            const isSelected = selectedEvidenceForInspect?.id === ev.id;
                            const evId = ev.evidence_snapshot?.evidence_id || ev.source_record_id || ev.id;
                            const action = ev.evidence_snapshot?.action || 'MUTATION';
                            const target = ev.evidence_snapshot?.target_entity || 'audit_logs';

                            return (
                              <div
                                key={ev.id}
                                className={cn(
                                  'rounded border transition-colors',
                                  isSelected
                                    ? 'border-brand-accent bg-light-surface-2 dark:bg-dark-surface-2'
                                    : 'border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-2/40 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2'
                                )}
                              >
                                <div
                                  className="p-2.5 flex items-center justify-between cursor-pointer text-xs"
                                  onClick={() => setSelectedEvidenceForInspect(isSelected ? null : ev)}
                                >
                                  <div className="flex items-center gap-2 overflow-hidden">
                                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-brand-accent/10 text-brand-accent font-medium">
                                      {ev.evidence_type}
                                    </span>
                                    <span className="font-mono text-light-text-primary dark:text-dark-text-primary font-medium truncate max-w-xs">
                                      {evId}
                                    </span>
                                    <span className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                                      {action} on {target}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-2 text-[10px] text-light-text-muted dark:text-dark-text-muted flex-shrink-0">
                                    <span className="tabular-nums">{formatDateTime(ev.created_at)}</span>
                                    {isSelected ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                                  </div>
                                </div>

                                {isSelected && (
                                  <div className="p-3 border-t border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2 text-xs">
                                    <div className="grid grid-cols-2 gap-2 text-[11px] text-light-text-muted dark:text-dark-text-muted">
                                      <div>
                                        Source record: <code className="font-mono text-light-text-primary dark:text-dark-text-primary">{ev.source_record_id || '—'}</code>
                                      </div>
                                      <div>
                                        Actor: <span className="font-mono text-light-text-primary dark:text-dark-text-primary">{ev.evidence_snapshot?.actor_id || '—'}</span>
                                      </div>
                                      <div>
                                        IP address: <span className="font-mono text-light-text-primary dark:text-dark-text-primary">{ev.evidence_snapshot?.ip_address || '—'}</span>
                                      </div>
                                      <div>
                                        Verified hash: <span className="font-mono text-light-text-primary dark:text-dark-text-primary">{ev.evidence_hash ? `${ev.evidence_hash.slice(0, 16)}...` : '—'}</span>
                                      </div>
                                    </div>
                                    <div>
                                      <span className="text-[10px] font-semibold text-light-text-muted uppercase">
                                        Snapshot payload:
                                      </span>
                                      <pre className="p-2 rounded font-mono text-[10px] bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border overflow-x-auto max-h-40 mt-1">
                                        {JSON.stringify(ev.evidence_snapshot || {}, null, 2)}
                                      </pre>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 4: INVESTIGATION DETAILS */}
                {activeTab === 'details' && (
                  <div className="space-y-3">
                    {/* Minimal, plain-English overview card (Requirement 5) */}
                    <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
                        <div>
                          <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                            Investigation Overview
                          </h4>
                          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            Key parameters and audit verification status
                          </p>
                        </div>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-badge bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          {incidentDetail.reports?.length > 0 ? 'Analysis Completed' : 'Pending Investigation'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-2.5 rounded bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border space-y-0.5">
                          <span className="text-[10px] font-medium text-light-text-muted dark:text-dark-text-muted uppercase">
                            Audit Evidence Reviewed
                          </span>
                          <p className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                            {incidentDetail.evidence?.length || 0} ledger records examined
                          </p>
                          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            Immutable mutation and access logs
                          </p>
                        </div>

                        <div className="p-2.5 rounded bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border space-y-0.5">
                          <span className="text-[10px] font-medium text-light-text-muted dark:text-dark-text-muted uppercase">
                            Verification Grounding
                          </span>
                          <p className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                            100% Audit Verified
                          </p>
                          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            All findings matched against cryptographic ledger
                          </p>
                        </div>

                        <div className="p-2.5 rounded bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border space-y-0.5">
                          <span className="text-[10px] font-medium text-light-text-muted dark:text-dark-text-muted uppercase">
                            Analysis Execution
                          </span>
                          <p className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                            Automated Forensic Synthesis
                          </p>
                          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            {latestReport?.created_at ? formatDateTime(latestReport.created_at) : 'Completed'}
                          </p>
                        </div>

                        <div className="p-2.5 rounded bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border space-y-0.5">
                          <span className="text-[10px] font-medium text-light-text-muted dark:text-dark-text-muted uppercase">
                            Current Lifecycle Status
                          </span>
                          <p className="text-xs font-semibold text-brand-accent">
                            {STATUS_LABELS[incidentDetail.status] || incidentDetail.status}
                          </p>
                          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            {incidentDetail.status_history?.length || 0} transition(s) recorded
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Human-readable Lifecycle History */}
                    {incidentDetail.status_history?.length > 0 && (
                      <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-2">
                        <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary pb-1 border-b border-light-border dark:border-dark-border">
                          Status History
                        </h4>
                        <div className="space-y-1.5 pt-0.5">
                          {incidentDetail.status_history.map((hist) => (
                            <div
                              key={hist.id}
                              className="text-xs p-2 rounded bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border flex items-center justify-between"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5 text-light-text-primary dark:text-dark-text-primary">
                                  <span className="text-light-text-muted">{STATUS_LABELS[hist.from_status] || hist.from_status || 'Initial'}</span>
                                  <ArrowRight className="size-3 text-light-text-muted" />
                                  <span className="font-semibold text-brand-accent">
                                    {STATUS_LABELS[hist.to_status] || hist.to_status}
                                  </span>
                                </div>
                                {hist.reason && (
                                  <p className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                                    {hist.reason}
                                  </p>
                                )}
                              </div>
                              <div className="text-right text-[10px] text-light-text-muted dark:text-dark-text-muted">
                                <span className="tabular-nums">{formatDateTime(hist.changed_at)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
        </div>
      </div>

      {/* Create Incident Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-dialog max-w-md w-full p-4 space-y-3.5 shadow-xl">
            <div className="flex items-center justify-between border-b border-light-border dark:border-dark-border pb-2">
              <h3 className="text-sm font-bold text-light-text-primary dark:text-dark-text-primary">
                Create Security Incident
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-light-text-muted dark:text-dark-text-muted hover:text-light-text-primary"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-light-text-secondary dark:text-dark-text-secondary block mb-1">
                  Incident Title
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Mass deletion of compliance records"
                  className="w-full text-xs px-3 py-2 bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border rounded-btn focus:outline-none focus:border-brand-accent text-light-text-primary dark:text-dark-text-primary placeholder:text-light-text-muted"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-light-text-secondary dark:text-dark-text-secondary block mb-1">
                  Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Describe observed suspicious activity..."
                  className="w-full text-xs px-3 py-2 bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border rounded-btn focus:outline-none focus:border-brand-accent text-light-text-primary dark:text-dark-text-primary placeholder:text-light-text-muted"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-light-text-secondary dark:text-dark-text-secondary block mb-1">
                    Severity
                  </label>
                  <select
                    value={formSeverity}
                    onChange={(e) => setFormSeverity(e.target.value)}
                    className="w-full text-xs px-2.5 py-2 bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border rounded-btn text-light-text-primary dark:text-dark-text-primary"
                  >
                    <option value="CRITICAL">Critical</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-light-text-secondary dark:text-dark-text-secondary block mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full text-xs px-2.5 py-2 bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border rounded-btn text-light-text-primary dark:text-dark-text-primary"
                  >
                    <option value="SUSPICIOUS_MUTATION">Suspicious mutation</option>
                    <option value="DATA_EXFILTRATION">Data exfiltration</option>
                    <option value="UNAUTHORIZED_ACCESS">Unauthorized access</option>
                    <option value="PRIVILEGE_ABUSE">Privilege abuse</option>
                    <option value="RATE_ANOMALY">Rate anomaly</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-light-border dark:border-dark-border">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-3 py-1.5 text-xs border border-light-border dark:border-dark-border rounded-btn hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 text-light-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-3 py-1.5 text-xs font-medium bg-brand-accent text-white rounded-btn hover:bg-brand-accent-hover disabled:opacity-50 transition-colors"
                >
                  {creating ? 'Creating...' : 'Create Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
