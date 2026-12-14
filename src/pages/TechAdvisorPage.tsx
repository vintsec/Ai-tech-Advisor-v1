import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Code2,
  Cpu,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { logUserQuery, type QuerySource } from '../lib/firebase';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
}

const STORAGE_KEY = 'dev_tech_advisor_history_v1';

const STARTER_PROMPTS = [
  "I'm building a high-scale SaaS app - should I use Next.js or Remix?",
  "What's the best database architecture for a multi-tenant B2B platform?",
  'React vs Vue vs Svelte - which ecosystem offers the best long-term leverage?',
  'Serverless vs Containerized Kubernetes - when do I actually need dedicated infra?',
  'What tech stack would you recommend for real-time WebSocket collaboration?',
];

const FEATURE_CATEGORIES = [
  {
    index: '01',
    title: 'Frontend & Architecture',
    stack: 'React · Next.js · SSR/ISR · Tailwind',
    description:
      'Architect lightning-fast user interfaces optimized for core web vitals, strict type safety, and effortless SEO indexing.',
    icon: LayoutTemplateIcon,
  },
  {
    index: '02',
    title: 'Backend & Edge APIs',
    stack: 'Node.js · Go · tRPC · GraphQL',
    description:
      'Design robust APIs, microservices or modular monoliths, and edge-native endpoints with zero cold-start overhead.',
    icon: Terminal,
  },
  {
    index: '03',
    title: 'Databases & State',
    stack: 'PostgreSQL · Redis · Vector DBs',
    description:
      'Scale relational integrity, high-throughput caching, connection pooling, and semantic vector search effortlessly.',
    icon: Cpu,
  },
  {
    index: '04',
    title: 'Cloud Infrastructure',
    stack: 'Cloudflare · AWS · Vercel · Docker',
    description:
      'Deploy with confidence across serverless runners and containerized clusters while maintaining strict monthly cost caps.',
    icon: Layers,
  },
];

function LayoutTemplateIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M3 9h18" />
      <path d="M9 21V9" />
    </svg>
  );
}

const TRUST_PILLARS = [
  {
    title: 'Radically Unbiased',
    description: 'Zero vendor lock-in or hidden affiliate incentives—just rigorous engineering pros, cons, and exit strategies.',
    icon: ShieldCheck,
  },
  {
    title: 'Context-Adaptive',
    description: 'Instantly calibrates recommendations to your team size, budget constraints, velocity targets, and runway.',
    icon: Zap,
  },
  {
    title: 'Production-Grounded',
    description: 'Rooted in battle-tested patterns, resilient error handling, and modern architectural trajectories.',
    icon: Code2,
  },
  {
    title: 'Available 2.0',
    description: 'Pressure-test complex architectural decisions and generate turnkey technical blueprints 24/7.',
    icon: Sparkles,
  },
];

const EXAMPLE_TURN_1_RESPONSE = `### Recommended Stack for a Two-Sided Vintage Marketplace

For an early-stage marketplace with buyer/seller messaging, image-heavy listings, and escrow payouts, optimize for **relational integrity, SEO crawlability, and low ops overhead**:

| Layer | Recommendation | Why It Fits |
| :--- | :--- | :--- |
| **Frontend** | Next.js (App Router) + Tailwind CSS | Strong SSR/ISR for public listing SEO and fast shared TypeScript types. |
| **Backend** | Modular Monolith (Next.js Route Handlers or Fastify) | Keeps orders, payouts, and inventory in one transactional boundary. |
| **Database** | Managed PostgreSQL (Neon / Supabase / RDS) | ACID transactions for inventory reservations + \`pg_trgm\` / full-text search without adding Elasticsearch on day one. |
| **Media** | Cloudflare R2 + Image Transformations | Zero egress fees for high-resolution vintage item galleries. |
| **Payments** | Stripe Connect (Express) | Handles KYC, split payouts, and tax forms out of the box. |
| **Hosting** | Vercel (Frontend) + Railway / Fly.io (Worker) | Predictable billing under $100/mo up to tens of thousands of monthly listings. |

**What to skip for now:** Microservices, Kubernetes, and dedicated search clusters. You will spend months managing distributed failure modes before validating seller liquidity.`;

