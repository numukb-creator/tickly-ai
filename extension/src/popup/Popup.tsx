/**
 * @fileoverview Extension toolbar popup. Shows user email, tier badge (Free/Pro),
 * analyses used this month, upgrade/manage billing button. Login/logout flow.
 */

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  getCurrentUser,
  signInWithGoogle,
  signInWithEmail,
  registerWithEmail,
  logOut,
  onAuthChange,
} from '../auth/firebase';
import { checkQuota, formatQuotaText, type QuotaStatus } from '../auth/quota';
import './popup.css';

/** Free tier monthly limit */
const FREE_TIER_LIMIT = 5;

/**
 * Main popup component rendered when the user clicks the extension icon.
 */
function Popup(): JSX.Element {
  const [user, setUser] = useState<User | null>(null);
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthChange(async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const quotaStatus = await checkQuota();
          setQuota(quotaStatus);
        } catch {
          // Quota check failed — show user info without quota
        }
      } else {
        setQuota(null);
      }
      setLoading(false);
    });

    // Check initial state
    const currentUser = getCurrentUser();
    if (currentUser) {
      setUser(currentUser);
    }

    return unsubscribe;
  }, []);

  const handleGoogleSignIn = async (): Promise<void> => {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    }
  };

  const handleEmailAuth = async (): Promise<void> => {
    setError(null);
    if (!email || !password) {
      setError('Email and password are required');
      return;
    }
    try {
      if (showRegister) {
        await registerWithEmail(email, password);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const handleLogout = async (): Promise<void> => {
    setError(null);
    try {
      await logOut();
      setUser(null);
      setQuota(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logout failed');
    }
  };

  const handleUpgrade = (): void => {
    chrome.runtime.sendMessage({ type: 'UPGRADE_REQUEST' });
  };

  if (loading) {
    return (
      <div className="popup-container">
        <div className="popup-header">
          <span className="popup-logo">T&#10003;</span>
          <span className="popup-title">Tickly AI</span>
        </div>
        <div className="popup-loading">
          <div className="popup-spinner" />
        </div>
      </div>
    );
  }

  // Not signed in — show login form
  if (!user) {
    return (
      <div className="popup-container">
        <div className="popup-header">
          <span className="popup-logo">T&#10003;</span>
          <span className="popup-title">Tickly AI</span>
        </div>

        <div className="popup-login-form">
          <input
            type="email"
            className="popup-input"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            className="popup-input"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="popup-btn popup-btn-login" onClick={handleEmailAuth}>
            {showRegister ? 'Create Account' : 'Sign In'}
          </button>
        </div>

        <button className="popup-btn popup-btn-google" onClick={handleGoogleSignIn}>
          Sign in with Google
        </button>

        <button
          className="popup-btn popup-btn-manage"
          onClick={() => setShowRegister(!showRegister)}
          style={{ marginTop: '8px' }}
        >
          {showRegister ? 'Already have an account? Sign in' : "Don't have an account? Register"}
        </button>

        {error && <div className="popup-error">{error}</div>}

        <div className="popup-footer">
          Analyse T&amp;Cs before you agree
        </div>
      </div>
    );
  }

  // Signed in — show user info and quota
  const tierClass = quota?.tier === 'pro' ? 'tier-pro' : 'tier-free';
  const tierLabel = quota?.tier === 'pro' ? 'Pro' : 'Free';
  const quotaText = quota ? formatQuotaText(quota) : 'Loading...';

  const usedPercentage = quota
    ? quota.tier === 'pro'
      ? 100
      : Math.min(100, (quota.used / FREE_TIER_LIMIT) * 100)
    : 0;

  let fillClass = '';
  if (quota && quota.tier !== 'pro') {
    if (quota.used >= FREE_TIER_LIMIT) fillClass = 'at-limit';
    else if (quota.used >= FREE_TIER_LIMIT - 1) fillClass = 'near-limit';
  }

  return (
    <div className="popup-container">
      <div className="popup-header">
        <span className="popup-logo">T&#10003;</span>
        <span className="popup-title">Tickly AI</span>
      </div>

      <div className="popup-user-info">
        <div className="popup-email">{user.email}</div>
        <span className={`popup-tier-badge ${tierClass}`}>{tierLabel}</span>
      </div>

      <div className="popup-quota">
        <div className="popup-quota-text">{quotaText}</div>
        {quota?.tier !== 'pro' && (
          <div className="popup-quota-bar">
            <div
              className={`popup-quota-fill ${fillClass}`}
              style={{ width: `${usedPercentage}%` }}
            />
          </div>
        )}
      </div>

      <div className="popup-actions">
        {quota?.tier !== 'pro' && (
          <button className="popup-btn popup-btn-upgrade" onClick={handleUpgrade}>
            Upgrade to Pro — £4.99/month
          </button>
        )}
        {quota?.tier === 'pro' && (
          <button className="popup-btn popup-btn-manage" onClick={handleUpgrade}>
            Manage Billing
          </button>
        )}
        <button className="popup-btn popup-btn-logout" onClick={handleLogout}>
          Sign Out
        </button>
      </div>

      {error && <div className="popup-error">{error}</div>}

      <div className="popup-footer">
        Analyse T&amp;Cs before you agree
      </div>
    </div>
  );
}

export default Popup;
