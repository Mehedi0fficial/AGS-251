import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth, signInWithPopup, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

const PROVISIONED_FIRESTORE_DB_ID =
  'ai-studio-diucoursehub-eba19c76-1a37-4220-bdc9-1107b39fc05f';
const firestoreDatabaseId =
  (firebaseConfig as typeof firebaseConfig & { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  PROVISIONED_FIRESTORE_DB_ID;
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

// Google Auth provider requesting least-privilege Drive file scope
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope(GOOGLE_DRIVE_SCOPE);
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = 'irharaaya@gmail.com';
export const MAX_INLINE_FILE_BYTES = 450 * 1024; // ~450 KB raw -> ~600 KB base64 (< 1 MB Firestore doc limit)
export const MAX_INLINE_DATA_CHARS = 650_000;
export const DEFAULT_MAX_DRIVE_FILE_MB = 150;

// Strictly in-memory OAuth access token cache (never stored in localStorage, sessionStorage, or Firestore)
let cachedDriveAccessToken: string | null = null;
let tokenExpiresAtMs = 0;

const accountTokenMap = new Map<string, { token: string; expiresAtMs: number; email: string }>();

export function setDriveAccessToken(token: string | null, expiresInSec = 3300): void {
  cachedDriveAccessToken = token;
  tokenExpiresAtMs = token ? Date.now() + expiresInSec * 1000 : 0;
}

export function getDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken) return null;
  if (Date.now() >= tokenExpiresAtMs) {
    cachedDriveAccessToken = null;
    tokenExpiresAtMs = 0;
    return null;
  }
  return cachedDriveAccessToken;
}

export function setAccountDriveToken(
  accountId: string,
  email: string,
  token: string,
  expiresInSec = 3300
): void {
  accountTokenMap.set(accountId, {
    token,
    email: email.toLowerCase(),
    expiresAtMs: Date.now() + expiresInSec * 1000,
  });
}

export function getAccountDriveToken(accountId: string): string | null {
  const entry = accountTokenMap.get(accountId);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAtMs) {
    accountTokenMap.delete(accountId);
    return null;
  }
  return entry.token;
}

export function getAccountDriveTokenByEmail(email: string): string | null {
  const lower = email.toLowerCase();
  for (const [id, entry] of accountTokenMap.entries()) {
    if (Date.now() >= entry.expiresAtMs) {
      accountTokenMap.delete(id);
      continue;
    }
    if (entry.email === lower) return entry.token;
  }
  return null;
}

export function clearAccountDriveToken(accountId: string): void {
  accountTokenMap.delete(accountId);
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  tokenExpiresAtMs = 0;
  accountTokenMap.clear();
}

/**
 * Triggers Google Sign-In popup requesting Drive file access so the signed-in
 * user can upload and manage large files in Google Drive directly from the site.
 */
export async function signInWithGoogleAndDrive(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken || null;
  if (token) {
    setDriveAccessToken(token);
    if (result.user.email) {
      setAccountDriveToken(`acct-${result.user.uid}`, result.user.email, token);
    }
  }
  return { user: result.user, accessToken: token };
}

let secondaryDriveApp: ReturnType<typeof initializeApp> | null = null;
function getSecondaryDriveAuth() {
  if (!secondaryDriveApp) {
    secondaryDriveApp = initializeApp(firebaseConfig, 'drive-account-connector');
  }
  return getAuth(secondaryDriveApp);
}

/**
 * Prompts Google account picker via an isolated secondary Firebase Auth instance
 * so connecting an extra Drive storage account NEVER switches or logs out the active Admin session.
 */
export async function connectDriveAccountPopup(): Promise<{
  email: string;
  displayName: string;
  accessToken: string;
}> {
  const secAuth = getSecondaryDriveAuth();
  const secondaryProvider = new GoogleAuthProvider();
  secondaryProvider.addScope(GOOGLE_DRIVE_SCOPE);
  secondaryProvider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(secAuth, secondaryProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  const email = result.user.email || '';
  const displayName = result.user.displayName || (email ? email.split('@')[0] : 'Google Drive');
  // Sign out of the isolated secondary auth immediately so only the ephemeral in-memory token remains
  void firebaseSignOut(secAuth).catch(() => {});
  if (!token) {
    throw new Error('Google Drive access permission was not granted.');
  }
  if (!email) {
    throw new Error('Could not determine Google account email.');
  }
  return { email, displayName, accessToken: token };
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
  path: string | null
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

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'meta', 'hub'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore is currently offline; showing cached/default content.');
    }
  }
}

void testConnection();