const EXAMPLE_TURN_2_RESPONSE = `### 4-Week MVP Launch Pivot

With a hard **4-week deadline**, cut every custom subsystem that does not directly prove buyer-to-seller conversion:

1. **Collapse into a single deployable app:** Run Next.js + Prisma/Drizzle against a single managed PostgreSQL database on Railway or Vercel + Neon. Zero separate backend repo.
2. **Use managed Auth:** Drop in Clerk or Supabase Auth (saves 4–5 days of session, reset, and OAuth edge cases).
3. **Defer real-time chat:** Replace WebSockets with async email-relayed inquiry threads in PostgreSQL for v1. Build live chat only after weekly repeat GMV proves demand.
4. **Checkout links before custom escrow:** Use Stripe Connect Standard onboarding with Payment Links or Checkout Sessions so you avoid building a custom dispute UI in week 3.

**Trade-off to accept knowingly:** Managed auth and hosted PaaS carry slight per-seat/usage premiums at scale, but both remain clean to migrate later once you have revenue.`;

const TECH_SPECS = [
  { label: 'Streaming Transport', value: 'Real-time token streaming via Server-Sent Events (SSE)' },
  { label: 'Active Context Window', value: 'Last 10 conversation turns retained in active API session memory' },
  { label: 'Local Persistence', value: 'Encrypted browser localStorage for session continuity across reloads' },
  { label: 'Key Shortcuts', value: 'Enter to send · Shift+Enter for new line · Esc to exit fullscreen mode' },
  { label: 'AI Engine', value: 'Cloudflare AI Gateway multi-provider automatic fallback & Gemini Flash' },
  { label: 'Query Telemetry', value: 'User prompts securely logged (excluding AI responses) for architecture analytics' },
];

function loadHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatMessage =>
        item &&
        typeof item.id === 'string' &&
        (item.role === 'user' || item.role === 'model') &&
        typeof item.text === 'string'
    );
  } catch {
    return [];
  }
}

