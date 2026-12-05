import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Timestamp,
} from 'firebase/firestore';
import {
  Download,
  LogIn,
  LogOut,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  auth,
  checkIsAdmin,
  db,
  deleteStoredQuery,
  getQuotaUpgradeUrl,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutAdmin,
  USER_QUERIES_COLLECTION,
  type QuerySource,
  type StoredUserQuery,
} from '../lib/firebase';

interface QueryAnalyticsModalProps {
  open: boolean;
  onClose: () => void;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'which', 'should',
  'need', 'build', 'building', 'using', 'would', 'about', 'into', 'have', 'your',
  'best', 'want', 'make', 'more', 'than', 'they', 'them', 'will', 'when', 'where',
  'how', 'can', 'use', 'app', 'site', 'give', 'help', 'first', 'most', 'some',
]);

function formatTimestamp(ts: Timestamp | null): string {
  if (!ts) return 'Pending...';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Unknown';
  }
}

function escapeCsvCell(val: string): string {
  const escaped = val.replace(/"/g, '""');
  return `"${escaped}"`;
}

export const QueryAnalyticsModal: React.FC<QueryAnalyticsModalProps> = ({ open, onClose }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [queries, setQueries] = useState<StoredUserQuery[]>([]);
  const [loadingQueries, setLoadingQueries] = useState(false);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | QuerySource>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Track Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      if (!nextUser) {
        setIsAdmin(false);
        setQueries([]);
        return;
      }
      setCheckingAdmin(true);
      const adminOk = await checkIsAdmin(nextUser);
      setIsAdmin(adminOk);
      setCheckingAdmin(false);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to Firestore queries ONLY when modal is open, auth is ready, and user is verified admin
  useEffect(() => {
    if (!open || !authReady || !user || !isAdmin) return;

    setLoadingQueries(true);
    setFirestoreError(null);

    const q = query(
      collection(db, USER_QUERIES_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(250)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: StoredUserQuery[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            queryText: typeof data.queryText === 'string' ? data.queryText : '',
            source:
              data.source === 'starter_prompt' || data.source === 'example_scenario'
                ? data.source
                : 'custom',
            charCount: typeof data.charCount === 'number' ? data.charCount : 0,
            sessionId: typeof data.sessionId === 'string' ? data.sessionId : '',
            createdAt: (data.createdAt as Timestamp) ?? null,
          };
        });
        setQueries(rows);
        setLoadingQueries(false);
      },
      (error) => {
        setLoadingQueries(false);
        const msg = error?.message || String(error);
        if (msg.includes('Quota exceeded')) {
          setFirestoreError(
            `Firestore daily free-tier quota exceeded. Quota resets tomorrow, or you can upgrade in Firebase Console.`
          );
        } else {
          setFirestoreError('Unable to load stored queries. Verify admin permissions.');
        }
        try {
          handleFirestoreError(error, OperationType.LIST, USER_QUERIES_COLLECTION);
        } catch {
          // Structured error logged via handleFirestoreError; surfaced in UI above
        }
      }
    );

    return () => unsubscribe();
  }, [open, authReady, user, isAdmin]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const filteredQueries = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return queries.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (!term) return true;
      return (
        item.queryText.toLowerCase().includes(term) ||
        item.sessionId.toLowerCase().includes(term)
      );
    });
  }, [queries, searchTerm, sourceFilter]);

  const stats = useMemo(() => {
    const uniqueSessions = new Set(queries.map((q) => q.sessionId)).size;
    const customCount = queries.filter((q) => q.source === 'custom').length;
    const avgChars =
      queries.length > 0
        ? Math.round(queries.reduce((sum, q) => sum + q.charCount, 0) / queries.length)
        : 0;

    // Extract top recurring keywords for quick topic analysis
    const freq = new Map<string, number>();
    for (const q of queries) {
      const words = q.queryText.toLowerCase().match(/[a-z][a-z0-9.+#-]{2,}/g) ?? [];
      const seenInQuery = new Set<string>();
      for (const word of words) {
        if (STOP_WORDS.has(word) || seenInQuery.has(word)) continue;
        seenInQuery.add(word);
        freq.set(word, (freq.get(word) ?? 0) + 1);
      }
    }
    const topTerms = [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    return { uniqueSessions, customCount, avgChars, topTerms };
  }, [queries]);

  if (!open) return null;

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteStoredQuery(id);
    } catch {
      setFirestoreError('Failed to delete query record.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const header = ['id', 'createdAt', 'source', 'charCount', 'sessionId', 'queryText'];
    const rows = filteredQueries.map((q) => [
      escapeCsvCell(q.id),
      escapeCsvCell(q.createdAt ? q.createdAt.toDate().toISOString() : ''),
      escapeCsvCell(q.source),
      String(q.charCount),
      escapeCsvCell(q.sessionId),
      escapeCsvCell(q.queryText),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tech-advisor-queries-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Stored User Queries Analysis"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#11141B]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              Query Analytics Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Stored user queries only — AI responses are never written to Firestore.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => void signOutAdmin()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Close query analytics"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="subtle-scroll flex-1 overflow-y-auto p-6">
          {!authReady || checkingAdmin ? (
            <div className="py-12 text-center font-mono text-xs text-slate-500 dark:text-slate-400">
              Checking authentication status...
            </div>
          ) : !user ? (
            <div className="mx-auto max-w-md py-10 text-center">
              <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                Admin Sign-In Required
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                User queries are automatically saved to Firestore when submitted. Sign in with your
                admin Google account to inspect, filter, and export stored queries.
              </p>
              {authError && (
                <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {authError}
                </div>
              )}
              <button
                type="button"
                onClick={handleSignIn}
                className="mt-6 inline-flex items-center gap-2 rounded-md bg-slate-950 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : !isAdmin ? (
            <div className="mx-auto max-w-md py-10 text-center">
              <ShieldAlert className="mx-auto h-9 w-9 text-amber-600 dark:text-amber-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-950 dark:text-white">
                Restricted to Administrators
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Signed in as <span className="font-mono">{user.email}</span>. Reading stored user
                queries is restricted by Firestore security rules to verified admin accounts.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { label: 'Stored Queries', value: queries.length.toLocaleString() },
                  { label: 'Unique Sessions', value: stats.uniqueSessions.toLocaleString() },
                  { label: 'Custom Prompts', value: stats.customCount.toLocaleString() },
                  { label: 'Avg Query Length', value: `${stats.avgChars} chars` },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-[#0E1117]"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400">{metric.label}</div>
                    <div className="mt-1 font-mono text-xl font-bold text-slate-950 tabular-nums dark:text-white">
                      {metric.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Recurring Terms Summary */}
              {stats.topTerms.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-900 dark:text-slate-200">
                    Top recurring terms:
                  </span>
                  {stats.topTerms.map(([term, count], idx) => (
                    <React.Fragment key={term}>
                      <button
                        type="button"
                        onClick={() => setSearchTerm(term)}
                        className="font-mono text-slate-700 hover:text-blue-600 hover:underline dark:text-slate-300 dark:hover:text-blue-400"
                      >
                        {term} ({count})
                      </button>
                      {idx < stats.topTerms.length - 1 && (
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )}

              {/* Search, Filter & Export Toolbar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter stored queries by keyword or session..."
                    className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#0B0D12] dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'custom', label: 'Custom' },
                        { id: 'starter_prompt', label: 'Starter' },
                        { id: 'example_scenario', label: 'Example' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSourceFilter(tab.id)}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          sourceFilter === tab.id
                            ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-800 dark:text-white'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={filteredQueries.length === 0}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {firestoreError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  <div>{firestoreError}</div>
                  {firestoreError.includes('quota') && (
                    <a
                      href={getQuotaUpgradeUrl()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-block font-mono underline"
                    >
                      Open Firebase Console Database Quota
                    </a>
                  )}
                </div>
              )}

              {/* Queries Table */}
              {loadingQueries ? (
                <div className="py-10 text-center font-mono text-xs text-slate-500 dark:text-slate-400">
                  Loading stored user queries...
                </div>
              ) : filteredQueries.length === 0 ? (
                <div className="rounded-lg border border-slate-200 py-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {queries.length === 0
                    ? 'No user queries recorded yet. Send a question in the AI Tech Stack Advisor to log your first entry.'
                    : 'No stored queries match your current filter.'}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-xs tabular-nums">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">Timestamp</th>
                        <th className="px-3.5 py-2.5 font-semibold">User Query</th>
                        <th className="px-3.5 py-2.5 font-semibold">Source</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">Chars</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredQueries.map((item) => (
                        <tr key={item.id} className="bg-white dark:bg-[#11141B]">
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-top font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {formatTimestamp(item.createdAt)}
                          </td>
                          <td className="max-w-md px-3.5 py-2.5 align-top text-[13px] leading-relaxed text-slate-900 dark:text-slate-100">
                            {item.queryText}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 align-top font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {item.source}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-top font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {item.charCount}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-top">
                            <button
                              type="button"
                              onClick={() => handleDelete(item.id)}
                              disabled={deletingId === item.id}
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              aria-label="Delete stored query"
                              title="Delete record"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
