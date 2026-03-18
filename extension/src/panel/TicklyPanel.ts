/**
 * @fileoverview Creates a Shadow DOM root and manages the Tickly AI panel.
 * Handles 4 panel states: LOADING, RESULT, QUOTA_HIT, ERROR.
 * Panel slides in from the right side with translateX animation.
 */

import type { AnalysisResult, PanelState } from '../../../shared/types';
import { renderScoreBadge } from './ScoreBadge';
import { renderRiskCards, attachRiskCardListeners } from './RiskCard';
import panelStyles from './panel.css';

/** The Shadow DOM host element ID */
const HOST_ID = 'tickly-ai-panel-host';

/** Reference to the current Shadow DOM root */
let shadowRoot: ShadowRoot | null = null;

/** Reference to the panel element inside shadow DOM */
let panelElement: HTMLElement | null = null;

/**
 * Creates or returns the Shadow DOM host element and its shadow root.
 */
function ensureShadowRoot(): ShadowRoot {
  if (shadowRoot) return shadowRoot;

  // Remove any existing host
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  // Create host element
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'all: initial; position: fixed; top: 0; right: 0; z-index: 2147483647;';
  document.body.appendChild(host);

  // Attach shadow DOM
  shadowRoot = host.attachShadow({ mode: 'closed' });

  // Inject styles
  const style = document.createElement('style');
  style.textContent = panelStyles;
  shadowRoot.appendChild(style);

  return shadowRoot;
}

/**
 * Renders the LOADING state panel.
 */
