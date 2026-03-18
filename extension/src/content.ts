/**
 * @fileoverview Content script injected into every page. Uses a MutationObserver
 * to watch for DOM changes and detect T&C checkboxes as they appear.
 * When detected, sends a message to the background service worker.
 */

import type { PlasmoCSConfig } from 'plasmo';
import { detectTcCheckboxes, detectSignupWithTcLinks } from './detector';
import { extractTcUrl } from './extractor';
import type { TcDetectedPayload } from '../../shared/types';

export const config: PlasmoCSConfig = {
  matches: ['<all_urls>'],
  run_at: 'document_idle',
};

/** Debounce timer for mutation observer callbacks */
let scanTimer: ReturnType<typeof setTimeout> | null = null;

/** Set of URLs we've already notified about to avoid duplicates */
const notifiedUrls = new Set<string>();

/**
 * Scans the page for T&C checkboxes and signup buttons.
 * Sends detection results to the background service worker.
 */
function scanPage(): void {
  // Primary detection: T&C checkboxes
  const checkboxResults = detectTcCheckboxes();
  for (const result of checkboxResults) {
    const url = extractTcUrl(result.parentElement);
    if (url && !notifiedUrls.has(url)) {
      notifiedUrls.add(url);
      const payload: TcDetectedPayload = {
        url,
        checkboxSelector: generateSelector(result.checkbox),
      };
      chrome.runtime.sendMessage({ type: 'TC_DETECTED', payload });
    }
  }

  // Fallback detection: signup buttons with nearby T&C links
  const fallbackResults = detectSignupWithTcLinks();
  for (const result of fallbackResults) {
    for (const link of result.tcLinks) {
      const url = link.href;
      if (url && !notifiedUrls.has(url)) {
        notifiedUrls.add(url);
        const payload: TcDetectedPayload = {
          url,
          checkboxSelector: generateSelector(result.button as HTMLInputElement),
        };
        chrome.runtime.sendMessage({ type: 'TC_DETECTED', payload });
      }
    }
  }
}

/**
 * Generates a CSS selector for a given element, used for tracking
 * which checkbox triggered the detection.
 */
function generateSelector(element: HTMLElement): string {
  if (element.id) return `#${element.id}`;

  const tag = element.tagName.toLowerCase();
  const name = element.getAttribute('name');
  if (name) return `${tag}[name="${name}"]`;

  const classes = element.className;
  if (typeof classes === 'string' && classes.trim()) {
    const classSelector = classes
      .trim()
      .split(/\s+/)
      .map((c) => `.${c}`)
      .join('');
    return `${tag}${classSelector}`;
  }

  return tag;
}

/**
 * Debounced scan triggered by DOM mutations.
 * Groups rapid DOM changes into a single scan pass.
 */
function debouncedScan(): void {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    scanPage();
  }, 500);
}

/** Run initial scan once the page is loaded */
scanPage();

/** Watch for DOM changes (SPA navigation, lazy-loaded forms) */
const observer = new MutationObserver((mutations) => {
  const hasRelevantChanges = mutations.some(
    (m) => m.addedNodes.length > 0 || m.type === 'attributes'
  );
  if (hasRelevantChanges) {
    debouncedScan();
  }
});

observer.observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['type', 'class', 'id'],
});

/**
 * Listen for messages from background script (e.g., analysis results)
 * and inject the panel UI when needed.
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'ANALYSIS_RESULT' || message.type === 'ANALYSIS_ERROR' || message.type === 'SHOW_PANEL') {
    // Dynamically import panel to keep initial content script lightweight
    import('./panel/TicklyPanel').then(({ showPanel }) => {
      showPanel(message);
    });
    sendResponse({ received: true });
  }
  return true;
});
