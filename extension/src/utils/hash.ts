/**
 * @fileoverview SHA-256 content fingerprinting for cache keys.
 * Uses the Web Crypto API (available in both browser and Vercel Edge runtime).
 */

/**
 * Computes a SHA-256 hash of the given text content.
 * Used to generate cache keys for T&C analysis results.
 *
 * @param content - The text content to hash
 * @returns Hex-encoded SHA-256 hash string
 */
export async function sha256(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generates a cache key from a domain and content hash.
 * The cache key format is: `{domain}:{contentHash}`
 *
 * @param domain - The domain of the T&C page
 * @param contentHash - SHA-256 hash of the cleaned T&C text
 * @returns Combined cache key string
 */
export function makeCacheKey(domain: string, contentHash: string): string {
  return `${domain}:${contentHash}`;
}

/**
 * Extracts the domain from a URL string.
 *
 * @param url - Full URL string
 * @returns Domain portion of the URL
 */
export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
