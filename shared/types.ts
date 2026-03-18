/**
 * @fileoverview Shared TypeScript types used by both the Tickly AI browser extension and backend API.
 * Defines the core domain models for risk analysis, user profiles, and API communication.
 */

export type SeverityLevel = 'RED' | 'AMBER' | 'GREEN';
export type RiskGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type UserTier = 'free' | 'pro';

export type ClauseCategory =
  | 'DATA_SELLING'
  | 'AUTO_RENEWAL'
  | 'ARBITRATION'
  | 'IP_OWNERSHIP'
  | 'LIABILITY'
  | 'GOVT_SHARING'
  | 'AD_TRACKING'
  | 'TERMINATION'
  | 'CONTENT_RIGHTS'
  | 'THIRD_PARTY';

export interface RiskFlag {
  id: string;
  clause: string;
  plain_english: string;
  category: ClauseCategory;
  severity: SeverityLevel;
}

export interface RiskScore {
  grade: RiskGrade;
  points: number;
}

export interface AnalysisResult {
  domain: string;
  risk_score: RiskScore;
  summary: string;
  flags: RiskFlag[];
  disclaimer: string;
  analysed_at: string;
  from_cache: boolean;
}

export interface AnalysisRequest {
  url: string;
  text?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  tier: UserTier;
  analyses_this_month: number;
  month_reset_at: string;
  stripe_customer_id?: string;
}

export type PanelState = 'LOADING' | 'RESULT' | 'QUOTA_HIT' | 'ERROR';

/** Message types for communication between content script, background worker, and popup */
export type MessageType =
  | 'TC_DETECTED'
  | 'ANALYSE_REQUEST'
  | 'ANALYSIS_RESULT'
  | 'ANALYSIS_ERROR'
  | 'GET_AUTH_STATE'
  | 'AUTH_STATE'
  | 'LOGIN'
  | 'LOGOUT';

export interface ExtensionMessage {
  type: MessageType;
  payload?: unknown;
}

export interface TcDetectedPayload {
  url: string;
  checkboxSelector: string;
}

export interface AnalyseRequestPayload {
  url: string;
  text?: string;
}

export interface FetchTermsRequest {
  url: string;
}

export interface FetchTermsResponse {
  text: string;
  url: string;
}

export interface CheckoutSessionRequest {
  firebaseUid: string;
}

export interface CheckoutSessionResponse {
  sessionUrl: string;
}

/** Raw Claude API tool output before post-processing */
export interface ClaudeAnalysisOutput {
  summary: string;
  risk_score: {
    grade: RiskGrade;
    points: number;
  };
  flags: Array<{
    category: string;
    severity: SeverityLevel;
    clause: string;
    plain_english: string;
  }>;
  disclaimer: string;
}
