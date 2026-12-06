interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  CF_ACCOUNT_ID?: string;
  CF_GATEWAY_ID?: string;
  CF_AIG_TOKEN?: string;
  CF_API_TOKEN?: string;
  CF_MODEL?: string;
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

      const models = [
        env.CF_MODEL || 'custom/my-auto',
        'google-ai-studio/gemini-2.5-flash',
        'groq/llama-3.3-70b-versatile',
        'custom-nvidia/nvidia/nemotron-3-ultra-550b-a55b',
        'mistral/mistral-small-latest',
        'openrouter/openrouter/free',
      ];

      const accountId = env.CF_ACCOUNT_ID || 'demo-account';
      const gatewayId = env.CF_GATEWAY_ID || 'demo-gateway';
      const gatewayToken = env.CF_AIG_TOKEN || env.CF_API_TOKEN;

      if (!gatewayToken) {
        return new Response(JSON.stringify({ error: 'Missing Cloudflare AI Gateway token: CF_AIG_TOKEN or CF_API_TOKEN is not set.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const gatewayUrl = `https://gateway.ai.cloudflare.com/v1/${accountId}/${gatewayId}/compat/chat/completions`;

      let lastError = 'All AI fallback models failed.';
      for (const model of models) {
        try {
          const payload = {
            model,
            messages: formattedMessages,
            stream: true,
            max_tokens: 8192,
          };

          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'cf-aig-authorization': `Bearer ${gatewayToken}`,
            'cf-aig-metadata': JSON.stringify({ project: 'ai-tech-stack-advisor' }),
          };

          const aiRes = await fetch(gatewayUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
          });

          if (!aiRes.ok) {
            const errText = await aiRes.text().catch(() => '');
            lastError = `Model ${model} returned status ${aiRes.status}: ${errText}`;
            continue;
          }

          // Return successful streaming response from Cloudflare AI Gateway
          return aiRes;
        } catch (err) {
          lastError = `Model ${model} network error: ${err instanceof Error ? err.message : String(err)}`;
        }
      }

      return new Response(JSON.stringify({ error: lastError }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Fall back to static assets for non-API routes
    try {
      return await env.ASSETS.fetch(request);
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  },
};
