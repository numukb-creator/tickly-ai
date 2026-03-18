/**
 * @fileoverview Extracts the most likely T&C URL from matched checkbox parent elements.
 * Finds <a> tags whose innerText or href matches T&C keywords and returns the best match.
 */

/** Keywords used to identify T&C-related links */
const TC_URL_KEYWORDS = [
  'terms',
  'conditions',
  'privacy',
  'policy',
  'tos',
  'eula',
  'legal',
  'agreement',
  'terms-of-service',
  'terms-of-use',
  'privacy-policy',
  'terms_of_service',
  'terms_of_use',
  'privacy_policy',
] as const;

/** Priority order for URL matching — higher index = higher priority */
const PRIORITY_KEYWORDS = [
  'terms-of-service',
  'terms-of-use',
  'terms_of_service',
  'terms_of_use',
  'terms and conditions',
  'terms of service',
  'terms of use',
  'terms',
  'tos',
  'privacy-policy',
  'privacy_policy',
  'privacy policy',
  'privacy',
  'eula',
  'legal',
  'agreement',
  'conditions',
  'policy',
] as const;

interface ExtractedLink {
  url: string;
  text: string;
  score: number;
}

/**
 * Scores a link based on how strongly it matches T&C content.
 * Higher scores indicate a more likely T&C link.
 */
function scoreLink(href: string, text: string): number {
  const normalizedHref = href.toLowerCase();
  const normalizedText = text.toLowerCase().trim();
  let score = 0;

  for (let i = 0; i < PRIORITY_KEYWORDS.length; i++) {
    const keyword = PRIORITY_KEYWORDS[i];
    if (normalizedHref.includes(keyword)) {
      score += (PRIORITY_KEYWORDS.length - i) * 2;
    }
    if (normalizedText.includes(keyword)) {
      score += (PRIORITY_KEYWORDS.length - i) * 3;
    }
  }

  // Bonus for links that look like standalone T&C pages
  if (normalizedHref.match(/\/terms\/?$/)) score += 20;
  if (normalizedHref.match(/\/privacy\/?$/)) score += 15;
  if (normalizedHref.match(/\/tos\/?$/)) score += 20;
  if (normalizedHref.match(/\/eula\/?$/)) score += 15;

  return score;
}

/**
 * Extracts the most likely T&C URL from a given parent element.
 * Scans all <a> tags within the element and scores them for relevance.
 *
 * @param parentElement - The container element around the detected checkbox
 * @returns The URL of the most likely T&C page, or null if none found
 */
export function extractTcUrl(parentElement: HTMLElement): string | null {
  const links = parentElement.querySelectorAll<HTMLAnchorElement>('a');
  const candidates: ExtractedLink[] = [];

  for (const link of links) {
    const href = link.href;
    const text = link.textContent ?? '';

    // Skip empty or javascript: links
    if (!href || href.startsWith('javascript:') || href === '#') continue;

    const hrefLower = href.toLowerCase();
    const textLower = text.toLowerCase();

    // Check if the link is T&C-related
    const isRelevant = TC_URL_KEYWORDS.some(
      (kw) => hrefLower.includes(kw) || textLower.includes(kw)
    );

    if (isRelevant) {
      candidates.push({
        url: href,
        text,
        score: scoreLink(href, text),
      });
    }
  }

  if (candidates.length === 0) return null;

  // Sort by score descending and return the best match
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].url;
}

/**
 * Extracts all T&C URLs from a parent element (for cases where there
 * are multiple documents, e.g., Terms of Service AND Privacy Policy).
 *
 * @param parentElement - The container element around the detected checkbox
 * @returns Array of unique T&C URLs, sorted by relevance
 */
export function extractAllTcUrls(parentElement: HTMLElement): string[] {
  const links = parentElement.querySelectorAll<HTMLAnchorElement>('a');
  const candidates: ExtractedLink[] = [];

  for (const link of links) {
    const href = link.href;
    const text = link.textContent ?? '';

    if (!href || href.startsWith('javascript:') || href === '#') continue;

    const hrefLower = href.toLowerCase();
    const textLower = text.toLowerCase();

    const isRelevant = TC_URL_KEYWORDS.some(
      (kw) => hrefLower.includes(kw) || textLower.includes(kw)
    );

    if (isRelevant) {
      candidates.push({
        url: href,
        text,
        score: scoreLink(href, text),
      });
    }
  }

  // Deduplicate by URL and sort by score
  const seen = new Set<string>();
  const unique: ExtractedLink[] = [];
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    if (!seen.has(candidate.url)) {
      seen.add(candidate.url);
      unique.push(candidate);
    }
  }

  return unique.map((c) => c.url);
}
