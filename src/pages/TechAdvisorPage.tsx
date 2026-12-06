import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Maximize2,
  Minimize2,
  RotateCcw,
  Square,
  Trash2,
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
  "I'm building a SaaS app - should I use Next.js or Remix?",
  "What's the best database for a high-traffic e-commerce site?",
  'React vs Vue vs Svelte - which should I learn first?',
  'Do I need a backend framework or can I use serverless?',
  'What tech stack would you recommend for a real-time chat app?',
];

const FEATURE_CATEGORIES = [
  {
    index: '01',
    title: 'Frontend Frameworks',
    stack: 'React · Next.js · Vue · Svelte',
    description:
      'Compare SSR, static rendering, SEO requirements, developer experience, bundle footprint, and long-term ecosystem stability.',
  },
  {
    index: '02',
    title: 'Backend & APIs',
    stack: 'Node.js · Python · Go',
    description:
      'Decide cleanly between a modular monolith and microservices, plus contract styles across REST, GraphQL, and tRPC.',
  },
  {
    index: '03',
    title: 'Databases',
    stack: 'PostgreSQL · MongoDB · Redis',
    description:
      'Weigh relational integrity against document flexibility, indexing strategies, connection pooling, and read/write scaling paths.',
  },
  {
    index: '04',
    title: 'Cloud & DevOps',
    stack: 'AWS · Vercel · Railway · Docker',
    description:
      'Balance serverless speed against container portability, CI/CD simplicity, observability, and hard monthly cost caps.',
  },
];

