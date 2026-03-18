/**
 * @fileoverview Claude API client with tool-use definition for structured JSON output.
 * Uses the Anthropic SDK to send T&C text for analysis and receive structured risk assessments.
 */

import Anthropic from '@anthropic-ai/sdk';
import type { ClaudeAnalysisOutput } from '../../shared/types';
import { SYSTEM_PROMPT } from '../prompts/system-prompt';

let anthropicInstance: Anthropic | null = null;

/** Claude model to use for analysis */
const MODEL = 'claude-sonnet-4-6-20250514';

/** Tool definition for structured T&C analysis output */
const ANALYSE_TERMS_TOOL: Anthropic.Tool = {
  name: 'analyse_terms',
  description: 'Returns structured T&C risk analysis',
  input_schema: {
    type: 'object' as const,
    required: ['summary', 'risk_score', 'flags', 'disclaimer'],
    properties: {
      summary: { type: 'string' as const, description: 'Exactly 3 sentences' },
      risk_score: {
        type: 'object' as const,
        properties: {
          grade: { type: 'string' as const, enum: ['A', 'B', 'C', 'D', 'E', 'F'] },
          points: { type: 'number' as const, minimum: 0, maximum: 100 },
        },
      },
      flags: {
        type: 'array' as const,
        items: {
          type: 'object' as const,
          required: ['category', 'severity', 'clause', 'plain_english'],
          properties: {
            category: { type: 'string' as const },
            severity: { type: 'string' as const, enum: ['RED', 'AMBER', 'GREEN'] },
            clause: { type: 'string' as const, maxLength: 150 },
            plain_english: { type: 'string' as const },
          },
        },
      },
      disclaimer: {
        type: 'string' as const,
        const: 'This analysis is for informational purposes only and does not constitute legal advice.',
      },
    },
  },
};

/**
 * Returns a singleton Anthropic client instance.
 */
function getAnthropicClient(): Anthropic {
  if (anthropicInstance) return anthropicInstance;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('Missing ANTHROPIC_API_KEY environment variable');
  }

  anthropicInstance = new Anthropic({ apiKey });
  return anthropicInstance;
}

/**
 * Analyses T&C text using Claude and returns a structured risk assessment.
 *
 * @param text - Cleaned T&C text to analyse
 * @param domain - The domain of the T&C page (for context)
 * @returns Structured analysis output from Claude
 */
export async function analyseTerms(
  text: string,
  domain: string
): Promise<{ result: ClaudeAnalysisOutput; tokenUsage: number }> {
  const client = getAnthropicClient();

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4096,
    system: SYSTEM_PROMPT,
    tools: [ANALYSE_TERMS_TOOL],
    tool_choice: { type: 'tool', name: 'analyse_terms' },
    messages: [
      {
        role: 'user',
        content: `Analyse the following Terms and Conditions from ${domain}:\n\n${text}`,
      },
    ],
  });

  // Extract the tool use result
  const toolBlock = response.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use'
  );

  if (!toolBlock) {
    throw new Error('Claude did not return a tool_use response');
  }

  const result = toolBlock.input as ClaudeAnalysisOutput;
  const tokenUsage = (response.usage.input_tokens ?? 0) + (response.usage.output_tokens ?? 0);

  return { result, tokenUsage };
}
