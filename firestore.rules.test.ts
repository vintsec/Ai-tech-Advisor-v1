/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Maps each adversarial payload from security_spec.md to the exact rule invariant
 * enforced in firestore.rules for /user_queries/{queryId} and /admins/{adminId}.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'create' | 'get' | 'list' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow Field / Answer Injection',
    operation: 'create',
    path: '/user_queries/q_test_001',
    auth: null,
    payload: {
      queryText: 'Next.js or Remix?',
      source: 'custom',
      charCount: 17,
      sessionId: 'sess_12345678',
      createdAt: 'REQUEST_TIME',
      answer: 'AI answer must never be stored',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "data.keys().hasOnly(['queryText', 'source', 'charCount', 'sessionId', 'createdAt'])",
  },
  {
    id: 2,
    name: 'Oversized Denial-of-Wallet String',
    operation: 'create',
    path: '/user_queries/q_test_002',
    auth: null,
    payload: {
      queryText: 'x'.repeat(4001),
      source: 'custom',
      charCount: 4001,
      sessionId: 'sess_12345678',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.queryText.size() <= 4000',
  },
  {
    id: 3,
    name: 'Empty Query String',
    operation: 'create',
    path: '/user_queries/q_test_003',
    auth: null,
    payload: {
      queryText: '',
      source: 'custom',
      charCount: 0,
      sessionId: 'sess_12345678',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.queryText.size() >= 1',
  },
  {
    id: 4,
    name: 'Invalid Source Enum',
    operation: 'create',
    path: '/user_queries/q_test_004',
    auth: null,
    payload: {
      queryText: 'Best DB?',
      source: 'injected_bot',
      charCount: 8,
      sessionId: 'sess_12345678',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "data.source in ['custom', 'starter_prompt', 'example_scenario']",
  },
  {
    id: 5,
    name: 'Mismatched charCount',
    operation: 'create',
    path: '/user_queries/q_test_005',
    auth: null,
    payload: {
      queryText: 'Best DB?',
      source: 'custom',
      charCount: 999,
      sessionId: 'sess_12345678',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.charCount is number && data.charCount == data.queryText.size()',
  },
  {
    id: 6,
    name: 'Client-Forged Timestamp',
    operation: 'create',
    path: '/user_queries/q_test_006',
    auth: null,
    payload: {
      queryText: 'Best DB?',
      source: 'custom',
      charCount: 8,
      sessionId: 'sess_12345678',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.createdAt is timestamp',
  },
  {
    id: 7,
    name: 'Poisoned Document ID',
    operation: 'create',
    path: `/user_queries/${'a'.repeat(150)}`,
    auth: null,
    payload: {
      queryText: 'Best DB?',
      source: 'custom',
      charCount: 8,
      sessionId: 'sess_12345678',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(queryId)',
  },
  {
    id: 8,
    name: 'Malformed sessionId',
    operation: 'create',
    path: '/user_queries/q_test_008',
    auth: null,
    payload: {
      queryText: 'Best DB?',
      source: 'custom',
      charCount: 8,
      sessionId: '<script>alert(1)</script>',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "data.sessionId.matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 9,
    name: 'Unauthorized Read / Scraping (list)',
    operation: 'list',
    path: '/user_queries',
    auth: { uid: 'regular_user_1', email: 'user@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if isSignedIn() && isAdmin()',
  },
  {
    id: 10,
    name: 'Unverified Admin Email Spoof',
    operation: 'list',
    path: '/user_queries',
    auth: { uid: 'attacker_uid', email: 'vinay.wagaralkar@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'request.auth.token.email_verified == true',
  },
  {
    id: 11,
    name: 'History Tampering (update)',
    operation: 'update',
    path: '/user_queries/q_test_001',
    auth: { uid: 'admin_uid', email: 'vinay.wagaralkar@gmail.com', email_verified: true },
    payload: { queryText: 'Tampered query' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow update: if false',
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Escalation',
    operation: 'create',
    path: '/admins/attacker_uid',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: { role: 'admin', createdAt: 'REQUEST_TIME' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow list, create, update, delete: if false',
  },
];
