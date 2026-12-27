/**
 * Configurable Firebase Web SDK settings for OFFROAD ADVENTURE 3D.
 *
 * Leave apiKey / projectId empty to run seamlessly in offline/localStorage mode.
 * To enable live Google Sign-In, Firestore Cloud Save, and global Leaderboard:
 *   1. Create a Firebase project at https://console.firebase.google.com
 *   2. Enable Authentication -> Sign-in method -> Google
 *   3. Create a Cloud Firestore database
 *   4. Paste your Web App config values below (or set VITE_FIREBASE_* env vars).
 */
const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '',
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}
