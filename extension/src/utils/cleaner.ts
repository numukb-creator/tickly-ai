/**
 * @fileoverview Strips HTML to clean legal text. Removes navigation, headers, footers,
 * scripts, styles, images, and ads. Keeps paragraphs, lists, headings, sections, and articles.
 * Converts the remaining content to plain text.
 */

/** Tags to completely remove (including their content) */
const REMOVE_TAGS = [
  'nav',
  'header',
  'footer',
  'script',
  'style',
  'img',
  'svg',
  'video',
  'audio',
  'iframe',
  'noscript',
  'canvas',
  'map',
  'object',
  'embed',
] as const;

/** Class/ID patterns that indicate non-content elements (ads, navigation, etc.) */
const NOISE_PATTERNS = [
  /nav/i,
  /menu/i,
  /sidebar/i,
  /footer/i,
  /header/i,
  /banner/i,
  /advert/i,
  /cookie/i,
  /popup/i,
  /modal/i,
  /social/i,
  /share/i,
  /comment/i,
  /related/i,
  /recommend/i,
];

/**
 * Cleans raw HTML by stripping non-content elements and converting to plain text.
 *
 * @param html - Raw HTML string from a T&C page
 * @returns Clean plain text suitable for AI analysis
 */
export function cleanHtml(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  // Remove unwanted tags entirely
  for (const tag of REMOVE_TAGS) {
    const elements = doc.querySelectorAll(tag);
    for (const el of elements) {
      el.remove();
    }
  }

  // Remove elements with noisy class names or IDs
  const allElements = doc.querySelectorAll('*');
  for (const el of allElements) {
    const className = el.className?.toString() ?? '';
    const id = el.id ?? '';
    const combined = `${className} ${id}`;

    if (NOISE_PATTERNS.some((pattern) => pattern.test(combined))) {
      // Only remove if it's not a main content container
      const tag = el.tagName.toLowerCase();
      if (!['main', 'article', 'section', 'p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
        el.remove();
      }
    }
  }

  // Extract text from the remaining content
  const body = doc.body;
  if (!body) return '';

  const text = extractText(body);

  // Clean up whitespace
  return text
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n /g, '\n')
    .trim();
}

/**
 * Recursively extracts text from content-bearing elements,
 * preserving paragraph and heading structure.
 */
function extractText(element: Element): string {
  const parts: string[] = [];

  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent?.trim();
      if (text) parts.push(text);
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();

      // Block-level elements get newlines
      const blockTags = ['p', 'div', 'section', 'article', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'tr'];
      const isBlock = blockTags.includes(tag);

      const innerText = extractText(el);
      if (innerText) {
        if (isBlock) {
          parts.push('\n' + innerText + '\n');
        } else {
          parts.push(innerText);
        }
      }
    }
  }

  return parts.join(' ');
}

/**
 * Server-side HTML cleaner that works with string manipulation
 * instead of DOMParser (for Node.js / Vercel Edge Functions).
 *
 * @param html - Raw HTML string
 * @returns Clean plain text
 */
export function cleanHtmlServer(html: string): string {
  let text = html;

  // Remove unwanted tags and their content
  for (const tag of REMOVE_TAGS) {
    const regex = new RegExp(`<${tag}[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    text = text.replace(regex, '');
  }

  // Remove self-closing versions
  for (const tag of REMOVE_TAGS) {
    const regex = new RegExp(`<${tag}[^>]*\\/?>`, 'gi');
    text = text.replace(regex, '');
  }

  // Remove HTML comments
  text = text.replace(/<!--[\s\S]*?-->/g, '');

  // Replace block elements with newlines
  text = text.replace(/<\/(p|div|section|article|li|h[1-6]|blockquote|pre|tr)>/gi, '\n');
  text = text.replace(/<br\s*\/?>/gi, '\n');

  // Remove all remaining HTML tags
  text = text.replace(/<[^>]+>/g, '');

  // Decode HTML entities
  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec)));

  // Clean up whitespace
  return text
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n /g, '\n')
    .trim();
}