function renderLoading(): string {
  return `
    <div class="tickly-panel open">
      <div class="tickly-header">
        <div class="tickly-brand">
          <span class="tickly-logo">T&#10003;</span>
          <span class="tickly-title">Tickly AI</span>
        </div>
        <button class="tickly-close" aria-label="Close panel">&times;</button>
      </div>
      <div class="tickly-body">
        <div class="tickly-loading">
          <div class="tickly-spinner"></div>
          <div class="tickly-loading-text">Analysing Terms &amp; Conditions...</div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Renders the RESULT state panel with the full analysis.
 */
function renderResult(result: AnalysisResult): string {
  const scoreBadge = renderScoreBadge(result.risk_score, result.flags);
  const riskCards = renderRiskCards(result.flags);

  return `
    <div class="tickly-panel open">
      <div class="tickly-header">
        <div class="tickly-brand">
          <span class="tickly-logo">T&#10003;</span>
          <span class="tickly-title">Tickly AI</span>
        </div>
        <button class="tickly-close" aria-label="Close panel">&times;</button>
      </div>
      <div class="tickly-body">
        ${scoreBadge}
        <div class="tickly-summary">${escapeHtml(result.summary)}</div>
        <div class="tickly-flags-section">
          <div class="tickly-flags-title">Risk Flags</div>
          ${riskCards}
        </div>
        <div class="tickly-actions">
          <button class="tickly-btn tickly-btn-primary tickly-proceed-btn">
            I understand the risks — proceed
          </button>
          <button class="tickly-btn tickly-btn-secondary tickly-dismiss-btn">
            Dismiss
          </button>
        </div>
      </div>
      <div class="tickly-disclaimer">${escapeHtml(result.disclaimer)}</div>
    </div>
  `;
}

/**
 * Renders the QUOTA_HIT state panel.
 */
function renderQuotaHit(): string {
  return `
    <div class="tickly-panel open">
      <div class="tickly-header">
        <div class="tickly-brand">
          <span class="tickly-logo">T&#10003;</span>
          <span class="tickly-title">Tickly AI</span>
        </div>
        <button class="tickly-close" aria-label="Close panel">&times;</button>
      </div>
      <div class="tickly-body">
        <div class="tickly-quota-hit">
          <div class="tickly-quota-icon">&#9888;</div>
          <div class="tickly-quota-text">Monthly Limit Reached</div>
          <div class="tickly-quota-subtext">
            You've used all 5 free analyses this month.
            Upgrade to Pro for unlimited analyses.
          </div>
          <div class="tickly-actions">
            <button class="tickly-btn tickly-btn-upgrade tickly-upgrade-btn">
              Upgrade to Pro — £4.99/month
            </button>
            <button class="tickly-btn tickly-btn-secondary tickly-dismiss-btn">
              Dismiss
            </button>
          </div>
        </div>
      </div>
      <div class="tickly-disclaimer">
        This analysis is for informational purposes only and does not constitute legal advice.
      </div>
    </div>
  `;
}

/**
 * Renders the ERROR state panel.
 */
function renderError(errorMessage: string): string {
  return `
    <div class="tickly-panel open">
      <div class="tickly-header">
        <div class="tickly-brand">
          <span class="tickly-logo">T&#10003;</span>
          <span class="tickly-title">Tickly AI</span>
        </div>
        <button class="tickly-close" aria-label="Close panel">&times;</button>
      </div>
      <div class="tickly-body">
        <div class="tickly-error">
          <div class="tickly-error-icon">&#9888;</div>
          <div class="tickly-error-text">${escapeHtml(errorMessage)}</div>
          <div class="tickly-actions">
            <button class="tickly-btn tickly-btn-secondary tickly-dismiss-btn">
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Shows the Tickly panel in the specified state.
 *
 * @param message - Message from background script containing state and data
 */
export function showPanel(message: {
  type: string;
  payload?: {
    state?: PanelState;
    result?: AnalysisResult;
    error?: string;
  };
}): void {
  const root = ensureShadowRoot();
  const payload = message.payload ?? {};
  const state: PanelState = payload.state ?? (message.type === 'ANALYSIS_RESULT' ? 'RESULT' : 'ERROR');

  let html: string;

  switch (state) {
    case 'LOADING':
      html = renderLoading();
      break;
    case 'RESULT':
      if (payload.result) {
        html = renderResult(payload.result);
      } else {
        html = renderError('No analysis data received');
      }
      break;
    case 'QUOTA_HIT':
      html = renderQuotaHit();
      break;
    case 'ERROR':
      html = renderError(payload.error ?? 'An unexpected error occurred');
      break;
    default:
      html = renderError('Unknown panel state');
  }

  // Clear existing panel content (keep styles)
  const existingPanel = root.querySelector('.tickly-panel');
  if (existingPanel) existingPanel.remove();

  // Create temp container and inject HTML
  const temp = document.createElement('div');
  temp.innerHTML = html;
  const panel = temp.firstElementChild as HTMLElement;
  root.appendChild(panel);
  panelElement = panel;

  // Attach event listeners
  attachCloseListeners(root);
  if (state === 'RESULT') {
    attachRiskCardListeners(root);
  }

  // Trigger slide-in animation
  requestAnimationFrame(() => {
    panel.classList.add('open');
  });
}

/**
 * Hides the panel with a slide-out animation.
 */
export function hidePanel(): void {
  if (!panelElement) return;

  panelElement.classList.remove('open');
  setTimeout(() => {
    const host = document.getElementById(HOST_ID);
    if (host) host.remove();
    shadowRoot = null;
    panelElement = null;
  }, 300);
}

/**
 * Attaches close and action button listeners to the panel.
 */
function attachCloseListeners(root: ShadowRoot): void {
  // Close button
  const closeBtn = root.querySelector('.tickly-close');
  if (closeBtn) {
    closeBtn.addEventListener('click', hidePanel);
  }

  // Dismiss button
  const dismissBtns = root.querySelectorAll('.tickly-dismiss-btn');
  for (const btn of dismissBtns) {
    btn.addEventListener('click', hidePanel);
  }

  // Proceed button
  const proceedBtn = root.querySelector('.tickly-proceed-btn');
  if (proceedBtn) {
    proceedBtn.addEventListener('click', hidePanel);
  }

  // Upgrade button
  const upgradeBtn = root.querySelector('.tickly-upgrade-btn');
  if (upgradeBtn) {
    upgradeBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'UPGRADE_REQUEST' });
      hidePanel();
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
