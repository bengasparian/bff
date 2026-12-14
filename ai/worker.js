// BFS's AI server: a free Cloudflare Worker with Workers AI (the free plan includes 10,000 Neurons a day, a few hundred
// Ask BFS answers; past that, Ask BFS gives its quick answers until midnight UTC). The page sends BFS's rules, the facts
// for the question and the last few messages; this runs an open model on them and streams the reply back. Nothing is
// stored. Only BFS's own pages may call it, requests and replies are capped, and one visitor can ask 20 questions in 10
// minutes. Setup: Workers & Pages > Create > Hello World, name it (BFS's is bff-ai), paste this code, then Settings > Bindings > Add >
// Workers AI with the name AI, and deploy. Put its address in accounts.json ("ai").
// Models, tried in order: the strongest model in Cloudflare's free tier first (gpt-oss-120b, 128k context, reasoning kept
// low so answers come fast and the free allocation lasts), then cheaper ones. Cloudflare retires models (Qwen3 30B went on
// Nov 20, 2026): a retired or unknown model is skipped automatically, and an option a model does not take is dropped.
const ORIGINS = ['https://bengasparian.github.io'];
const MODELS = [
  ['@cf/openai/gpt-oss-120b', [{ reasoning: { effort: 'low' } }, { reasoning_effort: 'low' }]],      // gpt-oss-120b (Apache 2.0)
  ['@cf/zai-org/glm-4.7-flash', [{ chat_template_kwargs: { enable_thinking: false } }]],              // GLM-4.7-Flash (MIT)
  ['@cf/google/gemma-4-26b-a4b-it', []],                                                               // Gemma 4 26B-A4B
  ['@cf/openai/gpt-oss-20b', [{ reasoning: { effort: 'low' } }]],                                      // gpt-oss-20b
];
const SEEN = new Map();
const cors = o => ({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' });
const json = (o, s, b) => new Response(JSON.stringify(b), { status: s, headers: { ...cors(o), 'content-type': 'application/json' } });
const gone = e => /deprecat|5028|5007|no such model|not found|unknown model|invalid model/i.test(String((e && e.message) || e));
const quota = e => /neuron|quota|daily|4006|exceeded/i.test(String((e && e.message) || e));
export default {
  async fetch(req, env) {
    const o = req.headers.get('Origin') || '', ok = ORIGINS.includes(o);
    if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: ok ? cors(o) : {} });
    if (req.method !== 'POST') return new Response('BFS AI: alive', { headers: { 'content-type': 'text/plain' } });
    if (!ok) return new Response('not allowed', { status: 403 });
    const ip = req.headers.get('CF-Connecting-IP') || '?', now = Date.now(), h = (SEEN.get(ip) || []).filter(t => now - t < 600000);
    if (h.length >= 20) return json(o, 429, { error: 'busy' });
    h.push(now); SEEN.set(ip, h); if (SEEN.size > 5000) SEEN.clear();
    let b; try { b = await req.json(); } catch (e) { return json(o, 400, { error: 'bad' }); }
    const sys = String(b.system || ''), msgs = Array.isArray(b.messages) ? b.messages.slice(-6) : [];
    const tot = sys.length + msgs.reduce((s, m) => s + String((m && m.content) || '').length, 0);
    if (!sys.startsWith('You are Ask BFS') || sys.length > 12000 || !msgs.length || tot > 40000) return json(o, 400, { error: 'bad' });
    const input = { messages: [{ role: 'system', content: sys }].concat(msgs.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').replace(/\s*\/no_think\s*$/, '') }))),
      max_tokens: Math.min(1600, +b.max_tokens || 900), temperature: Math.min(1, Math.max(0, +b.temperature || 0.6)), stream: true };
    // an option the model doesn't take: the same model without it; a retired model or another failure: the next model;
    // out of free answers for the day: stop (every model draws on the same daily allocation); at most 6 tries
    let last = null, tries = 0;
    for (const [model, extras] of MODELS) {
      for (const x of [...extras, {}]) {
        if (++tries > 6) break;
        try {
          const s = await env.AI.run(model, { ...input, ...x });
          return new Response(s, { headers: { ...cors(o), 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-bff-model': model } });
        } catch (e) {
          last = e;
          if (quota(e)) return json(o, 503, { error: 'ai', detail: String((e && e.message) || e).slice(0, 200) });
          if (gone(e) || !Object.keys(x).length) break;
        }
      }
    }
    return json(o, 503, { error: 'ai', detail: String((last && last.message) || last).slice(0, 200) });
  }
};