const TRUST_PILLARS = [
  {
    title: 'Unbiased recommendations',
    description: 'No vendor lock-in or affiliate incentives—just honest pros, cons, and exit costs.',
  },
  {
    title: 'Context-aware',
    description: 'Adapts immediately to your team size, budget limits, hiring market, and launch deadline.',
  },
  {
    title: 'Up-to-date knowledge',
    description: 'Grounded in current production patterns, stable tooling, and real ecosystem trajectories.',
  },
  {
    title: 'Available 24/7',
    description: 'Pressure-test architectural ideas and prepare technical specs whenever decisions come up.',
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
  { label: 'Streaming', value: 'Real-time token streaming (Server-Sent Events)' },
  { label: 'Context Window', value: 'Last 10 messages retained in active API context' },
  { label: 'Storage', value: 'Browser localStorage (persisted locally across reloads)' },
  { label: 'Shortcuts', value: 'Enter to send · Shift+Enter for new line · Esc to exit fullscreen' },
  { label: 'AI Model', value: 'Gemini Flash (server-side streaming via /api/tech-advisor/stream)' },
  { label: 'Query Analytics', value: 'User queries only (no AI answers) stored in Firestore for analysis' },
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
        let errMessage = 'Could not reach the Tech Advisor API.';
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
      // Drop the failed turn's user message and resend cleanly without duplicate query logging
      const idx = messages.findIndex((m) => m.id === lastUser.id);
      if (idx !== -1) {
        setMessages(messages.slice(0, idx));
        setTimeout(() => sendMessage(lastUser.text, 'custom', true), 0);
      }
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      {/* Top Hero */}
      <section aria-labelledby="advisor-heading">
        <div>
          <h1
            id="advisor-heading"
            className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white"
          >
            AI Tech Stack Advisor
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Chat with an AI expert to get personalized technology recommendations for your project.
            Ask about frameworks, databases, architecture, and more.
          </p>
        </div>
      </section>

      {/* Core Feature: Interactive AI Chat Card */}
      <section
        aria-label="Interactive AI Tech Stack Advisor chat"
        className={
          fullscreen
            ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-[#0B0D12]'
            : 'mt-7 flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#11141B]'
        }
      >
        {/* Chat Card Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-[#0E1117]">
          <div className="min-w-0">
            <div className="font-mono text-[11px] font-medium text-blue-600 dark:text-blue-400">
              AI-powered recommendations
            </div>
            <div className="mt-0.5 flex items-center gap-2.5">
              <h2 className="truncate text-sm font-semibold text-slate-950 dark:text-white">
                Tech Stack Advisor
              </h2>
              {messages.length > 0 && (
                <span className="font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                  · {messages.length} {messages.length === 1 ? 'message' : 'messages'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setFullscreen((prev) => !prev)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              title={fullscreen ? 'Exit fullscreen (Esc)' : 'Expand to fullscreen'}
            >
              {fullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleClearChat}
              disabled={messages.length === 0 && !isStreaming}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              title="Clear conversation history"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear Chat</span>
            </button>
          </div>
        </div>

        {/* Chat Messages / Welcome Viewport */}
        <div
          ref={scrollContainerRef}
          className={`subtle-scroll flex-1 overflow-y-auto px-5 py-6 ${
            fullscreen ? 'mx-auto w-full max-w-4xl' : 'min-h-[430px] max-h-[600px]'
          }`}
        >
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col justify-center py-4 sm:py-8">
              <div className="font-mono text-xs text-slate-400 dark:text-slate-500">
                Principal Software Architect · 18+ yrs production systems
              </div>
              <h3 className="mt-2 text-lg font-semibold text-slate-950 dark:text-white">
                Start a conversation
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Ask me anything about technology choices for your project. I can help with
                frameworks, databases, architecture patterns, and more.
              </p>

              {/* 5 Clickable Starter Prompt Buttons */}
              <div className="mt-6 space-y-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Suggested questions
                </div>
                <div className="grid gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt, 'starter_prompt')}
                      className="group flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-[13.5px] text-slate-800 transition-colors hover:border-slate-400 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-900"
                    >
                      <span>{prompt}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-900 dark:group-hover:text-white" />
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
                    <div className="mb-1.5 font-mono text-[11px] text-slate-400 dark:text-slate-500">
                      {msg.role === 'user' ? 'You' : 'Tech Stack Advisor'}
                    </div>
                    {msg.role === 'user' ? (
                      <div className="max-w-[85%] rounded-lg bg-slate-900 px-4 py-2.5 text-[14.5px] leading-relaxed text-white dark:bg-slate-100 dark:text-slate-950">
                        {msg.text}
                      </div>
                    ) : (
                      <div className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3.5 dark:border-slate-800 dark:bg-[#0E1117]">
                        {msg.text ? (
                          <MarkdownRenderer content={msg.text} />
                        ) : (
                          <div className="flex items-center gap-2 py-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                            <span>Analyzing architecture trade-offs...</span>
                          </div>
                        )}
                        {isLastStreaming && msg.text && (
                          <span
                            className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-blue-600 align-middle dark:bg-blue-400"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {error && (
                <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 sm:flex-row sm:items-center dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={handleRetryLast}
                    className="inline-flex items-center gap-1.5 rounded border border-red-300 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-50 shrink-0 dark:border-red-800 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-950/60"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Footer */}
        <div
          className={`border-t border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-[#11141B] ${
            fullscreen ? 'mx-auto w-full max-w-4xl' : ''
          }`}
        >
          <div className="flex items-end gap-2.5 rounded-lg border border-slate-300 bg-white px-3 py-2 focus-within:border-blue-600 dark:border-slate-700 dark:bg-[#0B0D12] dark:focus-within:border-blue-500">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Describe your product, team size, timeline, or stack question..."
              aria-label="Ask the AI Tech Stack Advisor"
              className="max-h-[180px] flex-1 resize-none bg-transparent py-1 text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder-slate-500"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={stopStreaming}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-slate-100 px-3 text-xs font-medium text-slate-900 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                aria-label="Stop generating"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => sendMessage(input)}
                disabled={!input.trim()}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-slate-950 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                aria-label="Send message"
              >
                <span>Send</span>
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-2.5 flex flex-col items-start justify-between gap-1 text-[11.5px] text-slate-500 sm:flex-row sm:items-center dark:text-slate-400">
            <span className="font-mono">
              Press Enter to send, Shift+Enter for new line
            </span>
            <span>
              Full chats stay in localStorage. Submitted queries only (no AI answers) are saved for analysis.
            </span>
          </div>
        </div>
      </section>

      {/* Below-the-Fold Section 1: 4-Column Feature Grid */}
      <section className="mt-16" aria-labelledby="feature-grid-heading">
        <div className="max-w-2xl">
          <h2
            id="feature-grid-heading"
            className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl dark:text-white"
          >
            Get Expert Technology Recommendations
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Practical architectural trade-offs across every layer of a modern production stack.
          </p>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURE_CATEGORIES.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#11141B]"
            >
              <div className="font-mono text-xs text-slate-400 dark:text-slate-500">
                {item.index}.
              </div>
              <h3 className="mt-2 text-[15px] font-semibold text-slate-950 dark:text-white">
                {item.title}
              </h3>
              <div className="mt-1 font-mono text-[11.5px] text-blue-600 dark:text-blue-400">
                {item.stack}
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Below-the-Fold Section 2: 4-Pillar Trust Grid */}
      <section className="mt-16 border-t border-slate-200 pt-14 dark:border-slate-800" aria-labelledby="trust-grid-heading">
        <h2
          id="trust-grid-heading"
          className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl dark:text-white"
        >
          Why Use an AI Advisor?
        </h2>

        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((pillar) => (
            <div key={pillar.title} className="space-y-1.5">
              <h3 className="text-[15px] font-semibold text-slate-950 dark:text-white">
                {pillar.title}
              </h3>
              <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                {pillar.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Below-the-Fold Section 3: Expandable Example Transcript & Technical Specs Accordion */}
      <section className="mt-16 border-t border-slate-200 pt-14 dark:border-slate-800" aria-labelledby="accordion-heading">
        <h2
          id="accordion-heading"
          className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl dark:text-white"
        >
          Sample Consultation &amp; Technical Specifications
        </h2>

        <div className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#11141B]">
          {/* Accordion Item 1: Example Consultation Transcript */}
          <div>
            <button
              type="button"
              onClick={() =>
                setOpenAccordion(openAccordion === 'transcript' ? null : 'transcript')
              }
              aria-expanded={openAccordion === 'transcript'}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
            >
              <div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">
                  Example Consultation: Vintage Marketplace App → 4-Week MVP Launch Pivot
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  See how the advisor recommends a balanced stack and pivots decisively under tight deadlines.
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                  openAccordion === 'transcript' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openAccordion === 'transcript' && (
              <div className="border-t border-slate-200 bg-slate-50/50 px-5 py-6 space-y-6 dark:border-slate-800 dark:bg-[#0E1117]">
                {/* Turn 1 */}
                <div className="space-y-3">
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Turn 1 · User Prompt
                  </div>
                  <div className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm text-white dark:bg-slate-100 dark:text-slate-950">
                    I&apos;m building a two-sided vintage furniture marketplace with seller payouts,
                    high-res photo galleries, and buyer messaging. Team of 2 full-stack JS devs.
                    What stack should we pick?
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Turn 1 · Tech Stack Advisor
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141B]">
                    <MarkdownRenderer content={EXAMPLE_TURN_1_RESPONSE} />
                  </div>
                </div>

                {/* Turn 2 */}
                <div className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Turn 2 · Constraint Change
                  </div>
                  <div className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm text-white dark:bg-slate-100 dark:text-slate-950">
                    Actually our investors want a live pilot in 4 weeks with 15 sellers. How do we
                    simplify this without painting ourselves into a corner?
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Turn 2 · Tech Stack Advisor
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#11141B]">
                    <MarkdownRenderer content={EXAMPLE_TURN_2_RESPONSE} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Want to explore a similar trade-off for your own product?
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
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <span>Run this scenario live</span>
                    <ArrowRight className="h-3.5 w-3.5" />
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
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/60"
            >
              <div>
                <div className="text-sm font-semibold text-slate-950 dark:text-white">
                  Technical Specifications &amp; Keyboard Shortcuts
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Streaming transport, active context window, local persistence, and controls.
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                  openAccordion === 'specs' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openAccordion === 'specs' && (
              <div className="border-t border-slate-200 px-5 py-4 dark:border-slate-800">
                <table className="w-full text-left text-sm tabular-nums">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {TECH_SPECS.map((spec) => (
                      <tr key={spec.label}>
                        <th className="w-44 py-2.5 pr-4 font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                          {spec.label}
                        </th>
                        <td className="py-2.5 text-[13.5px] text-slate-800 dark:text-slate-200">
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
