/**
 * @fileoverview POST /api/fetch-terms — Server-side fetch proxy for T&C pages.
 * Accepts a URL, fetches it server-side (to avoid CORS), cleans the HTML,
 * and returns clean text. Also handles PDF URLs using pdf-parse.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import pdfParse from 'pdf-parse';
import { verifyToken } from '../lib/firebase-admin';
import { checkRateLimit } from '../lib/rate-limiter';
import type { ApiResponse, FetchTermsRequest, FetchTermsResponse } from '../../shared/types';

/** Tags to completely remove (including their content) */
const REMOVE_TAGS = [
  'nav', 'header', 'footer', 'script', 'style', 'img', 'svg',
  'video', 'audio', 'iframe', 'noscript', 'canvas', 'map', 'object', 'embed',
] as const;

/**
 * Server-side HTML cleaner that uses string manipulation (no DOMParser in Node).
 */
function cleanHtml(html: string): string {
  let text = html;

  for (const tag of REMOVE_TAGS) {
    const regex = new RegExp(`<${tag}[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    text = text.replace(regex, '');
  }

  for (const tag of REMOVE_TAGS) {
    const regex = new RegExp(`<${tag}[^>]*\\/?>`, 'gi');
    text = text.replace(regex, '');
  }

  text = text.replace(/<!--[\s\S]*?-->/g, '');
  text = text.replace(/<\/(p|div|section|article|li|h[1-6]|blockquote|pre|tr)>/gi, '\n');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<[^>]+>/g, '');

  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCharCode(parseInt(dec)));

  return text
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n /g, '\n')
    .trim();
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method !== 'POST') {
    const response: ApiResponse<never> = { success: false, error: 'Method not allowed' };
    res.status(405).json(response);
    return;
  }

  try {
    // Verify Firebase JWT
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      const response: ApiResponse<never> = { success: false, error: 'Missing or invalid Authorization header' };
      res.status(401).json(response);
      return;
    }

    const token = authHeader.slice(7);
    const { uid } = await verifyToken(token);

    // Rate limit check
    const rateLimit = checkRateLimit(uid);
    if (!rateLimit.allowed) {
      const response: ApiResponse<never> = {
        success: false,
        error: `Rate limit exceeded. Try again in ${Math.ceil(rateLimit.resetInMs / 1000)} seconds.`,
      };
      res.status(429).json(response);
      return;
    }

    const body = req.body as FetchTermsRequest;
    if (!body.url) {
      const response: ApiResponse<never> = { success: false, error: 'url is required' };
      res.status(400).json(response);
      return;
    }

    // Validate URL
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(body.url);
    } catch {
      const response: ApiResponse<never> = { success: false, error: 'Invalid URL' };
      res.status(400).json(response);
      return;
    }

    // Only allow http/https URLs
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      const response: ApiResponse<never> = { success: false, error: 'Only HTTP/HTTPS URLs are supported' };
      res.status(400).json(response);
      return;
    }

    // Fetch the page
    const fetchResponse = await fetch(body.url, {
      headers: {
        'User-Agent': 'Tickly-AI/1.0 (Terms Analysis Bot)',
        Accept: 'text/html,application/xhtml+xml,application/pdf,*/*',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });

    if (!fetchResponse.ok) {
      const response: ApiResponse<never> = {
        success: false,
        error: `Failed to fetch URL: HTTP ${fetchResponse.status}`,
      };
      res.status(502).json(response);
      return;
    }

    const contentType = fetchResponse.headers.get('content-type') ?? '';
    let cleanedText: string;

    if (contentType.includes('application/pdf')) {
      // Handle PDF documents
      const buffer = Buffer.from(await fetchResponse.arrayBuffer());
      const pdfData = await pdfParse(buffer);
      cleanedText = pdfData.text.trim();
    } else {
      // Handle HTML documents
      const html = await fetchResponse.text();
      cleanedText = cleanHtml(html);
    }

    if (!cleanedText || cleanedText.length < 50) {
      const response: ApiResponse<never> = {
        success: false,
        error: 'Could not extract meaningful text from the URL',
      };
      res.status(422).json(response);
      return;
    }

    const result: FetchTermsResponse = {
      text: cleanedText,
      url: body.url,
    };

    const response: ApiResponse<FetchTermsResponse> = { success: true, data: result };
    res.status(200).json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const response: ApiResponse<never> = { success: false, error: message };
    res.status(500).json(response);
  }
}
