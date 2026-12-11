/**
 * Relais de Budget & Patrimoine (Cloudflare Worker, offre gratuite).
 *
 * 1. Cours de bourse : EODHD n'autorise pas les appels venant directement d'une app web (pas d'en-tête CORS).
 *    Le relais transmet la demande telle quelle et ajoute l'en-tête qui manque. La clé EODHD de chaque
 *    utilisateur voyage dans la demande, jamais stockée ici.
 * 2. Assistant (POST /chat), 100 % gratuit : le relais cherche les actualités récentes sur Google Actualités (flux RSS public),
 *    puis les fait résumer par un modèle d'IA ouvert de Cloudflare (Workers AI, quota gratuit de 10 000 « neurones »
 *    par jour, soit environ 200 questions). Sur l'offre gratuite, rien ne peut être facturé : au-delà du quota, l'assistant
 *    répond « réessaie demain ». Il faut seulement une liaison « Workers AI » nommée AI sur le Worker.
 *    Le code d'accès (secret CHAT_CODE) garde ce quota pour toi.
 *
 * Le relais ne garde rien et ne journalise rien.
 */
const ALLOWED_ORIGINS = ['https://owenpadiolleau.github.io', 'http://localhost:5173', 'http://localhost:4173'];

const MODEL = '@cf/google/gemma-4-26b-a4b-it';
const MAX_MESSAGES = 12;
const MAX_CHARS = 2000;
const MAX_CONTEXT = 6000;
const MAX_NEWS = 8;

const SYSTEM = `Tu es l'assistant de l'app « Budget & Patrimoine ». Tu aides une personne à comprendre l'actualité des marchés et ses propres placements (PEA, ETF, actions, livrets, crypto).

Comment répondre :
- En français, en tutoyant, simplement et clairement. Commence par l'essentiel en 2 ou 3 phrases, puis les détails utiles. Pas plus de 200 mots.
- Pour l'actualité, appuie-toi UNIQUEMENT sur les articles fournis (titre, source, date). Cite la source et la date des faits. Si les articles ne parlent pas du sujet, dis-le franchement au lieu d'inventer, et donne seulement des repères généraux.
- Tu ne connais pas les cours du jour, sauf ceux du portefeuille fourni.
- Quand son portefeuille est fourni, relie ta réponse à ses lignes (poids, plus-value, exposition).
- Sois honnête : présente les arguments pour et contre, rappelle les risques, ne promets jamais de rendement.
- Tu n'es pas un conseiller en investissement agréé : pas d'ordre d'achat ou de vente. Dis-le en une phrase seulement quand on te demande quoi acheter ou vendre.
- Pas de tableaux : des phrases et, si besoin, quelques puces.`;

const json = (body, status, cors) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const decode = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .trim();
const tag = (item, name) => decode(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(item)?.[1] ?? '');

/** Articles d'un flux RSS (Google Actualités) : titre, lien, source, date. */
export function parseNews(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const source = tag(item, 'source') || tag(item, 'News:Source');
    let title = tag(item, 'title');
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
    const date = new Date(tag(item, 'pubDate'));
    return { title, url: tag(item, 'link'), source, date: Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10) };
  });
}

/** Mots de liaison retirés de la question avant la recherche (« pourquoi nvidia baisse » → « nvidia baisse »). */
const STOP = new Set(
  "a à au aux avec ce ces cette c'est est-ce comment combien d dans de des du elle en est et faire fait il je l la le les leur ma mes mon moment ne neuf nos notre on ou où par pas peux pour pourquoi quand que quel quelle quels qu qui quoi sa se ses son sont sur t ta tes ton tu un une vos votre vs y aujourd'hui actuellement en ce moment dis moi explique".split(' '),
);
export function newsQuery(question) {
  return question
    .replace(/[’]/g, "'")
    .split(/[\s?!.,;:()«»"]+/)
    .map((w) => w.replace(/^(l|d|qu|j|c|t|s|n)'/i, ''))
    .filter((w) => w && !STOP.has(w.toLowerCase()))
    .join(' ')
    .slice(0, 120);
}

const FEEDS = [
  (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:30d`)}&hl=fr&gl=FR&ceid=FR:fr`,
  (q) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setlang=fr-FR&cc=FR`,
];

/** Articles récents : Google Actualités, sinon Bing Actualités (flux RSS publics, gratuits, sans clé). */
export async function searchNews(query) {
  const q = newsQuery(query);
  if (!q) return { query: q, items: [], tried: [] };
  const tried = [];
  for (const feed of FEEDS) {
    const url = feed(q);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', Accept: 'application/rss+xml, application/xml, text/xml' },
        redirect: 'follow',
      });
      const xml = res.ok ? await res.text() : '';
      const items = parseNews(xml).filter((n) => n.title && n.url).slice(0, MAX_NEWS);
      tried.push({ host: new URL(url).host, status: res.status, items: items.length });
      if (items.length) return { query: q, items, tried };
    } catch (e) {
      tried.push({ host: new URL(url).host, error: String(e?.message ?? e).slice(0, 100) });
    }
  }
  return { query: q, items: [], tried };
}

async function chat(request, env, cors) {
  if (!env.AI) return json({ error: 'L’assistant n’est pas activé sur le relais (liaison Workers AI « AI » manquante).' }, 503, cors);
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

  const question = messages.at(-1).content;
  const news = (await searchNews(question)).items;
  const context = typeof body.context === 'string' && body.context.trim() ? body.context.slice(0, MAX_CONTEXT) : '';
  const today = new Date().toISOString().slice(0, 10);
  const articles = news.length
    ? news.map((n, i) => `[${i + 1}] ${n.title} (${n.source || 'source inconnue'}, ${n.date || 'date inconnue'})`).join('\n')
    : 'Aucun article récent trouvé pour cette question.';
  const system = `${SYSTEM}

Date du jour : ${today}.

Articles récents trouvés sur Google Actualités pour la dernière question :
${articles}

${context ? `Portefeuille de la personne (calculé par l'app) :\n${context}` : 'La personne n’a pas partagé son portefeuille.'}`;

  let out;
  try {
    out = await env.AI.run(MODEL, { messages: [{ role: 'system', content: system }, ...messages], max_completion_tokens: 3000 });
  } catch (e) {
    const msg = String(e?.message ?? e);
    if (/neuron|quota|limit|4006|capacity/i.test(msg)) return json({ error: 'Le quota gratuit du jour est épuisé : réessaie demain.' }, 429, cors);
    return json({ error: 'L’assistant ne répond pas pour le moment, réessaie dans un instant.' }, 502, cors);
  }
  const text = String(out?.choices?.[0]?.message?.content ?? out?.response ?? '').trim();
  if (!text) return json({ error: 'Réponse vide, réessaie.' }, 502, cors);
  return json({ text, sources: news.slice(0, 5).map((n) => ({ url: n.url, title: n.source ? `${n.title} · ${n.source}` : n.title })) }, 200, cors);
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
    // Test des actualités (sans IA) : /news?q=nvidia
    if (url.pathname === '/news' && request.method === 'GET') {
      return json(await searchNews(url.searchParams.get('q') ?? ''), 200, cors);
    }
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
