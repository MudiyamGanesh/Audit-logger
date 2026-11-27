import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { BarChart3 } from 'lucide-react';

/**
 * DataChartView: Data visualization for audit event trends, category distributions, or anomalies
 * Only rendered when actual structured numeric data is returned by the agent
 */
export function DataChartView({ data: payload = {} }) {
  const {
    title = 'Telemetry Metrics Distribution',
    summary,
    data = [],
    xKey = 'label',
    yKeys = ['count']
  } = payload;

  if (!data || !Array.isArray(data) || data.length === 0) {
    return null;
  }

  const primaryKey = yKeys[0] || 'count';

  return (
    <div className="space-y-3 font-sans text-xs">
      <div className="flex items-center gap-2 pb-2 border-b border-light-border dark:border-dark-border">
        <BarChart3 className="w-4 h-4 text-brand-accent shrink-0" />
        <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
          {title}
        </h3>
      </div>

      {summary && (
        <p className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
          {summary}
        </p>
      )}

      <div className="h-56 w-full pt-2 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 p-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
            <XAxis
              dataKey={xKey}
              tick={{ fontSize: 10, fill: 'currentColor' }}
              tickLine={false}
              axisLine={{ opacity: 0.2 }}
              className="text-light-text-muted dark:text-dark-text-muted font-mono"
            />
            <YAxis
              tick={{ fontSize: 10, fill: 'currentColor' }}
              tickLine={false}
              axisLine={false}
              className="text-light-text-muted dark:text-dark-text-muted font-mono"
            />
            <Tooltip
              content={({ active, payload: tooltipPayload }) => {
                if (active && tooltipPayload && tooltipPayload.length) {
                  return (
                    <div className="rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 p-2 text-xs shadow-md">
                      <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">
                        {tooltipPayload[0].payload[xKey]}
                      </span>
                      <div className="font-mono text-brand-accent mt-0.5">
                        {tooltipPayload[0].name || primaryKey}: {tooltipPayload[0].value}
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Bar dataKey={primaryKey} fill="#4F7CFE" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
