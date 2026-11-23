import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Cpu, Bell, ArrowUpRight, X, AlertTriangle, CheckCircle, RefreshCw } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { truncateId } from '../../../utils/formatters';

export function SecurityQuickActions({
  incidents = [],
  anomalies = [],
  onInvestigate,
  onEscalate,
  isInvestigating = false,
  isEscalating = false
}) {
  const navigate = useNavigate();

  const [isInvestigateModalOpen, setIsInvestigateModalOpen] = useState(false);
  const [isAlertsModalOpen, setIsAlertsModalOpen] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState('');
  const [selectedAnomalyId, setSelectedAnomalyId] = useState('');

  // Eligible incidents for investigation: status is OPEN or IN_INVESTIGATION
  const eligibleIncidents = incidents.filter((i) => ['OPEN', 'IN_INVESTIGATION'].includes(i.status));

  // Eligible anomalies for escalation: status === 'DETECTED' (prevent duplicate escalation)
  const eligibleAnomalies = anomalies.filter((a) => a.status === 'DETECTED');

  const handleRunInvestigation = () => {
    if (!selectedIncidentId || !onInvestigate) return;
    onInvestigate(selectedIncidentId);
    setIsInvestigateModalOpen(false);
  };

  const handleEscalateAnomaly = () => {
    if (!selectedAnomalyId || !onEscalate) return;
    onEscalate(selectedAnomalyId);
    setIsAlertsModalOpen(false);
  };

  return (
    <>
      <Card className="shadow-sm border-light-border dark:border-dark-border">
        <CardHeader className="pb-2.5 border-b border-light-border dark:border-dark-border">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-light-text-primary dark:text-dark-text-primary">
            Quick Actions
          </CardTitle>
        </CardHeader>

        <CardContent className="pt-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {/* 1. View All Incidents */}
            <button
              onClick={() => navigate('/incidents')}
              className="p-3 text-left rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/50 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors flex items-start gap-2.5"
            >
              <div className="p-1.5 rounded-btn bg-dark-accent-subtle/50 text-brand-accent">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary block truncate">
                  View all incidents
                </span>
                <span className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary block">
                  Open triage console
                </span>
              </div>
            </button>

            {/* 2. Investigate an Incident */}
            <button
              onClick={() => {
                if (eligibleIncidents.length > 0) {
                  setSelectedIncidentId(eligibleIncidents[0].id);
                }
                setIsInvestigateModalOpen(true);
              }}
              disabled={isInvestigating}
              className="p-3 text-left rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/50 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors flex items-start gap-2.5 disabled:opacity-50"
            >
              <div className="p-1.5 rounded-btn bg-brand-midnight text-brand-accent border border-dark-border">
                <Cpu className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary block truncate">
                  Investigate incident
                </span>
                <span className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary block">
                  Run LangGraph AI
                </span>
              </div>
            </button>

            {/* 3. Review Detection Alerts */}
            <button
              onClick={() => setIsAlertsModalOpen(true)}
              className="p-3 text-left rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/50 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors flex items-start gap-2.5"
            >
              <div className="p-1.5 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary border border-light-border dark:border-dark-border">
                <Bell className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary block truncate">
                  Review detection alerts
                </span>
                <span className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary block">
                  {anomalies.length} ML outlier{anomalies.length === 1 ? '' : 's'}
                </span>
              </div>
            </button>

            {/* 4. Escalate Anomaly into Incident */}
            <button
              onClick={() => {
                if (eligibleAnomalies.length > 0) {
                  setSelectedAnomalyId(eligibleAnomalies[0].id);
                }
                setIsAlertsModalOpen(true);
              }}
              disabled={isEscalating}
              className="p-3 text-left rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/50 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors flex items-start gap-2.5 disabled:opacity-50"
            >
              <div className="p-1.5 rounded-btn bg-dark-accent-subtle text-brand-accent border border-brand-accent/20">
                <ArrowUpRight className="w-4 h-4" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <span className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary block truncate">
                  Escalate anomaly
                </span>
                <span className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary block">
                  Promote to confirmed incident
                </span>
              </div>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Modal 1: Select & Investigate Incident */}
      {isInvestigateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-dialog max-w-md w-full p-4 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-light-border dark:border-dark-border pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
                <Cpu className="w-4 h-4 text-brand-accent" />
                <span>Launch AI Investigation</span>
              </h3>
              <button
                onClick={() => setIsInvestigateModalOpen(false)}
                className="text-light-text-muted dark:text-dark-text-muted hover:text-light-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {eligibleIncidents.length === 0 ? (
              <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary py-4 text-center">
                No open incidents available to investigate.
              </p>
            ) : (
              <div className="space-y-3">
                <label className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary block">
                  Select Target Incident
                </label>
                <select
                  value={selectedIncidentId}
                  onChange={(e) => setSelectedIncidentId(e.target.value)}
                  className="w-full text-xs px-2.5 py-2 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border text-light-text-primary dark:text-dark-text-primary focus:outline-none focus:border-brand-accent"
                >
                  {eligibleIncidents.map((inc) => (
                    <option key={inc.id} value={inc.id}>
                      [{inc.severity}] {inc.title} ({truncateId(inc.id)})
                    </option>
                  ))}
                </select>

                <div className="p-2.5 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 text-[11px] text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
                  Executing LangGraph investigation will correlate linked evidence and invoke Groq LLM inference to synthesize grounded forensic findings.
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-light-border dark:border-dark-border">
                  <button
                    onClick={() => setIsInvestigateModalOpen(false)}
                    className="px-3 py-1.5 text-xs rounded-btn border border-light-border dark:border-dark-border hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleRunInvestigation}
                    disabled={isInvestigating || !selectedIncidentId}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-btn bg-brand-accent text-white hover:bg-brand-accent-hover flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isInvestigating ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Investigating...</span>
                      </>
                    ) : (
                      <span>Start Investigation</span>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Review Alerts & Escalate Anomaly */}
      {isAlertsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-dialog max-w-lg w-full p-4 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-light-border dark:border-dark-border pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
                <Bell className="w-4 h-4 text-brand-accent" />
                <span>Detection Alerts & Escalation</span>
              </h3>
              <button
                onClick={() => setIsAlertsModalOpen(false)}
                className="text-light-text-muted dark:text-dark-text-muted hover:text-light-text-primary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {anomalies.length === 0 ? (
                <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary py-6 text-center">
                  No anomaly detections recorded in the system.
                </p>
              ) : (
                anomalies.map((anom) => {
                  const isEligible = anom.status === 'DETECTED';
                  return (
                    <div
                      key={anom.id}
                      className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/60 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase border rounded-badge border-brand-accent/40 bg-dark-accent-subtle/30 text-brand-accent">
                            {anom.severity || 'HIGH'}
                          </span>
                          <span className="font-mono text-[10px] text-light-text-primary dark:text-dark-text-primary">
                            Score: {Number(anom.anomaly_score).toFixed(2)}
                          </span>
                          <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">
                            Status: {anom.status}
                          </span>
                        </div>

                        {isEligible ? (
                          <button
                            onClick={() => {
                              onEscalate(anom.id);
                              setIsAlertsModalOpen(false);
                            }}
                            disabled={isEscalating}
                            className="px-2 py-1 text-[10px] font-semibold rounded-btn bg-brand-accent text-white hover:bg-brand-accent-hover disabled:opacity-50"
                          >
                            Escalate →
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted">
                            Escalated
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary font-mono flex items-center justify-between pt-1 border-t border-light-border/60 dark:border-dark-border/40">
                        <span>User: {anom.user_id ? truncateId(anom.user_id) : 'System'}</span>
                        <span>Model: {anom.model_name || 'IsolationForest'}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-light-border dark:border-dark-border">
              <button
                onClick={() => setIsAlertsModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-btn border border-light-border dark:border-dark-border hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
