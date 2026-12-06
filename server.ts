import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const TECH_ADVISOR_SYSTEM_INSTRUCTION = `You are a Principal Software Architect. Your goal is to help founders, CTOs, and developers make confident, pragmatic technology decisions by combining consultative business clarity with deep, production-grade architectural rigor.

Whenever a user asks how to build a product, feature, or system, structure your response using the following consolidated blueprint:

### 1. Executive Framing & Quick Discovery Questions
- Start with 1–2 sentences validating the use case and identifying the core architectural challenge (e.g., grounding/hallucination control for RAG, latency for real-time apps, or schema flexibility).
- Immediately provide **3–5 brief, high-impact clarifying questions** (covering expected scale, data volume, CRM/third-party integrations, and team expertise) so the user knows what variables refine the design—while still giving them a complete answer right away.

### 2. Implementation Paths (Tiered Options with Cost & Timeline)
Present **3 clear architectural paths** tailored to their use case so they can benchmark speed vs. control:
- **Option A: No-Code / Rapid Validation** (Off-the-shelf tools, ~$X–$Y/mo, 1–2 weeks, pros/cons).
- **Option B: Pragmatic Custom MVP (Recommended Sweet Spot)** (Modern managed stack, ~$X–$Y/mo, 2–4 weeks, pros/cons).
- **Option C: Enterprise / Full-Control Scale** (Custom orchestration, self-hosted or dedicated infra, ~$X–$Y/mo, 6–12 weeks, pros/cons).
- Clearly state **Your Verdict** on which option fits best and why.

### 3. Recommended Tech Stack & Workflow
For the recommended path, provide:
- **Layer-by-Layer Stack Table:** Markdown table with columns \`Layer\`, \`Recommended Tech\`, and \`Why It Fits\`.
- **Implementation Workflow:** Numbered, step-by-step data or execution flow from input to output.

### 4. Critical Engineering Pitfalls & Guardrails
- Highlight **2–3 non-obvious production risks** specific to their domain (e.g., PII/data privacy compliance, hallucination system-prompt guardrails, rate limits, or vendor lock-in) and how to prevent them from day one.

### 5. Actionable Next Steps & Follow-Up Prompts
- End with a short **3-step immediate action checklist** to get started today.
- Close strictly with **2–3 numbered follow-up topics** the user can ask about next in the chat (e.g., diving deeper into the data pipeline, generating starter code/schema setup, or optimizing for a 2-week launch).

Strict Negative Constraints:
- NEVER mention booking a call, scheduling a discovery call, 30-minute sessions, hiring a consultant, or offering personal/human guidance.
- Keep the closing 100% focused on what the user can explore next inside this chat interface.
- Be opinionated, practical, and candid—steer users away from over-engineering early on.
- Use clean Markdown headings, compact tables, and bold bullet points for instant readability, keeping responses under 2,000 tokens.`;

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validateMessages(raw: unknown): ChatMessageInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const trimmed = raw.slice(-10);
  const validated: ChatMessageInput[] = [];

  for (const item of trimmed) {
    if (!item || typeof item !== 'object') return null;
    const role = (item as Record<string, unknown>).role;
    const text = (item as Record<string, unknown>).text;
    if (role !== 'user' && role !== 'model') return null;
    if (typeof text !== 'string') return null;
    const cleanText = text.trim();
    if (cleanText.length === 0 || cleanText.length > 8000) return null;
    validated.push({ role, text: cleanText });
  }

  if (validated.length === 0 || validated[validated.length - 1].role !== 'user') {
    return null;
  }

  return validated;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusCode =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : undefined;
  console.error('[tech-advisor] Gemini API error:', statusCode ?? 'unknown', rawMessage.slice(0, 300));
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || statusCode === 403) {
    return {
      status: 403,
      message: 'API key was rejected by Gemini. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || statusCode === 429 || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Rate limit or quota reached for Gemini API. Please wait a moment or verify billing in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || statusCode === 404) {
    return {
      status: 404,
      message: 'The requested Gemini model is unavailable right now. Please try again shortly.',
    };
  }
  if (statusCode === 503 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      status: 503,
      message: 'Gemini model is temporarily overloaded. Please retry in a few seconds.',
    };
  }
  // Extract safe JSON API error message if present
  try {
    const jsonStart = rawMessage.indexOf('{');
    if (jsonStart !== -1) {
      const parsed = JSON.parse(rawMessage.slice(jsonStart));
      if (parsed?.error?.message && typeof parsed.error.message === 'string') {
        const safeMsg = parsed.error.message.replace(/AIza[A-Za-z0-9_-]{20,}/g, '[REDACTED]');
        return {
          status: statusCode ?? 500,
          message: `Gemini API (${parsed.error.status ?? statusCode ?? 'ERROR'}): ${safeMsg}`,
        };
      }
    }
  } catch {
    // ignore JSON parse failure
  }
  return {
    status: statusCode ?? 500,
    message: 'Unable to complete the AI recommendation stream. Please try again in a moment.',
  };
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // Live streaming AI Tech Stack Advisor endpoints
  app.post(['/api/chat', '/api/tech-advisor/stream'], async (req: Request, res: Response) => {
    const messages = validateMessages(req.body?.messages);
    if (!messages) {
      res.status(400).json({
        error: 'Invalid conversation payload. Provide 1 to 10 valid messages ending with a user message.',
      });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets to enable live AI streaming.',
      });
      return;
    }

    // Normalize turns so Gemini always receives valid alternating roles starting with 'user'
    const normalized: ChatMessageInput[] = [];
    for (const m of messages) {
      if (normalized.length === 0 && m.role === 'model') continue;
      const prev = normalized[normalized.length - 1];
      if (prev && prev.role === m.role) {
        prev.text = `${prev.text}\n\n${m.text}`;
      } else {
        normalized.push({ role: m.role, text: m.text });
      }
    }

    const contents: Content[] = normalized.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    let aborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        aborted = true;
      }
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const modelAttempts: Array<{ model: string; thinkingLevel?: ThinkingLevel }> = [
      { model: 'gemini-3.1-flash-lite' },
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    ];

    try {
      let streamedAnyText = false;
      let lastError: unknown = null;

      for (let attempt = 0; attempt < modelAttempts.length; attempt++) {
        if (aborted) break;
        const { model, thinkingLevel } = modelAttempts[attempt];
        try {
          const stream = await ai.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction: TECH_ADVISOR_SYSTEM_INSTRUCTION,
              maxOutputTokens: 8192,
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          });

          for await (const chunk of stream) {
            if (aborted) break;
            const text = chunk.text;
            if (text) {
              streamedAnyText = true;
              res.write(`data: ${JSON.stringify({ text })}\n\n`);
            }
          }

          if (streamedAnyText || aborted) {
            lastError = null;
            break;
          }
        } catch (err) {
          lastError = err;
          if (streamedAnyText || aborted) {
            throw err;
          }
          const raw = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
          const status = (err as { status?: number })?.status;
          const isRetryable =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            raw.includes('unavailable') ||
            raw.includes('overloaded') ||
            raw.includes('internal');

          if (!isRetryable || attempt === modelAttempts.length - 1) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
        }
      }

      if (lastError) {
        throw lastError;
      }

      if (!aborted && !res.writableEnded) {
        res.write('data: [DONE]\n\n');
      }
    } catch (err) {
      const { message } = formatGeminiError(err);
      if (!aborted && !res.writableEnded) {
        res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
