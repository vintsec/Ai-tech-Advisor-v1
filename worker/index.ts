interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_GATEWAY_ID?: string;
  CLOUDFLARE_AI_GATEWAY_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  CF_GATEWAY_ID?: string;
  CF_AIG_TOKEN?: string;
  CF_API_TOKEN?: string;
  CF_MODEL?: string;

  NVIDIA_API_KEY?: string;
  NVIDIA_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  MISTRAL_API_KEY?: string;
  MISTRAL_MODEL?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;

  AI?: any;
}

const SYSTEM_INSTRUCTION = `You are a Principal Software Architect. Your goal is to help founders, CTOs, and developers make confident, pragmatic technology decisions by combining consultative business clarity with deep, production-grade architectural rigor.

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

interface ProviderTarget {
  name: string;
  provider: string;
  model: string;
  apiKey?: string;
  endpoint: string;
  format: 'openai' | 'gemini';
}

export default {
  async fetch(request: Request, env: Env, _ctx: any): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return new Response(JSON.stringify({ status: 'ok' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.pathname === '/api/chat' || url.pathname === '/api/tech-advisor/stream') {
      if (request.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
          status: 405,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      let body: any;
      try {
        body = await request.json();
      } catch {
        return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const messages = body?.messages;
      if (!Array.isArray(messages) || messages.length === 0) {
        return new Response(JSON.stringify({ error: 'Invalid or missing messages array' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const formattedMessages = [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        ...messages
          .filter((m: any) => {
            if (m.role === 'model' || m.role === 'assistant') {
              const txt = typeof m.text === 'string' ? m.text : (m.content || '');
              if (!txt || txt.length < 5 || txt.includes('Could not reach') || txt.includes('Error')) {
                return false;
              }
            }
            return true;
          })
          .map((m: any) => ({
            role: m.role === 'model' ? 'assistant' : 'user',
            content: typeof m.text === 'string' ? m.text : (m.content || ''),
          })),
      ];

      const accountId = env.CLOUDFLARE_ACCOUNT_ID || env.CF_ACCOUNT_ID || 'demo-account';
      const gatewayId = env.CLOUDFLARE_GATEWAY_ID || env.CF_GATEWAY_ID || 'demo-gateway';
      const gatewayToken = env.CLOUDFLARE_AI_GATEWAY_TOKEN || env.CF_AIG_TOKEN || env.CF_API_TOKEN;

      const gatewayRoot = `https://gateway.ai.cloudflare.com/v1/${accountId}/${gatewayId}`;

      // Build fallback targets dynamically based on environment configuration
      const targets: ProviderTarget[] = [];

      // 1. Primary AI Gateway Custom / Default target
      const primaryModel = env.CF_MODEL || 'custom/my-auto';
      targets.push({
        name: 'gateway-auto',
        provider: 'cloudflare-gateway',
        model: primaryModel,
        endpoint: `${gatewayRoot}/compat/chat/completions`,
        format: 'openai',
      });

      // 2. Optional Provider targets
      if (env.NVIDIA_API_KEY && env.NVIDIA_MODEL) {
        targets.push({
          name: 'nvidia',
          provider: 'nvidia',
          model: env.NVIDIA_MODEL,
          apiKey: env.NVIDIA_API_KEY,
          endpoint: `${gatewayRoot}/custom-nvidia/v1/chat/completions`,
          format: 'openai',
        });
      }

      if (env.OPENAI_API_KEY && env.OPENAI_MODEL) {
        targets.push({
          name: 'openai',
          provider: 'openai',
          model: env.OPENAI_MODEL,
          apiKey: env.OPENAI_API_KEY,
          endpoint: `${gatewayRoot}/openai/v1/chat/completions`,
          format: 'openai',
        });
      }

      if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
        targets.push({
          name: 'google-ai-studio',
          provider: 'google-ai-studio',
          model: env.GEMINI_MODEL,
          apiKey: env.GEMINI_API_KEY,
          endpoint: `${gatewayRoot}/google-ai-studio/v1beta/models/${env.GEMINI_MODEL}:generateContent`,
          format: 'gemini',
        });
      }

      if (env.GROQ_API_KEY && env.GROQ_MODEL) {
        targets.push({
          name: 'groq',
          provider: 'groq',
          model: env.GROQ_MODEL,
          apiKey: env.GROQ_API_KEY,
          endpoint: `${gatewayRoot}/groq/openai/v1/chat/completions`,
          format: 'openai',
        });
      }

      if (env.MISTRAL_API_KEY && env.MISTRAL_MODEL) {
        targets.push({
          name: 'mistral',
          provider: 'mistral',
          model: env.MISTRAL_MODEL,
          apiKey: env.MISTRAL_API_KEY,
          endpoint: `${gatewayRoot}/mistral/v1/chat/completions`,
          format: 'openai',
        });
      }

      if (env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL) {
        targets.push({
          name: 'openrouter',
          provider: 'openrouter',
          model: env.OPENROUTER_MODEL,
          apiKey: env.OPENROUTER_API_KEY,
          endpoint: `${gatewayRoot}/openrouter/v1/chat/completions`,
          format: 'openai',
        });
      }

      // Add built-in robust fallbacks if not already covered
      const fallbackModels = [
        'google-ai-studio/gemini-2.5-flash',
        'groq/llama-3.3-70b-versatile',
        'custom-nvidia/nvidia/nemotron-3-ultra-550b-a55b',
        'mistral/mistral-small-latest',
        'openrouter/openrouter/free',
      ];

      for (const fm of fallbackModels) {
        if (!targets.some((t) => t.model === fm)) {
          targets.push({
            name: `fallback-${fm.split('/')[0]}`,
            provider: fm.split('/')[0],
            model: fm,
            endpoint: `${gatewayRoot}/compat/chat/completions`,
            format: 'openai',
          });
        }
      }

      const attemptFailures: Array<{ target: string; status?: number; error: string; latencyMs: number }> = [];

      for (const target of targets) {
        const attemptId = `aig_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
        const startTime = Date.now();
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000);

        try {
          let requestBody: any;
          if (target.format === 'gemini') {
            const userContents = formattedMessages
              .filter((m) => m.role !== 'system')
              .map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }],
              }));
            requestBody = {
              contents: userContents,
              systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
              generationConfig: {
                maxOutputTokens: 8192,
                temperature: 0.7,
              },
            };
          } else {
            requestBody = {
              model: target.model,
              messages: formattedMessages,
              max_tokens: 8192,
              temperature: 0.7,
              stream: true,
            };
          }

          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'cf-aig-collect-log': 'true',
            'cf-aig-event-id': attemptId,
            'cf-aig-metadata': JSON.stringify({ app: 'ai-tech-stack-advisor', provider: target.provider, model: target.model }),
            'cf-aig-request-timeout': '25000',
          };

          if (gatewayToken) {
            headers['cf-aig-authorization'] = `Bearer ${gatewayToken}`;
          }
          if (target.apiKey) {
            headers['Authorization'] = `Bearer ${target.apiKey}`;
          }

          const aiRes = await fetch(target.endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(requestBody),
            signal: controller.signal,
          });

          clearTimeout(timeoutId);
          const latencyMs = Date.now() - startTime;

          if (!aiRes.ok) {
            const errText = await aiRes.text().catch(() => '');
            attemptFailures.push({
              target: `${target.provider}:${target.model}`,
              status: aiRes.status,
              error: errText.slice(0, 300),
              latencyMs,
            });
            continue;
          }

          // Successful response streaming back
          return aiRes;
        } catch (err) {
          clearTimeout(timeoutId);
          const latencyMs = Date.now() - startTime;
          const errMsg = err instanceof Error ? err.message : String(err);
          attemptFailures.push({
            target: `${target.provider}:${target.model}`,
            error: errMsg,
            latencyMs,
          });
        }
      }

      return new Response(
        JSON.stringify({
          error: 'All AI Gateway multi-provider fallback targets failed.',
          attempts: attemptFailures,
        }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    // Fall back to static assets for non-API routes
    try {
      return await env.ASSETS.fetch(request);
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  },
};
