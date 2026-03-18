/**
 * @fileoverview POST /api/analyse — Main analysis endpoint.
 * Verifies Firebase JWT, checks quota, looks up Supabase cache by domain+content_hash.
 * Cache HIT returns stored result. Cache MISS calls Claude API, stores result, returns it.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyToken } from '../lib/firebase-admin';
import { getSupabase } from '../lib/supabase';
import { analyseTerms } from '../lib/claude';
import { checkRateLimit } from '../lib/rate-limiter';
import type {
  AnalysisRequest,
  AnalysisResult,
  ApiResponse,
  RiskFlag,
  ClauseCategory,
  SeverityLevel,
} from '../../shared/types';

/** Extract domain from URL */
function extractDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Compute SHA-256 hash of content */
async function sha256(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Calculate risk score from flags with spec-defined scoring rules */
function calculateRiskScore(flags: RiskFlag[]): { grade: string; points: number } {
  let points = 100;

  for (const flag of flags) {
    if (flag.severity === 'RED') points -= 15;
    else if (flag.severity === 'AMBER') points -= 5;
  }

  points = Math.max(0, points);

  // Apply caps for specific red-severity categories
  const hasArbitrationRed = flags.some(
    (f) => f.category === 'ARBITRATION' && f.severity === 'RED'
  );
  const hasIpOwnershipRed = flags.some(
    (f) => f.category === 'IP_OWNERSHIP' && f.severity === 'RED'
  );

  if (hasArbitrationRed && points > 55) points = 55;
  if (hasIpOwnershipRed && points > 60) points = 60;

  // Determine grade
  let grade: string;
  if (points >= 90) grade = 'A';
  else if (points >= 75) grade = 'B';
  else if (points >= 60) grade = 'C';
  else if (points >= 45) grade = 'D';
  else if (points >= 25) grade = 'E';
  else grade = 'F';

  return { grade, points };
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
    const { uid, email } = await verifyToken(token);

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

    // Parse request body
    const body = req.body as AnalysisRequest;
    if (!body.url && !body.text) {
      const response: ApiResponse<never> = { success: false, error: 'url or text is required' };
      res.status(400).json(response);
      return;
    }

    const supabase = getSupabase();

    // Check user quota
    const { data: userRow } = await supabase
      .from('users')
      .select('tier, analyses_this_month, month_reset_at')
      .eq('firebase_uid', uid)
      .single();

    if (!userRow) {
      // Create user if not exists
      await supabase.from('users').insert({
        firebase_uid: uid,
        email,
        tier: 'free',
        analyses_this_month: 0,
      });
    }

    const tier = userRow?.tier ?? 'free';
    const analysesThisMonth = userRow?.analyses_this_month ?? 0;

    // Check monthly reset
    if (userRow?.month_reset_at && new Date(userRow.month_reset_at as string) <= new Date()) {
      await supabase
        .from('users')
        .update({
          analyses_this_month: 0,
          month_reset_at: new Date(
            new Date().getFullYear(),
            new Date().getMonth() + 1,
            1
          ).toISOString(),
        })
        .eq('firebase_uid', uid);
    }

    // Enforce free tier quota (5 per month)
    if (tier === 'free' && analysesThisMonth >= 5) {
      const response: ApiResponse<never> = {
        success: false,
        error: 'Monthly analysis quota exceeded. Upgrade to Pro for unlimited analyses.',
      };
      res.status(403).json(response);
      return;
    }

    const domain = extractDomain(body.url);
    const text = body.text ?? '';
    const contentHash = await sha256(text || body.url);

    // Cache lookup
    const { data: cached } = await supabase
      .from('analyses')
      .select('result')
      .eq('domain', domain)
      .eq('content_hash', contentHash)
      .gt('expires_at', new Date().toISOString())
      .single();

    if (cached?.result) {
      const result = cached.result as AnalysisResult;
      result.from_cache = true;

      const response: ApiResponse<AnalysisResult> = { success: true, data: result };
      res.status(200).json(response);
      return;
    }

    // Cache MISS — call Claude API
    if (!text) {
      const response: ApiResponse<never> = {
        success: false,
        error: 'Text content is required for analysis. Use /api/fetch-terms first.',
      };
      res.status(400).json(response);
      return;
    }

    const { result: claudeResult, tokenUsage } = await analyseTerms(text, domain);

    // Build flags with IDs
    const flags: RiskFlag[] = claudeResult.flags.map((f, i) => ({
      id: `flag-${i}`,
      clause: f.clause,
      plain_english: f.plain_english,
      category: f.category as ClauseCategory,
      severity: f.severity as SeverityLevel,
    }));

    // Recalculate score server-side for consistency
    const riskScore = calculateRiskScore(flags);

    const analysisResult: AnalysisResult = {
      domain,
      risk_score: {
        grade: riskScore.grade as AnalysisResult['risk_score']['grade'],
        points: riskScore.points,
      },
      summary: claudeResult.summary,
      flags,
      disclaimer:
        'This analysis is for informational purposes only and does not constitute legal advice.',
      analysed_at: new Date().toISOString(),
      from_cache: false,
    };

    // Estimate cost (Claude Sonnet ~$3/$15 per M tokens input/output)
    const costGbp = (tokenUsage / 1_000_000) * 15 * 0.79;

    // Store in cache
    await supabase.from('analyses').upsert({
      domain,
      content_hash: contentHash,
      url: body.url,
      result: analysisResult,
      token_usage: tokenUsage,
      cost_gbp: costGbp,
    });

    // Increment user's analysis count
    await supabase
      .from('users')
      .update({ analyses_this_month: analysesThisMonth + 1 })
      .eq('firebase_uid', uid);

    const response: ApiResponse<AnalysisResult> = { success: true, data: analysisResult };
    res.status(200).json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    const response: ApiResponse<never> = { success: false, error: message };
    res.status(500).json(response);
  }
}