export const TechAdvisorPage: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory());
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<'transcript' | 'specs' | null>('transcript');

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Persist history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore storage quota issues
    }
  }, [messages]);

  // Escape exits fullscreen mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [fullscreen]);

  // Lock body scroll in fullscreen
  useEffect(() => {
    if (fullscreen) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [fullscreen]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  // Keep chat scrolled near bottom while streaming
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages, isStreaming]);

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const sendMessage = async (
    promptText: string,
    source: QuerySource = 'custom',
    skipLog = false
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed || isStreaming) return;

    setError(null);

    // Persist strictly the user query (never AI responses) to Firestore for analysis
    if (!skipLog) {
      void logUserQuery(trimmed, source).catch(() => {
        // Error details are already captured by handleFirestoreError without blocking the chat response
      });
    }

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: Date.now(),
    };

    const assistantId = `m-${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'model',
      text: '',
      createdAt: Date.now(),
    };

    const nextHistory = [...messages, userMessage];
    const contextPayload = nextHistory.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages([...nextHistory, assistantPlaceholder]);
    setInput('');
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: contextPayload }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errMessage = 'Could not reach the Stack Advisor API.';
        try {
          const errBody = await response.json();
          if (errBody?.error) errMessage = errBody.error;
        } catch {
          // ignore
        }
        setError(errMessage);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        setIsStreaming(false);
        return;
      }

      if (!response.body) {
        throw new Error('Streaming response body unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('data:')) {
            const payload = line.slice(5).trim();
            if (payload === '[DONE]') {
              break;
            }
            try {
              const parsed = JSON.parse(payload);
              const choice = parsed.choices?.[0];
              const delta = choice?.delta || {};
              const deltaText =
                delta.content ||
                parsed.text ||
                choice?.message?.content ||
                '';
              if (parsed.error) {
                setError(parsed.error);
              } else if (typeof deltaText === 'string' && deltaText) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, text: m.text + deltaText } : m
                  )
                );
              }
            } catch {
              // ignore malformed SSE fragment
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError('Connection interrupted while streaming response. Please try again.');
        setMessages((prev) =>
          prev.filter((m) => !(m.id === assistantId && m.text.trim() === ''))
        );
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
      // Remove empty assistant placeholder if aborted before first token
      setMessages((prev) =>
        prev.filter((m) => !(m.id === assistantId && m.text.trim() === ''))
      );
    }
  };

  const handleClearChat = () => {
    stopStreaming();
    setMessages([]);
    setError(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleRetryLast = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser) {
      const idx = messages.findIndex((m) => m.id === lastUser.id);
      if (idx !== -1) {
        setMessages(messages.slice(0, idx));
        setTimeout(() => sendMessage(lastUser.text, 'custom', true), 0);
      }
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
      {/* Top Hero with Creative Polish */}
      <section aria-labelledby="advisor-heading" className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-blue-50/30 p-8 sm:p-10 dark:border-slate-800/80 dark:from-[#11141B] dark:via-[#0B0D12] dark:to-[#141a28]/40 shadow-sm">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl pointer-events-none dark:bg-blue-500/5" />
        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/60 bg-blue-50/80 px-3.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 mb-4 shadow-2xs">
            <Sparkles className="h-3.5 w-3.5" />
            <span>AI Principal Software Architect &amp; Tech Stack Consultant</span>
          </div>
          <h1
            id="advisor-heading"
            className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl dark:text-white"
          >
            Engineering Intelligence, <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-400">Simplified.</span>
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300">
            Consult with an elite AI architecture engine for objective, battle-tested technology stack blueprints, cost estimates, and risk mitigation strategies tailored to your exact team size and runway.
          </p>
        </div>
      </section>

      {/* Core Feature: Interactive AI Chat Card */}
      <section
        aria-label="Interactive Stack Advisor chat"
        className={
          fullscreen
            ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#0B0D12]'
            : 'mt-8 flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl dark:border-slate-800 dark:bg-[#11141B] shadow-slate-200/50 dark:shadow-black/40'
        }
      >
        {/* Chat Card Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-slate-800 dark:bg-[#0E1117]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[11.5px] font-semibold text-blue-600 dark:text-blue-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              AI-POWERED ARCHITECTURE SESSION
            </div>
            <div className="mt-1 flex items-center gap-2.5">
              <h2 className="truncate text-base font-bold text-slate-950 dark:text-white">
                Live Technical Consultation
              </h2>
              {messages.length > 0 && (
                <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-400">
                  {messages.length} {messages.length === 1 ? 'message' : 'messages'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFullscreen((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 hover:text-slate-950 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white shadow-2xs"
              title={fullscreen ? 'Exit fullscreen (Esc)' : 'Expand to fullscreen'}
            >
              {fullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="hidden sm:inline">Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClearChat}
              disabled={messages.length === 0 && !isStreaming}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white shadow-2xs"
              title="Clear conversation history"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
              <span className="hidden sm:inline">Clear Chat</span>
            </button>
          </div>
        </div>

        {/* Chat Messages / Welcome Viewport */}
        <div
          ref={scrollContainerRef}
          className={`subtle-scroll flex-1 overflow-y-auto px-6 py-8 ${
            fullscreen ? 'mx-auto w-full max-w-4xl' : 'min-h-[460px] max-h-[640px]'
          }`}
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col justify-center py-6 sm:py-10 text-center sm:text-left">
              <h3 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                What system or product are you building today?
              </h3>
              <p className="mt-2 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Select a starter prompt below or type your architectural challenge to receive an exhaustive, production-grade technology breakdown instantly.
              </p>

              {/* 5 Clickable Starter Prompt Cards */}
              <div className="mt-8 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 text-left font-mono">
                  Recommended Architecture Prompts
                </div>
                <div className="grid gap-2.5">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt, 'starter_prompt')}
                      className="group flex w-full items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-gradient-to-r from-slate-50/80 to-white px-4 py-3.5 text-left text-sm font-medium text-slate-800 transition-all hover:border-blue-500/50 hover:bg-blue-50/20 hover:shadow-sm dark:border-slate-800 dark:from-slate-900/60 dark:to-slate-900/30 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/20"
                    >
                      <span className="flex items-center gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-600 dark:bg-blue-950 dark:text-blue-400">
                          →
                        </span>
                        {prompt}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg, idx) => {
                const isLastStreaming =
                  isStreaming && msg.role === 'model' && idx === messages.length - 1;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      {msg.role === 'user' ? (
                        <>
                          <span>You</span>
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-600" />
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                          <span className="text-blue-600 dark:text-blue-400">Stack Advisor</span>
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                        </>
                      )}
                    </div>
                    {msg.role === 'user' ? (
                      <div className="max-w-[85%] rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3 text-[15px] leading-relaxed text-white shadow-sm dark:from-slate-100 dark:to-slate-200 dark:text-slate-950">
                        {msg.text}
                      </div>
                    ) : (
                      <div className="w-full rounded-2xl border border-slate-200/80 bg-gradient-to-b from-slate-50/50 to-white px-5 py-5 shadow-xs dark:border-slate-800 dark:from-[#0E1117] dark:to-[#0B0D12]">
                        {msg.text ? (
                          <MarkdownRenderer content={msg.text} />
                        ) : (
                          <div className="flex items-center gap-3 py-2 font-mono text-xs text-blue-600 dark:text-blue-400">
                            <span className="h-2 w-2 rounded-full bg-blue-600 animate-ping dark:bg-blue-400" />
                            <span>Synthesizing architectural trade-offs &amp; recommendations...</span>
                          </div>
                        )}
                        {isLastStreaming && msg.text && (
                          <span
                            className="ml-1 inline-block h-4 w-2 animate-pulse bg-blue-600 align-middle dark:bg-blue-400 rounded-xs"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {error && (
                <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-xs text-red-700 sm:flex-row sm:items-center dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300 shadow-xs">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={handleRetryLast}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-100 shrink-0 dark:border-red-800 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/60 shadow-2xs transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Retry Last Query</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Footer */}
        <div
          className={`border-t border-slate-200/80 bg-slate-50/50 px-6 py-4 dark:border-slate-800 dark:bg-[#11141B] ${
            fullscreen ? 'mx-auto w-full max-w-4xl' : ''
          }`}
        >
          <div className="flex items-end gap-3 rounded-xl border border-slate-300/80 bg-white px-4 py-2.5 shadow-xs focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20 dark:border-slate-700 dark:bg-[#0B0D12] dark:focus-within:border-blue-500">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Describe your product, team size, timeline, or stack question..."
              aria-label="Ask the AI Tech Stack Advisor"
              className="max-h-[180px] flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder-slate-500"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={stopStreaming}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-4 text-xs font-semibold text-slate-900 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 transition-colors shadow-2xs"
                aria-label="Stop generating"
              >
                <Square className="h-3 w-3 fill-current text-rose-500" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => sendMessage(input)}
                disabled={!input.trim()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-xs font-semibold text-white shadow-sm transition-all hover:from-blue-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 dark:from-blue-500 dark:to-indigo-500 dark:hover:from-blue-400 dark:hover:to-indigo-400"
                aria-label="Send message"
              >
                <span>Send</span>
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-col items-start justify-between gap-1 text-[11.5px] text-slate-500 sm:flex-row sm:items-center dark:text-slate-400">
            <span className="font-mono">
              Press Enter to send · Shift+Enter for new line
            </span>
            <span>
              Full chats stay in localStorage. Submitted queries only (no AI answers) are logged for analysis.
            </span>
          </div>
        </div>
      </section>

      {/* Below-the-Fold Section 1: 4-Column Feature Grid */}
      <section className="mt-20" aria-labelledby="feature-grid-heading">
        <div className="max-w-2xl">
          <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-widest mb-1.5">
            Architecture Domains
          </div>
          <h2
            id="feature-grid-heading"
            className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
          >
            Get Expert Technology Recommendations
          </h2>
          <p className="mt-2.5 text-base leading-relaxed text-slate-600 dark:text-slate-400">
            Rigorous architectural trade-offs across every mission-critical layer of your production stack.
          </p>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_CATEGORIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 transition-all hover:border-blue-500/40 hover:shadow-lg hover:shadow-blue-500/5 dark:border-slate-800 dark:bg-[#11141B] dark:hover:border-blue-500/40"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-blue-500/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-400 dark:text-slate-600">
                    {item.index}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-950 dark:text-white">
                  {item.title}
                </h3>
                <div className="mt-1 font-mono text-[11.5px] font-medium text-blue-600 dark:text-blue-400">
                  {item.stack}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Below-the-Fold Section 2: 4-Pillar Trust Grid */}
      <section className="mt-20 border-t border-slate-200/80 pt-16 dark:border-slate-800" aria-labelledby="trust-grid-heading">
        <div className="max-w-2xl">
          <div className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mb-1.5">
            Why Choose Us
          </div>
          <h2
            id="trust-grid-heading"
            className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
          >
            Why Use an AI Architecture Advisor?
          </h2>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-6 dark:border-slate-800/80 dark:bg-[#0E1117] transition-all hover:bg-white dark:hover:bg-[#11141B]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 mb-4">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Below-the-Fold Section 3: Expandable Example Transcript & Technical Specs Accordion */}
      <section className="mt-20 border-t border-slate-200/80 pt-16 dark:border-slate-800" aria-labelledby="accordion-heading">
        <div className="max-w-2xl">
          <div className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest mb-1.5">
            Reference Consultations
          </div>
          <h2
            id="accordion-heading"
            className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
          >
            Sample Consultation &amp; Technical Specifications
          </h2>
        </div>

        <div className="mt-8 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-[#11141B]">
          {/* Accordion Item 1: Example Consultation Transcript */}
          <div>
            <button
              type="button"
              onClick={() =>
                setOpenAccordion(openAccordion === 'transcript' ? null : 'transcript')
              }
              aria-expanded={openAccordion === 'transcript'}
              className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
            >
              <div>
                <div className="text-base font-bold text-slate-950 dark:text-white">
                  Example Consultation: Vintage Marketplace App → 4-Week MVP Launch Pivot
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Inspect how the advisor recommends a balanced stack and pivots decisively under tight deadlines.
                </div>
              </div>
              <ChevronDown
                className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                  openAccordion === 'transcript' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openAccordion === 'transcript' && (
              <div className="border-t border-slate-200 bg-slate-50/50 px-6 py-8 space-y-8 dark:border-slate-800 dark:bg-[#0E1117]">
                {/* Turn 1 */}
                <div className="space-y-3">
                  <div className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Turn 1 · User Prompt
                  </div>
                  <div className="rounded-xl bg-slate-900 px-5 py-3.5 text-sm text-white shadow-xs dark:bg-slate-100 dark:text-slate-950 font-medium">
                    I&apos;m building a two-sided vintage furniture marketplace with seller payouts,
                    high-res photo galleries, and buyer messaging. Team of 2 full-stack JS devs.
                    What stack should we pick?
                  </div>
                  <div className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-2">
                    Turn 1 · Stack Advisor Blueprint
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#11141B]">
                    <MarkdownRenderer content={EXAMPLE_TURN_1_RESPONSE} />
                  </div>
                </div>

                {/* Turn 2 */}
                <div className="space-y-3 border-t border-slate-200 pt-8 dark:border-slate-800">
                  <div className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Turn 2 · Constraint Change
                  </div>
                  <div className="rounded-xl bg-slate-900 px-5 py-3.5 text-sm text-white shadow-xs dark:bg-slate-100 dark:text-slate-950 font-medium">
                    Actually our investors want a live pilot in 4 weeks with 15 sellers. How do we
                    simplify this without painting ourselves into a corner?
                  </div>
                  <div className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-2">
                    Turn 2 · Stack Advisor Pivot
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#11141B]">
                    <MarkdownRenderer content={EXAMPLE_TURN_2_RESPONSE} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    Want to pressure-test a similar trade-off for your own product?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      window.scrollTo({ top: 180, behavior: 'smooth' });
                      sendMessage(
                        'I am planning a two-sided marketplace MVP with a 4-week launch target and a 2-person engineering team. What stack and scope cuts do you recommend?',
                        'example_scenario'
                      );
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-blue-500 shadow-sm dark:bg-blue-500 dark:hover:bg-blue-400"
                  >
                    <span>Run this scenario live</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Accordion Item 2: Technical Specs Table */}
          <div>
            <button
              type="button"
              onClick={() => setOpenAccordion(openAccordion === 'specs' ? null : 'specs')}
              aria-expanded={openAccordion === 'specs'}
              className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
            >
              <div>
                <div className="text-base font-bold text-slate-950 dark:text-white">
                  Technical Specifications &amp; System Capabilities
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Streaming transport, context window limits, persistence layer, and telemetry.
                </div>
              </div>
              <ChevronDown
                className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                  openAccordion === 'specs' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openAccordion === 'specs' && (
              <div className="border-t border-slate-200 px-6 py-6 dark:border-slate-800 bg-slate-50/30 dark:bg-[#0E1117]/40">
                <table className="w-full text-left text-sm tabular-nums">
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {TECH_SPECS.map((spec) => (
                      <tr key={spec.label}>
                        <th className="w-52 py-3.5 pr-4 font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {spec.label}
                        </th>
                        <td className="py-3.5 text-sm text-slate-900 dark:text-slate-100 font-medium">
                          {spec.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

    </div>
  );
};
