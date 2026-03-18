/**
 * @fileoverview Splits text into API-safe chunks with overlap.
 * Default chunk size is 3000 tokens (~12000 chars) with 200 token (~800 char) overlap
 * to ensure context continuity between chunks.
 */

/** Approximate characters per token for English text */
const CHARS_PER_TOKEN = 4;

/** Default maximum tokens per chunk */
const DEFAULT_MAX_TOKENS = 3000;

/** Default overlap tokens between chunks */
const DEFAULT_OVERLAP_TOKENS = 200;

export interface ChunkOptions {
  maxTokens?: number;
  overlapTokens?: number;
}

export interface TextChunk {
  index: number;
  text: string;
  estimatedTokens: number;
}

/**
 * Estimates the token count for a given text string.
 * Uses a simple character-based heuristic (4 chars ≈ 1 token).
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Splits text into overlapping chunks that fit within the API token limit.
 * Tries to split at sentence boundaries to preserve readability.
 *
 * @param text - The full text to split
 * @param options - Configuration for chunk size and overlap
 * @returns Array of text chunks with metadata
 */
export function chunkText(text: string, options: ChunkOptions = {}): TextChunk[] {
  const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
  const overlapTokens = options.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;

  const maxChars = maxTokens * CHARS_PER_TOKEN;
  const overlapChars = overlapTokens * CHARS_PER_TOKEN;

  // If the text fits in a single chunk, return it directly
  if (text.length <= maxChars) {
    return [
      {
        index: 0,
        text,
        estimatedTokens: estimateTokens(text),
      },
    ];
  }

  const chunks: TextChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);

    // Try to break at a sentence boundary
    if (end < text.length) {
      const searchStart = Math.max(end - 500, start);
      const searchRegion = text.slice(searchStart, end);

      // Look for the last sentence-ending punctuation
      const sentenceEndMatch = searchRegion.match(/.*[.!?]\s/s);
      if (sentenceEndMatch) {
        end = searchStart + sentenceEndMatch[0].length;
      } else {
        // Fall back to paragraph break
        const lastNewline = text.lastIndexOf('\n', end);
        if (lastNewline > start + maxChars * 0.5) {
          end = lastNewline + 1;
        }
      }
    }

    const chunkText = text.slice(start, end).trim();
    if (chunkText.length > 0) {
      chunks.push({
        index,
        text: chunkText,
        estimatedTokens: estimateTokens(chunkText),
      });
      index++;
    }

    // Move start forward, accounting for overlap
    start = end - overlapChars;

    // Prevent infinite loops
    if (start >= text.length || end === start + overlapChars) break;
  }

  return chunks;
}
