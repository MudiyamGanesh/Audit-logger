import React from 'react';
import { FileText, ExternalLink, ShieldAlert } from 'lucide-react';
import { cn } from '../../../utils/cn';

const ACTION_COLORS = {
  CREATE: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  ACTIVE: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  ACTIVATE: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  UPDATE: 'text-brand-accent font-semibold',
  DELETE: 'text-red-600 dark:text-red-400 font-semibold',
  SOFT_DELETE: 'text-red-600 dark:text-red-400 font-semibold',
  CRITICAL: 'text-red-600 dark:text-red-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-semibold',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-semibold',
  LOW: 'text-brand-accent font-medium',
  OPERATIONAL: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  SUSPEND: 'text-amber-600 dark:text-amber-400 font-semibold',
  REVERT: 'text-orange-600 dark:text-orange-400 font-semibold',
  INVITE: 'text-brand-accent font-semibold',
  ARCHIVE: 'text-light-text-muted dark:text-dark-text-muted font-normal'
};

/**
 * Parses and formats Markdown text into structured React elements with:
 * - Proper newline normalization (converting escaped "\\n" to real newlines)
 * - Markdown Headings (#, ##, ###, ####)
 * - Section headers (e.g. "Details:", "Risk Assessment:")
 * - Bullet lists (- or *) and numbered lists (1., 2.)
 * - Code blocks (```lang ... ```)
 * - Markdown tables (| col | col |)
 * - Images (![alt](url)) and Links ([label](url))
 * - Bold spans with action/status highlighting
 * - Interactive entity chips (doc:uuid, inc:uuid)
 */
