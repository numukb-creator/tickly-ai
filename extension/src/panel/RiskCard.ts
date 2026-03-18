/**
 * @fileoverview Expandable accordion card for each risk flag.
 * Shows severity badge, category label, and plain English translation.
 * Includes a "Show original" expandable section for the original clause text.
 */

import type { RiskFlag } from '../../../shared/types';

/** Human-readable category labels */
const CATEGORY_LABELS: Record<string, string> = {
  DATA_SELLING: 'Data Selling',
  AUTO_RENEWAL: 'Auto Renewal',
  ARBITRATION: 'Arbitration',
  IP_OWNERSHIP: 'IP Ownership',
  LIABILITY: 'Liability',
  GOVT_SHARING: 'Govt Sharing',
  AD_TRACKING: 'Ad Tracking',
  TERMINATION: 'Termination',
  CONTENT_RIGHTS: 'Content Rights',
  THIRD_PARTY: 'Third Party',
};

/**
 * Renders a single risk flag as an expandable accordion card.
 *
 * @param flag - The risk flag to render
 * @returns HTML string for the risk card
 */
export function renderRiskCard(flag: RiskFlag): string {
  const severityClass = `severity-${flag.severity.toLowerCase()}`;
  const categoryLabel = CATEGORY_LABELS[flag.category] ?? flag.category;

  return `
    <div class="tickly-risk-card" data-flag-id="${flag.id}">
      <div class="tickly-risk-card-header" role="button" tabindex="0" aria-expanded="false">
        <span class="tickly-severity-badge ${severityClass}">${flag.severity}</span>
        <span class="tickly-category-label">${categoryLabel}</span>
        <span class="tickly-plain-english">${escapeHtml(flag.plain_english)}</span>
        <span class="tickly-expand-icon">&#9654;</span>
      </div>
      <div class="tickly-risk-card-body">
        <div class="tickly-original-label">Original clause:</div>
        <div class="tickly-original-text">${escapeHtml(flag.clause)}</div>
      </div>
    </div>
  `;
}

/**
 * Renders all risk flags grouped by severity (RED first, then AMBER, then GREEN).
 *
 * @param flags - Array of risk flags
 * @returns HTML string for all risk cards
 */
export function renderRiskCards(flags: RiskFlag[]): string {
  const sorted = [...flags].sort((a, b) => {
    const order = { RED: 0, AMBER: 1, GREEN: 2 };
    return order[a.severity] - order[b.severity];
  });

  return sorted.map(renderRiskCard).join('');
}

/**
 * Attaches click handlers to all risk cards within a Shadow DOM root
 * for the expand/collapse accordion behavior.
 *
 * @param shadowRoot - The Shadow DOM root containing the risk cards
 */
export function attachRiskCardListeners(shadowRoot: ShadowRoot): void {
  const headers = shadowRoot.querySelectorAll('.tickly-risk-card-header');

  for (const header of headers) {
    header.addEventListener('click', () => {
      const card = header.closest('.tickly-risk-card');
      if (!card) return;

      const isExpanded = card.classList.contains('expanded');
      card.classList.toggle('expanded');
      header.setAttribute('aria-expanded', String(!isExpanded));
    });

    header.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') {
        e.preventDefault();
        (header as HTMLElement).click();
      }
    });
  }
}

/**
 * Escapes HTML special characters to prevent XSS.
 */
function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
