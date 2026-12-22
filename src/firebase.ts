import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Keep Google sign-in persisted across reloads and installed PWA launches
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence errors in restricted private/WebView contexts
});

/**
 * Detects embedded Android APK / Capacitor WebView environments where Google
 * blocks OAuth web sign-in (popup blocked or 403 disallowed_useragent).
 */
export function isEmbeddedWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (win.Capacitor?.isNativePlatform?.()) return true;
  const ua = window.navigator.userAgent || '';
  return /\bAndroid\b/i.test(ua) && /;\s*wv\)/i.test(ua);
}

export function getReadableAuthError(error: unknown): string | null {
  const code = (error as { code?: string })?.code ?? '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain not authorized (${host}). Add it in Firebase Console → Authentication → Authorized domains.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup blocked by browser — allow popups or open in Chrome.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
    return 'Google sign-in is blocked in this app window. Open the link in Chrome to backup.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error — check internet connection and try again.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google sign-in is disabled in Firebase Authentication settings.';
  }
  if (code === 'auth/user-disabled') {
    return 'This Google account is disabled for this app.';
  }
  if (isEmbeddedWebView()) {
    return 'Google blocks sign-in inside the APK. Open the web app in Chrome (Add to Home Screen) for cloud backup.';
  }
  if (code) {
    return `Sign-in failed (${code.replace('auth/', '')}). Please try again.`;
  }
  return 'Sign-in failed — please try again.';
}

export function getReadableCloudError(error: unknown): string {
  let raw = error instanceof Error ? error.message : String(error ?? '');
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      raw = parsed.error;
    }
  } catch {
    // Not JSON-wrapped
  }
  const lower = raw.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Cloud backup daily limit reached — resets tomorrow.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Cloud backup permission denied — please sign out and sign in again.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('failed to fetch')) {
    return 'Internet unavailable — counts are safe on this phone.';
  }
  if (lower.includes('unauthenticated')) {
    return 'Session expired — please sign in again.';
  }
  return 'Cloud backup failed — please try again.';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
