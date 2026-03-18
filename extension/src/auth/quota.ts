/**
 * @fileoverview Functions to check user's quota status and increment usage counter.
 * Communicates with the backend API to fetch user profile data.
 */

import type { ApiResponse, UserProfile, UserTier } from '../../../shared/types';
import { getIdToken } from './firebase';

/** Backend API base URL */
const BACKEND_URL = process.env.PLASMO_PUBLIC_BACKEND_URL ?? 'http://localhost:3000';

/** Free tier monthly analysis limit */
const FREE_TIER_LIMIT = 5;

export interface QuotaStatus {
  tier: UserTier;
  used: number;
  limit: number;
  remaining: number;
  canAnalyse: boolean;
}

/**
 * Fetches the current user's profile from the backend.
 *
 * @returns User profile data, or null if not authenticated
 */
export async function getUserProfile(): Promise<UserProfile | null> {
  const token = await getIdToken();
  if (!token) return null;

  try {
    const response = await fetch(`${BACKEND_URL}/api/analyse`, {
      method: 'OPTIONS',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    // If we can't fetch profile, return null rather than throwing
    if (!response.ok) return null;

    const data = (await response.json()) as ApiResponse<UserProfile>;
    return data.data ?? null;
  } catch {
    return null;
  }
}

/**
 * Checks the current user's quota status.
 *
 * @returns Quota information including remaining analyses
 */
export async function checkQuota(): Promise<QuotaStatus> {
  const profile = await getUserProfile();

  if (!profile) {
    return {
      tier: 'free',
      used: 0,
      limit: FREE_TIER_LIMIT,
      remaining: FREE_TIER_LIMIT,
      canAnalyse: false, // Not authenticated
    };
  }

  const limit = profile.tier === 'pro' ? Infinity : FREE_TIER_LIMIT;
  const remaining = Math.max(0, limit - profile.analyses_this_month);

  return {
    tier: profile.tier,
    used: profile.analyses_this_month,
    limit: profile.tier === 'pro' ? -1 : FREE_TIER_LIMIT, // -1 = unlimited
    remaining: profile.tier === 'pro' ? -1 : remaining,
    canAnalyse: profile.tier === 'pro' || remaining > 0,
  };
}

/**
 * Returns a human-readable string describing the user's quota status.
 */
export function formatQuotaText(status: QuotaStatus): string {
  if (status.tier === 'pro') {
    return 'Unlimited analyses (Pro)';
  }
  return `${status.used} of ${FREE_TIER_LIMIT} used this month`;
}