export function formatRichText(text, onNavigate) {
  if (!text) return null;

  // 1. Normalize literal escaped newlines "\\n" -> "\n", "\r\n" -> "\n"
  const normalized = String(text)
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const rawLines = normalized.split('\n');
  const elements = [];
  let lineIdx = 0;

  while (lineIdx < rawLines.length) {
    const line = rawLines[lineIdx];
    const trimmed = line.trim();

    // 1. Code blocks: ```
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      const lang = trimmed.replace(/^```/, '').trim();
      lineIdx++;
      while (lineIdx < rawLines.length && !rawLines[lineIdx].trim().startsWith('```')) {
        codeLines.push(rawLines[lineIdx]);
        lineIdx++;
      }
      // skip ending ```
      if (lineIdx < rawLines.length) lineIdx++;

      elements.push(
        <pre
          key={`code-block-${lineIdx}`}
          className="p-3 my-2 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border font-mono text-[11px] overflow-x-auto text-light-text-primary dark:text-dark-text-primary leading-relaxed"
        >
          {lang && (
            <div className="text-[10px] text-light-text-muted dark:text-dark-text-muted uppercase mb-1 font-mono">
              {lang}
            </div>
          )}
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // 2. Markdown Tables: | col | col |
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
      const tableLines = [];
      while (lineIdx < rawLines.length && rawLines[lineIdx].trim().startsWith('|') && rawLines[lineIdx].trim().endsWith('|')) {
        tableLines.push(rawLines[lineIdx].trim());
        lineIdx++;
      }

      if (tableLines.length >= 2) {
        const headerRow = tableLines[0].split('|').filter(c => c !== '').map(c => c.trim());
        const dataRows = tableLines.slice(1).filter(r => !/^\|[\s\-:|]+\|$/.test(r)).map(r =>
          r.split('|').filter(c => c !== '').map(c => c.trim())
        );

        elements.push(
          <div key={`table-${lineIdx}`} className="overflow-x-auto my-2.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/60 font-semibold text-[11px] text-light-text-primary dark:text-dark-text-primary">
                  {headerRow.map((cell, cIdx) => (
                    <th key={cIdx} className="px-3 py-2 border-r last:border-r-0 border-light-border dark:border-dark-border">
                      {formatInlineSpans(cell, onNavigate)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {dataRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-light-surface-2/40 dark:hover:bg-dark-surface-2/40 transition-colors">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-1.5 border-r last:border-r-0 border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary">
                        {formatInlineSpans(cell, onNavigate)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }

    // 3. Headings: #, ##, ###, ####
    if (trimmed.startsWith('#### ')) {
      elements.push(
        <h5 key={`h4-${lineIdx}`} className="text-xs font-semibold text-light-text-secondary dark:text-dark-text-secondary pt-2 pb-0.5">
          {formatInlineSpans(trimmed.substring(5), onNavigate)}
        </h5>
      );
      lineIdx++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={`h3-${lineIdx}`} className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary pt-2.5 pb-1">
          {formatInlineSpans(trimmed.substring(4), onNavigate)}
        </h4>
      );
      lineIdx++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      elements.push(
        <h3 key={`h2-${lineIdx}`} className="text-sm font-semibold text-light-text-primary dark:text-dark-text-primary pt-3 pb-1 border-b border-light-border/60 dark:border-dark-border/60">
          {formatInlineSpans(trimmed.substring(3), onNavigate)}
        </h3>
      );
      lineIdx++;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      elements.push(
        <h2 key={`h1-${lineIdx}`} className="text-base font-semibold text-light-text-primary dark:text-dark-text-primary pt-3.5 pb-1.5 border-b border-light-border dark:border-dark-border">
          {formatInlineSpans(trimmed.substring(2), onNavigate)}
        </h2>
      );
      lineIdx++;
      continue;
    }

    // 4. Standalone section label ending in colon: e.g. "Details:" or "Risk Assessment:" or "**Details:**"
    const sectionMatch = trimmed.match(/^(\*{0,2})([A-Z][a-zA-Z0-9\s]{2,30}:)(\*{0,2})$/);
    if (sectionMatch) {
      elements.push(
        <div key={`section-${lineIdx}`} className="font-semibold text-xs text-light-text-primary dark:text-dark-text-primary pt-2.5 pb-0.5">
          {sectionMatch[2]}
        </div>
      );
      lineIdx++;
      continue;
    }

    // 5. Bullet list items: - or *
    if (/^[-*]\s+/.test(trimmed)) {
      elements.push(
        <li key={`li-${lineIdx}`} className="ml-4 list-disc text-xs text-light-text-secondary dark:text-dark-text-secondary leading-relaxed py-0.5">
          {formatInlineSpans(trimmed.replace(/^[-*]\s+/, ''), onNavigate)}
        </li>
      );
      lineIdx++;
      continue;
    }

    // 6. Numbered list items: 1., 2.
    if (/^\d+\.\s+/.test(trimmed)) {
      elements.push(
        <li key={`ol-${lineIdx}`} className="ml-4 list-decimal text-xs text-light-text-secondary dark:text-dark-text-secondary leading-relaxed py-0.5">
          {formatInlineSpans(trimmed.replace(/^\d+\.\s+/, ''), onNavigate)}
        </li>
      );
      lineIdx++;
      continue;
    }

    // 7. Blockquotes: >
    if (trimmed.startsWith('>')) {
      elements.push(
        <blockquote
          key={`quote-${lineIdx}`}
          className="border-l-2 border-brand-accent/70 pl-3 py-1 my-1 text-xs italic text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2/30 dark:bg-dark-surface-2/30 rounded-r"
        >
          {formatInlineSpans(trimmed.replace(/^>\s*/, ''), onNavigate)}
        </blockquote>
      );
      lineIdx++;
      continue;
    }

    // 8. Empty lines -> vertical space
    if (!trimmed) {
      elements.push(<div key={`space-${lineIdx}`} className="h-1.5" />);
      lineIdx++;
      continue;
    }

    // 9. Standard paragraph
    elements.push(
      <p key={`p-${lineIdx}`} className="text-xs text-light-text-primary dark:text-dark-text-primary leading-relaxed py-0.5">
        {formatInlineSpans(line, onNavigate)}
      </p>
    );
    lineIdx++;
  }

  return elements;
}

/**
 * Formats inline spans:
 * - Images: ![alt](url)
 * - Links: [label](url)
 * - Bold: **text**
 * - Inline code: `code`
 */
function formatInlineSpans(text, onNavigate) {
  if (!text) return null;

  const parts = [];
  // Matches: 1) ![alt](url)  2) [label](url)  3) **bold**  4) `code`
  const regex = /(!\[([^\]]*)\]\(([^)]+)\))|(\[([^\]]+)\]\(([^)]+)\))|(\*\*([^*]+)\*\*)|(`([^`]+)`)/g;
  let lastIndex = 0;
  let match;
  let keyIndex = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }

    if (match[1]) {
      // Image: ![alt](url)
      const alt = match[2];
      const src = match[3];
      parts.push(
        <img
          key={`img-${keyIndex++}`}
          src={src}
          alt={alt}
          className="inline-block max-h-48 my-1 rounded-card border border-light-border dark:border-dark-border object-contain"
        />
      );
    } else if (match[4]) {
      // Link: [label](url)
      const label = match[5];
      const url = match[6];
      parts.push(
        <a
          key={`link-${keyIndex++}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-accent hover:underline inline-flex items-center gap-0.5 font-medium"
        >
          <span>{label}</span>
          <ExternalLink className="w-2.5 h-2.5 opacity-60 inline" />
        </a>
      );
    } else if (match[7]) {
      // Bold: **text**
      const boldText = match[8];
      const actionUpper = boldText.trim().toUpperCase();
      if (ACTION_COLORS[actionUpper]) {
        parts.push(
          <span key={`act-${keyIndex++}`} className={ACTION_COLORS[actionUpper]}>
            {boldText}
          </span>
        );
      } else {
        parts.push(
          <strong key={`b-${keyIndex++}`} className="font-semibold text-light-text-primary dark:text-dark-text-primary">
            {boldText}
          </strong>
        );
      }
    } else if (match[9]) {
      // Code span: `code`
      const codeText = match[10];
      if (codeText.startsWith('documents:') || codeText.startsWith('doc:')) {
        const docId = codeText.replace(/^(documents:|doc:)/, '');
        parts.push(
          <button
            key={`chip-doc-${keyIndex++}`}
            onClick={() => onNavigate && onNavigate(`/documents/${docId}`)}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-badge font-mono text-[10px] text-brand-accent hover:bg-brand-accent/10 transition-colors mx-0.5"
            title={`Inspect document ${docId}`}
          >
            <FileText className="w-3 h-3" />
            <span>{codeText}</span>
            <ExternalLink className="w-2.5 h-2.5 opacity-60" />
          </button>
        );
      } else if (codeText.startsWith('incidents:') || codeText.startsWith('inc:')) {
        const incId = codeText.replace(/^(incidents:|inc:)/, '');
        parts.push(
          <button
            key={`chip-inc-${keyIndex++}`}
            onClick={() => onNavigate && onNavigate('/incidents')}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-badge font-mono text-[10px] text-red-500 hover:bg-red-500/10 transition-colors mx-0.5"
            title={`Inspect incident ${incId}`}
          >
            <ShieldAlert className="w-3 h-3" />
            <span>{codeText}</span>
          </button>
        );
      } else {
        parts.push(
          <code
            key={`code-${keyIndex++}`}
            className="font-mono text-[11px] px-1 py-0.5 rounded bg-light-surface-2 dark:bg-dark-surface-2 text-brand-accent"
          >
            {codeText}
          </code>
        );
      }
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return parts;
}

/**
 * TextMessage: Default presentation for conversational answers, follow-ups, and Markdown explanations
 */
export function TextMessage({ content, onNavigate }) {
  if (!content) return null;

  return (
    <div className="space-y-1 font-sans text-xs leading-relaxed">
      {formatRichText(content, onNavigate)}
    </div>
  );
}
