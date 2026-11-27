import React from 'react';
import { Columns } from 'lucide-react';

/**
 * ComparisonTableView: Side-by-side comparison matrix for versions, policies, or incidents
 * Rendered ONLY when the user explicitly asks for a comparison
 */
export function ComparisonTableView({ data = {}, onNavigate }) {
  const {
    title = 'Comparative Analysis',
    entityA = 'Entity A',
    entityB = 'Entity B',
    criteria = []
  } = data;

  return (
    <div className="space-y-3 font-sans text-xs">
      <div className="flex items-center gap-2 pb-2 border-b border-light-border dark:border-dark-border">
        <Columns className="w-4 h-4 text-brand-accent shrink-0" />
        <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
          {title}
        </h3>
      </div>

      <div className="overflow-x-auto rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/60">
              <th className="px-3.5 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted border-r border-light-border dark:border-dark-border w-1/3">
                Feature / Metric
              </th>
              <th className="px-3.5 py-2 font-semibold text-light-text-primary dark:text-dark-text-primary border-r border-light-border dark:border-dark-border w-1/3">
                {entityA}
              </th>
              <th className="px-3.5 py-2 font-semibold text-light-text-primary dark:text-dark-text-primary w-1/3">
                {entityB}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border">
            {criteria.map((item, idx) => (
              <tr key={idx} className="hover:bg-light-surface-2/40 dark:hover:bg-dark-surface-2/40 transition-colors">
                <td className="px-3.5 py-2.5 font-medium text-light-text-secondary dark:text-dark-text-secondary border-r border-light-border dark:border-dark-border">
                  {item.feature}
                </td>
                <td className="px-3.5 py-2.5 text-light-text-primary dark:text-dark-text-primary border-r border-light-border dark:border-dark-border">
                  {item.a}
                </td>
                <td className="px-3.5 py-2.5 text-light-text-primary dark:text-dark-text-primary">
                  {item.b}
                  {item.delta && (
                    <span className="block text-[10px] font-mono text-brand-accent mt-0.5">
                      Delta: {item.delta}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
