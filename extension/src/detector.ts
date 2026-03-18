/**
 * @fileoverview Checkbox classifier that scores input[type=checkbox] elements
 * based on proximity to T&C-related text. Score threshold of 70+ triggers Tickly.
 * Also provides fallback detection for Sign Up buttons with nearby T&C links.
 */

/** Keywords that indicate a T&C checkbox */
const TC_KEYWORDS = [
  'agree',
  'terms',
  'conditions',
  'privacy',
  'policy',
  'accept',
  'consent',
  'acknowledge',
  'read and agree',
  'terms of service',
  'terms of use',
  'privacy policy',
  'terms and conditions',
] as const;

/** Keywords for button fallback detection */
const SIGNUP_KEYWORDS = [
  'sign up',
  'signup',
  'create account',
  'register',
  'get started',
  'join',
] as const;

/** Keywords for T&C link detection in fallback mode */
const TC_LINK_KEYWORDS = [
  'terms',
  'conditions',
  'privacy',
  'policy',
  'tos',
  'eula',
  'legal',
] as const;

/** Minimum score threshold to trigger Tickly analysis */
const SCORE_THRESHOLD = 70;

/** Maximum DOM levels to traverse upward when searching for text context */
const MAX_PARENT_LEVELS = 5;

export interface DetectionResult {
  checkbox: HTMLInputElement;
  score: number;
  parentElement: HTMLElement;
}

export interface FallbackDetectionResult {
  button: HTMLElement;
  tcLinks: HTMLAnchorElement[];
}

/**
 * Returns the combined text content of an element and its nearby siblings,
 * traversing up to `MAX_PARENT_LEVELS` parent levels.
 */
function getProximityText(element: HTMLElement): string {
  let text = '';
  let current: HTMLElement | null = element;

  for (let i = 0; i < MAX_PARENT_LEVELS && current; i++) {
    const parentEl: HTMLElement | null = current.parentElement;
    if (!parentEl) break;

    // Get text from the parent and its direct children (labels, spans, etc.)
    text += ' ' + parentEl.textContent;
    current = parentEl;
  }

  return text.toLowerCase().trim();
}

/**
 * Calculates a relevance score (0–100) for a checkbox based on how many
 * T&C keywords appear in its surrounding text context.
 */
function scoreCheckbox(checkbox: HTMLInputElement): number {
  let score = 0;

  // Check the associated <label> element
  const label = checkbox.labels?.[0];
  if (label) {
    const labelText = label.textContent?.toLowerCase() ?? '';
    for (const keyword of TC_KEYWORDS) {
      if (labelText.includes(keyword)) {
        score += 20;
      }
    }
  }

  // Check aria-label attribute
  const ariaLabel = checkbox.getAttribute('aria-label')?.toLowerCase() ?? '';
  for (const keyword of TC_KEYWORDS) {
    if (ariaLabel.includes(keyword)) {
      score += 15;
    }
  }

  // Check nearby text via parent traversal
  const proximityText = getProximityText(checkbox);
  for (const keyword of TC_KEYWORDS) {
    if (proximityText.includes(keyword)) {
      score += 10;
    }
  }

  // Check if there are <a> links nearby pointing to T&C pages
  const parent = checkbox.closest('div, form, fieldset, section, label');
  if (parent) {
    const links = parent.querySelectorAll('a');
    for (const link of links) {
      const href = link.href?.toLowerCase() ?? '';
      const linkText = link.textContent?.toLowerCase() ?? '';
      for (const keyword of TC_LINK_KEYWORDS) {
        if (href.includes(keyword) || linkText.includes(keyword)) {
          score += 10;
        }
      }
    }
  }

  return Math.min(score, 100);
}

/**
 * Scans the document for checkboxes that are likely T&C agreement checkboxes.
 * Returns all checkboxes scoring at or above the threshold.
 */
export function detectTcCheckboxes(root: Document | HTMLElement = document): DetectionResult[] {
  const checkboxes = root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  const results: DetectionResult[] = [];

  for (const checkbox of checkboxes) {
    // Skip hidden or already-processed checkboxes
    if (checkbox.offsetParent === null && !checkbox.closest('[style]')) continue;
    if (checkbox.dataset.ticklyProcessed === 'true') continue;

    const score = scoreCheckbox(checkbox);

    if (score >= SCORE_THRESHOLD) {
      const parentElement = checkbox.closest('div, form, fieldset, section, label') as HTMLElement
        ?? checkbox.parentElement as HTMLElement;

      results.push({
        checkbox,
        score,
        parentElement,
      });

      checkbox.dataset.ticklyProcessed = 'true';
    }
  }

  return results;
}

/**
 * Fallback detection: finds Sign Up / Create Account buttons that have
 * nearby T&C links, even when there's no explicit checkbox.
 */
export function detectSignupWithTcLinks(root: Document | HTMLElement = document): FallbackDetectionResult[] {
  const results: FallbackDetectionResult[] = [];

  // Find buttons and submit inputs
  const buttons = root.querySelectorAll<HTMLElement>(
    'button, input[type="submit"], a[role="button"], [role="button"]'
  );

  for (const button of buttons) {
    const buttonText = button.textContent?.toLowerCase().trim() ?? '';
    const isSignup = SIGNUP_KEYWORDS.some((kw) => buttonText.includes(kw));

    if (!isSignup) continue;
    if ((button as HTMLElement).dataset.ticklyProcessed === 'true') continue;

    // Look for T&C links in the button's form or nearby container
    const container = button.closest('form, div, section') as HTMLElement | null;
    if (!container) continue;

    const links = container.querySelectorAll<HTMLAnchorElement>('a');
    const tcLinks: HTMLAnchorElement[] = [];

    for (const link of links) {
      const href = link.href?.toLowerCase() ?? '';
      const linkText = link.textContent?.toLowerCase() ?? '';
      const isTcLink = TC_LINK_KEYWORDS.some(
        (kw) => href.includes(kw) || linkText.includes(kw)
      );
      if (isTcLink) {
        tcLinks.push(link);
      }
    }

    if (tcLinks.length > 0) {
      results.push({ button, tcLinks });
      (button as HTMLElement).dataset.ticklyProcessed = 'true';
    }
  }

  return results;
}

export { SCORE_THRESHOLD };
