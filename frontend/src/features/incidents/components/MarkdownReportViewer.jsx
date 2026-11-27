import React from 'react';
import { marked } from 'marked';
import { cn } from '../../../utils/cn';
import { filterFindingsTokens } from '../utils/formatters';

/**
 * Maps legacy or technical report section headers to simple, preferred terminology (Section 9)
 */
const SECTION_TITLE_MAP = {
  '1. Investigation Scope & Methodology': '1. Investigation Details',
  'Investigation Scope & Methodology': 'Investigation Details',
  '2. Verified Factual Findings': '2. Confirmed Findings',
  'Verified Factual Findings': 'Confirmed Findings',
  '3. Chronological Evidence Timeline': '3. Evidence Timeline',
  'Chronological Evidence Timeline': 'Evidence Timeline',
  '4. Identified Uncertainties & Gaps': '4. Uncertainties & Gaps',
  'Identified Uncertainties & Gaps': 'Uncertainties & Gaps',
  'Threat Indicators (IoCs)': 'Risk Indicators',
  'Recommended Remediations': 'Suggested Actions',
  'Executive Summary': 'Summary',
  'Root Cause Analysis': 'Possible Cause'
};

function normalizeHeading(text) {
  if (!text) return '';
  const trimmed = text.trim();
  return SECTION_TITLE_MAP[trimmed] || trimmed;
}

/**
 * Renders inline marked tokens recursively into safe React elements
 */
function renderInlineTokens(tokens, keyPrefix = 'inline') {
  if (!tokens || !Array.isArray(tokens)) return null;

  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;

    switch (token.type) {
      case 'strong':
        return (
          <strong key={key} className="font-semibold text-light-text-primary dark:text-dark-text-primary">
            {token.tokens ? renderInlineTokens(token.tokens, key) : token.text}
          </strong>
        );

      case 'em':
        return (
          <em key={key} className="italic text-light-text-secondary dark:text-dark-text-secondary">
            {token.tokens ? renderInlineTokens(token.tokens, key) : token.text}
          </em>
        );

      case 'codespan': {
        let text = token.text || '';
        text = text.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, 'user account');
        return (
          <code
            key={key}
            className="px-1 py-0.5 rounded font-mono text-[11px] bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border text-light-text-primary dark:text-dark-text-primary"
          >
            {text}
          </code>
        );
      }

      case 'del':
        return <del key={key}>{token.tokens ? renderInlineTokens(token.tokens, key) : token.text}</del>;

      case 'link':
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-accent hover:underline font-medium"
          >
            {token.tokens ? renderInlineTokens(token.tokens, key) : token.text}
          </a>
        );

      case 'text':
      default: {
        // Handle custom badges like [VERIFIED] and [UNSUPPORTED] in plain text safely
        let rawText = token.text || '';
        // Guard against "Window: undefined - undefined"
        rawText = rawText.replace(/Window:\s*undefined\s*-\s*undefined/gi, 'Window: Time window not available');
        // Strip raw UUIDs from findings and replace with readable phrases
        rawText = rawText.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, 'user account');
        rawText = rawText.replace(/user\s+user account/gi, 'user account');

        if (rawText.includes('[VERIFIED]') || rawText.includes('[UNSUPPORTED]')) {
          const parts = rawText.split(/(\[VERIFIED\]|\[UNSUPPORTED\])/g);
          return (
            <React.Fragment key={key}>
              {parts.map((part, pIdx) => {
                if (part === '[VERIFIED]') {
                  return (
                    <span
                      key={`${key}-v-${pIdx}`}
                      className="inline-flex items-center mx-1 px-1.5 py-0.2 rounded text-[10px] font-semibold text-brand-accent bg-brand-accent/10 border border-brand-accent/20"
                    >
                      Confirmed
                    </span>
                  );
                }
                if (part === '[UNSUPPORTED]') {
                  return (
                    <span
                      key={`${key}-u-${pIdx}`}
                      className="inline-flex items-center mx-1 px-1.5 py-0.2 rounded text-[10px] font-medium text-light-text-muted dark:text-dark-text-muted bg-light-surface-3 dark:bg-dark-surface-2"
                    >
                      Unverified
                    </span>
                  );
                }
                return part;
              })}
            </React.Fragment>
          );
        }

        return <React.Fragment key={key}>{rawText}</React.Fragment>;
      }
    }
  });
}

/**
 * Safely parses and renders Markdown text without executing arbitrary HTML or scripts.
 */
