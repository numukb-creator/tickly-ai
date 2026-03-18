/**
 * @fileoverview Firebase initialization, Google Sign-In and Email/Password auth,
 * get current user, and get JWT token for API authentication.
 */

import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';

let firebaseApp: FirebaseApp | null = null;
let authInstance: Auth | null = null;

/** Firebase configuration from environment variables (Plasmo public env) */
const firebaseConfig = {
  apiKey: process.env.PLASMO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.PLASMO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.PLASMO_PUBLIC_FIREBASE_PROJECT_ID,
};

/**
 * Returns the Firebase app instance, initializing it if needed.
 */
function getFirebaseApp(): FirebaseApp {
  if (firebaseApp) return firebaseApp;
  firebaseApp = initializeApp(firebaseConfig);
  return firebaseApp;
}

/**
 * Returns the Firebase Auth instance.
 */
export function getFirebaseAuth(): Auth {
  if (authInstance) return authInstance;
  authInstance = getAuth(getFirebaseApp());
  return authInstance;
}

/**
 * Returns the current Firebase user, or null if not signed in.
 */
export function getCurrentUser(): User | null {
  return getFirebaseAuth().currentUser;
}

/**
 * Returns a Firebase ID token (JWT) for the current user.
 * This token is sent in the Authorization header for API requests.
 *
 * @returns JWT string, or null if not signed in
 */
export async function getIdToken(): Promise<string | null> {
  const user = getCurrentUser();
  if (!user) return null;
  return user.getIdToken();
}

/**
 * Signs in with Google using a popup window.
 *
 * @returns The signed-in Firebase User
 */
export async function signInWithGoogle(): Promise<User> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

/**
 * Signs in with email and password.
 *
 * @param email - User's email address
 * @param password - User's password
 * @returns The signed-in Firebase User
 */
export async function signInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

/**
 * Creates a new account with email and password.
 *
 * @param email - User's email address
 * @param password - User's password
 * @returns The newly created Firebase User
 */
export async function registerWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuth();
  const result = await createUserWithEmailAndPassword(auth, email, password);
  return result.user;
}

/**
 * Signs out the current user.
 */
export async function logOut(): Promise<void> {
  const auth = getFirebaseAuth();
  await signOut(auth);
}

/**
 * Subscribes to auth state changes.
 *
 * @param callback - Called with the User on sign-in, or null on sign-out
 * @returns Unsubscribe function
 */
export function onAuthChange(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, callback);
}
