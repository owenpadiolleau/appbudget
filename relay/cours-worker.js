/**
 * Relais de Budget & Patrimoine (Cloudflare Worker, offre gratuite).
 *
 * 1. Cours de bourse : EODHD n'autorise pas les appels venant directement d'une app web (pas d'en-tête CORS).
 *    Le relais transmet la demande telle quelle et ajoute l'en-tête qui manque. La clé EODHD de chaque
 *    utilisateur voyage dans la demande, jamais stockée ici.
 * 2. Assistant (POST /chat) : transmet la question à Claude (API Anthropic) avec la recherche web.
 *    La clé Anthropic est un secret du Worker (ANTHROPIC_API_KEY), jamais dans l'app.
 *    Le code d'accès (secret CHAT_CODE) évite que quelqu'un d'autre utilise ton crédit.
 *
 * Le relais ne garde rien et ne journalise rien.
 */
const ALLOWED_ORIGINS = ['https://owenpadiolleau.github.io', 'http://localhost:5173', 'http://localhost:4173'];

const MODEL = 'claude-opus-5-5';
const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;
const MAX_CONTEXT = 8000;

const SYSTEM = `Tu es l'assistant de l'app « Budget & Patrimoine ». Tu aides une personne à comprendre l'actualité des marchés et ses propres placements (PEA, ETF, actions, livrets, crypto).

Comment répondre :
- En français, en tutoyant, simplement et clairement. Commence par l'essentiel en 2 ou 3 phrases, puis les détails utiles. Reste court : pas plus de 250 mots sauf si on te demande plus.
- Pour toute question sur l'actualité, un cours ou une entreprise, fais une recherche web et appuie-toi sur des sources récentes. Donne les dates des faits.
- Quand son portefeuille est fourni, relie ta réponse à ses lignes (poids, plus-value, exposition) : c'est ce qui rend ta réponse utile.
- Sois honnête : dis quand tu n'es pas sûr, présente les arguments pour et contre, rappelle les risques. Ne promets jamais de rendement.
- Tu n'es pas un conseiller en investissement agréé : tu donnes de l'information et des pistes de réflexion, pas d'ordre d'achat ou de vente. Dis-le en une phrase seulement quand la question demande quoi acheter ou vendre.
- Pas de tableaux : des phrases et, si besoin, quelques puces.`;

const json = (body, status, cors) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/** Réponse de Claude → texte + sources citées. */
function readReply(message) {
  const parts = [];
  const sources = new Map();
  for (const block of message.content ?? []) {
    if (block.type !== 'text') continue;
    parts.push(block.text);
    for (const c of block.citations ?? []) {
      if (c.url && !sources.has(c.url)) sources.set(c.url, c.title || c.url);
    }
  }
  return { text: parts.join('').trim(), sources: [...sources].map(([url, title]) => ({ url, title })) };
}

async function chat(request, env, cors) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'L’assistant n’est pas configuré sur le relais (clé Anthropic manquante).' }, 503, cors);
  if (env.CHAT_CODE && request.headers.get('X-Chat-Code') !== env.CHAT_CODE) {
    return json({ error: 'Code d’accès à l’assistant incorrect.' }, 401, cors);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Demande illisible.' }, 400, cors);
  }
  const history = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
  const messages = history
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({ role: m.role, content: m.text.slice(0, MAX_CHARS) }));
  if (messages.length === 0 || messages.at(-1).role !== 'user') return json({ error: 'Question manquante.' }, 400, cors);
  while (messages[0].role !== 'user') messages.shift();

  const context = typeof body.context === 'string' && body.context.trim() ? body.context.slice(0, MAX_CONTEXT) : '';
  const today = new Date().toISOString().slice(0, 10);
  const system = [
    { type: 'text', text: SYSTEM },
    { type: 'text', text: `Date du jour : ${today}.${context ? `\n\nPortefeuille de la personne (calculé par l'app) :\n${context}` : '\n\nLa personne n’a pas partagé son portefeuille.'}` },
  ];

  const params = {
    model: MODEL,
    max_tokens: 8000,
    system,
    output_config: { effort: 'medium' },
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }],
    fallbacks: 'default',
    messages,
  };
  let container;
  // Recherche web : l'API peut mettre le tour en pause ; on le reprend tel quel (5 fois au plus).
  for (let i = 0; i < 6; i++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify(container ? { ...params, container } : params),
    });
    const message = await res.json().catch(() => null);
    if (!res.ok || !message) {
      const status = res.status === 429 || res.status === 529 ? 503 : 502;
      const detail = message?.error?.message ?? `erreur ${res.status}`;
      return json({ error: res.status === 401 ? 'Clé Anthropic refusée : vérifie le secret du relais.' : `L’assistant ne répond pas (${detail}).` }, status, cors);
    }
    if (message.container?.id) container = message.container.id;
    if (message.stop_reason === 'pause_turn') {
      params.messages = [...params.messages, { role: 'assistant', content: message.content }];
      continue;
    }
    if (message.stop_reason === 'refusal') return json({ error: 'L’assistant ne peut pas répondre à cette question.' }, 200, cors);
    const reply = readReply(message);
    if (!reply.text) return json({ error: 'Réponse vide, réessaie.' }, 502, cors);
    return json(reply, 200, cors);
  }
  return json({ error: 'La recherche a pris trop de temps, réessaie.' }, 504, cors);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Chat-Code',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const url = new URL(request.url);
    if (url.pathname === '/chat') {
      if (request.method !== 'POST') return new Response('Introuvable', { status: 404, headers: cors });
      if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origine non autorisée.' }, 403, cors);
      return chat(request, env ?? {}, cors);
    }
    if (request.method !== 'GET' || !/^\/api\/(real-time|search|eod)\/[^/]+$/.test(url.pathname)) {
      return new Response('Introuvable', { status: 404, headers: cors });
    }
    const upstream = await fetch(`https://eodhd.com${url.pathname}${url.search}`, { headers: { Accept: 'application/json' } });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: { ...cors, 'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store' },
    });
  },
};
