/**
 * @fileoverview Firebase Admin SDK initialization for JWT verification.
 * Verifies Firebase ID tokens sent from the browser extension.
 */

import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

let firebaseApp: App | null = null;

/**
 * Returns the Firebase Admin app instance, initializing it if needed.
 */
function getFirebaseApp(): App {
  if (firebaseApp) return firebaseApp;

  const existingApps = getApps();
  if (existingApps.length > 0) {
    firebaseApp = existingApps[0];
    return firebaseApp;
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Missing Firebase Admin environment variables');
  }

  firebaseApp = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  });

  return firebaseApp;
}

/**
 * Returns the Firebase Auth instance for token verification.
 */
export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseApp());
}

/**
 * Verifies a Firebase ID token and returns the decoded token data.
 *
 * @param idToken - The Firebase JWT token from the Authorization header
 * @returns Decoded token containing uid, email, etc.
 * @throws Error if the token is invalid or expired
 */
export async function verifyToken(idToken: string): Promise<{ uid: string; email: string }> {
  const auth = getFirebaseAuth();
  const decoded = await auth.verifyIdToken(idToken);

  return {
    uid: decoded.uid,
    email: decoded.email ?? '',
  };
}
