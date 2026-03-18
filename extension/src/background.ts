/**
 * @fileoverview Background service worker. Message hub that handles communication
 * between content script and backend API. Coordinates T&C detection, analysis requests,
 * auth state, and upgrade flows.
 */

import type {
  AnalysisResult,
  ApiResponse,
  FetchTermsResponse,
  TcDetectedPayload,
  PanelState,
} from '../../shared/types';
import { getIdToken } from './auth/firebase';

/** Backend API base URL */
const BACKEND_URL = process.env.PLASMO_PUBLIC_BACKEND_URL ?? 'http://localhost:3000';

/**
 * Sends a message to the active tab's content script.
 */
async function sendToContentScript(
  tabId: number,
  message: { type: string; payload?: Record<string, unknown> }
): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // Tab might not have content script loaded — ignore silently
  }
}

/**
 * Shows the panel in the given state on the active tab.
 */
async function showPanelOnTab(
  tabId: number,
  state: PanelState,
  data?: { result?: AnalysisResult; error?: string }
): Promise<void> {
  await sendToContentScript(tabId, {
    type: 'SHOW_PANEL',
    payload: { state, ...data },
  });
}

/**
 * Fetches T&C text from the backend fetch-terms proxy.
 */
async function fetchTermsText(url: string, token: string): Promise<string> {
  const response = await fetch(`${BACKEND_URL}/api/fetch-terms`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ url }),
  });

  const data = (await response.json()) as ApiResponse<FetchTermsResponse>;

  if (!data.success || !data.data) {
    throw new Error(data.error ?? 'Failed to fetch terms text');
  }

  return data.data.text;
}

/**
 * Sends T&C text to the backend for Claude analysis.
 */
async function analyseTerms(
  url: string,
  text: string,
  token: string
): Promise<AnalysisResult> {
  const response = await fetch(`${BACKEND_URL}/api/analyse`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ url, text }),
  });

  const data = (await response.json()) as ApiResponse<AnalysisResult>;

  if (!data.success || !data.data) {
    // Check for quota exceeded
    if (response.status === 403) {
      throw new QuotaExceededError(data.error ?? 'Quota exceeded');
    }
    throw new Error(data.error ?? 'Analysis failed');
  }

  return data.data;
}

/** Custom error class for quota-exceeded responses */
class QuotaExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

/**
 * Handles the full T&C analysis flow: fetch terms, analyse, show panel.
 */
async function handleAnalyseRequest(
  tabId: number,
  url: string
): Promise<void> {
  // Show loading state
  await showPanelOnTab(tabId, 'LOADING');

  try {
    const token = await getIdToken();
    if (!token) {
      await showPanelOnTab(tabId, 'ERROR', {
        error: 'Please sign in to analyse Terms & Conditions.',
      });
      return;
    }

    // Step 1: Fetch and clean the T&C text
    const text = await fetchTermsText(url, token);

    // Step 2: Send for analysis
    const result = await analyseTerms(url, text, token);

    // Step 3: Show results
    await showPanelOnTab(tabId, 'RESULT', { result });
  } catch (err) {
    if (err instanceof QuotaExceededError) {
      await showPanelOnTab(tabId, 'QUOTA_HIT');
    } else {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred';
      await showPanelOnTab(tabId, 'ERROR', { error: message });
    }
  }
}

/**
 * Handles upgrade request by creating a Stripe Checkout session.
 */
async function handleUpgradeRequest(): Promise<void> {
  try {
    const token = await getIdToken();
    if (!token) return;

    const response = await fetch(`${BACKEND_URL}/api/create-checkout-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = (await response.json()) as ApiResponse<{ sessionUrl: string }>;

    if (data.success && data.data?.sessionUrl) {
      await chrome.tabs.create({ url: data.data.sessionUrl });
    }
  } catch {
    // Upgrade failed silently — user can try again from popup
  }
}

/**
 * Main message listener for the background service worker.
 * Routes messages from content scripts and the popup.
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  switch (message.type) {
    case 'TC_DETECTED': {
      const payload = message.payload as TcDetectedPayload;
      if (tabId && payload.url) {
        handleAnalyseRequest(tabId, payload.url);
      }
      sendResponse({ received: true });
      break;
    }

    case 'ANALYSE_REQUEST': {
      const payload = message.payload as { url: string };
      if (tabId && payload.url) {
        handleAnalyseRequest(tabId, payload.url);
      }
      sendResponse({ received: true });
      break;
    }

    case 'UPGRADE_REQUEST': {
      handleUpgradeRequest();
      sendResponse({ received: true });
      break;
    }

    case 'GET_AUTH_STATE': {
      getIdToken().then((token) => {
        sendResponse({ authenticated: !!token });
      });
      return true; // Keep message channel open for async response
    }

    default:
      sendResponse({ received: false, error: 'Unknown message type' });
  }

  return true;
});
