// Cloudflare Worker "gold-hours-ai": answers chat questions for the Gold Hours site
// with an open-source model on Workers AI. Binding: AI (Workers AI).
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const ALLOWED = ['https://ogetynarendra6-sys.github.io', 'http://localhost:8765'];

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    if (request.method !== 'POST') return new Response('Gold Hours AI is running.', { headers: cors(origin) });
    if (!ALLOWED.includes(origin)) return new Response('Forbidden', { status: 403 });
    let body;
    try { body = await request.json(); } catch (e) { return new Response('Bad JSON', { status: 400, headers: cors(origin) }); }
    const msgs = Array.isArray(body.messages) ? body.messages.slice(-6) : [];
    const clean = msgs
      .filter(m => m && ['system', 'user', 'assistant'].includes(m.role) && typeof m.content === 'string')
      .map(m => ({ role: m.role, content: m.content.slice(0, m.role === 'system' ? 9000 : 1500) }));
    if (!clean.length || clean[clean.length - 1].role !== 'user') return new Response('No question', { status: 400, headers: cors(origin) });
    try {
      const stream = await env.AI.run(MODEL, { messages: clean, max_tokens: 500, temperature: 0.3, stream: true, chat_template_kwargs: { enable_thinking: false } });
      return new Response(stream, { headers: { ...cors(origin), 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e && e.message || e) }), { status: 502, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
    }
  },
};
