import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAP_ADMIN_EMAIL = 'vinay.wagaralkar@gmail.com';
export const USER_QUERIES_COLLECTION = 'user_queries';

// Blueprint-synchronized schema constants (verbatim from firebase-blueprint.json)
export const MAX_QUERY_LENGTH = 4000;
export const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export type QuerySource = 'custom' | 'starter_prompt' | 'example_scenario';

export interface StoredUserQuery {
  id: string;
  queryText: string;
  source: QuerySource;
  charCount: number;
  sessionId: string;
  createdAt: Timestamp | null;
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

// Mandatory startup connectivity check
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

// Anonymous session ID for grouping queries in analytics without storing PII
const SESSION_STORAGE_KEY = 'dev_advisor_session_id_v1';
let memorySessionId: string | null = null;

function generateSessionId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `sess_${hex}`;
}

export function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && SESSION_ID_REGEX.test(existing)) {
      return existing;
    }
    const created = generateSessionId();
    sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    if (!memorySessionId || !SESSION_ID_REGEX.test(memorySessionId)) {
      memorySessionId = generateSessionId();
    }
    return memorySessionId;
  }
}

const QUOTA_EXCEEDED_KEY = 'dev_firestore_quota_exceeded';

/**
 * Persists strictly the user's query (never the AI answer) to Firestore.
 * Programmatically enforces firebase-blueprint.json schema boundaries before write.
 */
export async function logUserQuery(
  rawQueryText: string,
  source: QuerySource
): Promise<void> {
  try {
    if (localStorage.getItem(QUOTA_EXCEEDED_KEY) === 'true') {
      return;
    }
  } catch {
    // ignore
  }

  const sanitized = rawQueryText.trim().slice(0, MAX_QUERY_LENGTH);
  if (sanitized.length === 0) return;

  const validSource: QuerySource =
    source === 'starter_prompt' || source === 'example_scenario' ? source : 'custom';

  const sessionId = getOrCreateSessionId();

  try {
    await addDoc(collection(db, USER_QUERIES_COLLECTION), {
      queryText: sanitized,
      source: validSource,
      charCount: sanitized.length,
      sessionId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('quota') || msg.includes('resource-exhausted') || msg.includes('Free daily write units')) {
      try {
        localStorage.setItem(QUOTA_EXCEEDED_KEY, 'true');
      } catch {
        // ignore
      }
      console.warn(
        'Firestore quota exceeded. Free daily write quota reached. Further Firestore writes are disabled. Upgrade your database at:',
        'https://console.firebase.google.com/project/athletic-shade-bg33w/firestore/databases/ai-studio-remixdevaitechst-24ad90dd-0f6c-4606-bb3b-6e24a0bf2a60/data?openUpgradeDialog=true'
      );
      return;
    }
    handleFirestoreError(error, OperationType.CREATE, USER_QUERIES_COLLECTION);
  }
}

export async function deleteStoredQuery(queryId: string): Promise<void> {
  const docPath = `${USER_QUERIES_COLLECTION}/${queryId}`;
  try {
    await deleteDoc(doc(db, USER_QUERIES_COLLECTION, queryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  const adminDocPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    // Non-admins reading their own missing admin doc may be denied if not present
    console.warn('Admin check note:', error instanceof Error ? error.message : String(error));
    return false;
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export function getQuotaUpgradeUrl(): string {
  return `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;
}
