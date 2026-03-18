/**
 * @fileoverview Large letter grade A–F badge with color coding.
 * A/B = green, C = amber, D/E/F = red. Shows flag count subtext.
 */

import type { RiskFlag, RiskScore } from '../../../shared/types';

/**
 * Creates the score badge HTML section showing the letter grade
 * and a summary of red/amber/green flag counts.
 *
 * @param riskScore - The computed risk score with grade and points
 * @param flags - Array of risk flags for counting by severity
 * @returns HTML string for the score badge section
 */
export function renderScoreBadge(riskScore: RiskScore, flags: RiskFlag[]): string {
  const gradeClass = `grade-${riskScore.grade.toLowerCase()}`;

  const redCount = flags.filter((f) => f.severity === 'RED').length;
  const amberCount = flags.filter((f) => f.severity === 'AMBER').length;
  const greenCount = flags.filter((f) => f.severity === 'GREEN').length;

  const parts: string[] = [];
  if (redCount > 0) parts.push(`${redCount} red flag${redCount !== 1 ? 's' : ''}`);
  if (amberCount > 0) parts.push(`${amberCount} amber flag${amberCount !== 1 ? 's' : ''}`);
  if (greenCount > 0) parts.push(`${greenCount} green clause${greenCount !== 1 ? 's' : ''}`);

  const subtext = parts.join(' · ') || 'No flags identified';

  return `
    <div class="tickly-score-section">
      <div class="tickly-score-badge ${gradeClass}">${riskScore.grade}</div>
      <div class="tickly-score-subtext">${subtext}</div>
    </div>
  `;
}