export function MarkdownReportViewer({ content, className }) {
  if (!content || typeof content !== 'string') {
    return (
      <div className="text-xs text-light-text-muted dark:text-dark-text-muted italic">
        No detailed findings provided.
      </div>
    );
  }

  // Tokenize Markdown using marked lexer
  let tokens = [];
  try {
    tokens = marked.lexer(content);
  } catch (err) {
    // Graceful fallback for any malformed markdown
    return (
      <div className={cn('text-xs text-light-text-secondary dark:text-dark-text-secondary whitespace-pre-wrap', className)}>
        {content}
      </div>
    );
  }

  // Filter out internal engine scope, methodology, timeline, and redundant headers from Key Findings
  const filteredTokens = filterFindingsTokens(tokens);

  if (filteredTokens.length === 0) {
    return (
      <div className="text-xs text-light-text-secondary dark:text-dark-text-secondary py-1">
        No anomalous operations confirmed.
      </div>
    );
  }

  return (
    <div className={cn('space-y-3 text-xs leading-relaxed text-light-text-secondary dark:text-dark-text-secondary', className)}>
      {filteredTokens.map((token, idx) => {
        const key = `token-${idx}`;

        switch (token.type) {
          case 'heading': {
            const headingTitle = normalizeHeading(token.text);
            if (token.depth === 1) {
              return (
                <h2 key={key} className="text-sm font-bold text-light-text-primary dark:text-dark-text-primary pt-2 pb-1 border-b border-light-border dark:border-dark-border">
                  {headingTitle}
                </h2>
              );
            }
            if (token.depth === 2) {
              return (
                <h3 key={key} className="text-xs font-bold text-light-text-primary dark:text-dark-text-primary pt-2 pb-0.5">
                  {headingTitle}
                </h3>
              );
            }
            return (
              <h4 key={key} className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary pt-1.5">
                {headingTitle}
              </h4>
            );
          }

          case 'paragraph':
            return (
              <p key={key} className="text-xs leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                {token.tokens ? renderInlineTokens(token.tokens, key) : token.text}
              </p>
            );

          case 'list': {
            const ListTag = token.ordered ? 'ol' : 'ul';
            return (
              <ListTag
                key={key}
                className={cn(
                  'space-y-1.5 text-xs text-light-text-secondary dark:text-dark-text-secondary pl-4',
                  token.ordered ? 'list-decimal' : 'list-disc'
                )}
              >
                {token.items?.map((item, itemIdx) => {
                  const itemKey = `${key}-item-${itemIdx}`;
                  return (
                    <li key={itemKey} className="leading-relaxed">
                      {item.tokens ? (
                        item.tokens.map((subToken, subIdx) => {
                          const subKey = `${itemKey}-sub-${subIdx}`;
                          if (subToken.type === 'text') {
                            return (
                              <span key={subKey}>
                                {subToken.tokens ? renderInlineTokens(subToken.tokens, subKey) : subToken.text}
                              </span>
                            );
                          }
                          if (subToken.type === 'list') {
                            return (
                              <ul key={subKey} className="list-disc pl-4 mt-1 space-y-1">
                                {subToken.items?.map((nestedItem, nIdx) => (
                                  <li key={`${subKey}-nested-${nIdx}`} className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                                    {nestedItem.tokens ? renderInlineTokens(nestedItem.tokens, `${subKey}-nested-${nIdx}`) : nestedItem.text}
                                  </li>
                                ))}
                              </ul>
                            );
                          }
                          return null;
                        })
                      ) : (
                        item.text
                      )}
                    </li>
                  );
                })}
              </ListTag>
            );
          }

          case 'code':
            return (
              <pre
                key={key}
                className="p-3 rounded-card font-mono text-[11px] bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border text-light-text-primary dark:text-dark-text-primary overflow-x-auto my-2"
              >
                <code>{token.text}</code>
              </pre>
            );

          case 'blockquote':
            return (
              <blockquote
                key={key}
                className="border-l-2 border-brand-accent/40 pl-3 py-1 my-2 text-xs italic text-light-text-muted dark:text-dark-text-muted bg-light-surface-2/40 dark:bg-dark-surface-2/40 rounded-r"
              >
                {token.text}
              </blockquote>
            );

          case 'table':
            return (
              <div key={key} className="overflow-x-auto my-2 border border-light-border dark:border-dark-border rounded">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-light-surface-2 dark:bg-dark-surface-2 border-b border-light-border dark:border-dark-border">
                      {token.header?.map((headerCell, hIdx) => (
                        <th key={`${key}-th-${hIdx}`} className="p-2 font-semibold text-light-text-primary dark:text-dark-text-primary">
                          {headerCell.text}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {token.rows?.map((row, rIdx) => (
                      <tr key={`${key}-tr-${rIdx}`} className="border-b border-light-border dark:border-dark-border last:border-b-0">
                        {row.map((cell, cIdx) => (
                          <td key={`${key}-td-${rIdx}-${cIdx}`} className="p-2 text-light-text-secondary dark:text-dark-text-secondary">
                            {cell.text}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );

          case 'hr':
            return <hr key={key} className="border-light-border dark:border-dark-border my-2" />;

          case 'space':
          default:
            return null;
        }
      })}
    </div>
  );
}
