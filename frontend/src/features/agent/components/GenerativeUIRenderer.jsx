import React from 'react';
import { TextMessage } from './TextMessage';
import { SummaryView } from './SummaryView';
import { DocumentListView } from './DocumentListView';
import { IncidentSummaryView } from './IncidentSummaryView';
import { EvidenceListView } from './EvidenceListView';
import { ComparisonTableView } from './ComparisonTableView';
import { EventTimelineView } from './EventTimelineView';
import { DataChartView } from './DataChartView';
import { RecommendedActionsView } from './RecommendedActionsView';
import { InlineCitation } from './InlineCitation';
import AIToolCalls from '../../../components/kokonutui/ai-tool-calls';
import {
  ChainOfThought,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
  ChainOfThoughtContent,
} from '@/components/ai-elements/chain-of-thought';
import {
  Sources,
  SourcesTrigger,
  SourcesContent,
  Source,
} from '@/components/ai-elements/sources';

import { resolveGenUiPayload } from '../utils/genUiResolver';
export { resolveGenUiPayload };

/**
 * GenerativeUIRenderer: Dynamic question-based response dispatcher
 * Adapts representation to the user's inquiry:
 * - text: conversational Markdown
 * - summary: metrics overview
 * - document_list: document records & versions
 * - incident_summary: incident triage & verified evidence
 * - evidence_list: raw audit trail records
 * - comparison: comparative table matrix
 * - timeline: chronological event progression
 * - chart: numerical trend visualization
 * - actions: prioritized next steps
 */
export function GenerativeUIRenderer({
  content,
  genUi,
  toolCalls = [],
  contextIncluded = true,
  model,
  onNavigate
}) {
  const payload = resolveGenUiPayload(content, genUi);
  const responseType = payload.type || 'text';

  const renderSpecificType = () => {
    switch (responseType) {
      case 'summary':
        return <SummaryView data={payload} onNavigate={onNavigate} />;

      case 'document_list':
        return <DocumentListView data={payload} onNavigate={onNavigate} />;

      case 'incident_summary':
        return <IncidentSummaryView data={payload} onNavigate={onNavigate} />;

      case 'evidence_list':
        return <EvidenceListView data={payload} onNavigate={onNavigate} />;

      case 'comparison':
        return <ComparisonTableView data={payload} onNavigate={onNavigate} />;

      case 'timeline':
        return <EventTimelineView data={payload} onNavigate={onNavigate} />;

      case 'chart':
        return <DataChartView data={payload} />;

      case 'actions':
        return <RecommendedActionsView data={payload} onNavigate={onNavigate} />;

      case 'text':
      default:
        return <TextMessage content={payload.content || content} onNavigate={onNavigate} />;
    }
  };

  return (
    <div className="space-y-3 font-sans text-xs leading-relaxed">
      {/* 1. Chain of Thought / Tool Activity Trace */}
      {toolCalls && toolCalls.length > 0 && (
        <div className="pb-1">
          <ChainOfThought defaultOpen={false}>
            <ChainOfThoughtHeader
              title={`Executed ${toolCalls.length} verification ${toolCalls.length === 1 ? 'step' : 'steps'}`}
            />
            <ChainOfThoughtContent>
              {toolCalls.map((call, idx) => (
                <ChainOfThoughtStep
                  key={call.id || idx}
                  status="complete"
                  label={call.tool || 'fetch_telemetry'}
                  description={call.duration ? `${call.duration}ms` : undefined}
                >
                  {call.detail && (
                    <div className="text-[11px] font-mono text-muted-foreground/80 pl-5">
                      {call.detail}
                    </div>
                  )}
                </ChainOfThoughtStep>
              ))}
            </ChainOfThoughtContent>
          </ChainOfThought>
        </div>
      )}

      {/* 2. Primary Adaptive Generative UI View */}
      {renderSpecificType()}

      {/* 3. Optional Supporting Actions (if returned as supplementary to another view) */}
      {responseType !== 'actions' && payload.actions && Array.isArray(payload.actions) && payload.actions.length > 0 && (
        <div className="pt-2 border-t border-light-border dark:border-dark-border">
          <RecommendedActionsView data={{ title: 'Recommended Next Steps', actions: payload.actions }} onNavigate={onNavigate} />
        </div>
      )}

      {/* 4. Verified Sources Trace */}
      {payload.sources && Array.isArray(payload.sources) && payload.sources.length > 0 && (
        <div className="pt-2 border-t border-light-border/60 dark:border-dark-border/60">
          <Sources>
            <SourcesTrigger count={payload.sources.length} />
            <SourcesContent>
              <div className="flex flex-col gap-1 py-1">
                {payload.sources.map((src, i) => {
                  const href = src.url || src.href || (src.id ? `/documents/${src.id}` : '#');
                  const title = src.title || src.name || src.label || (src.id ? `Record [${String(src.id).slice(0, 8)}]` : `Source ${i + 1}`);
                  return (
                    <Source key={i} href={href} title={title}>
                      {title}
                    </Source>
                  );
                })}
              </div>
            </SourcesContent>
          </Sources>
        </div>
      )}
    </div>
  );
}

export default GenerativeUIRenderer;
