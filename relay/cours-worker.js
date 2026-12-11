/**
 * Relais des cours de bourse pour Budget & Patrimoine (Cloudflare Worker, offre gratuite).
 *
 * EODHD n'autorise pas les appels venant directement d'une app web (pas d'en-tête CORS) :
 * ce relais transmet la demande telle quelle et ajoute l'en-tête qui manque.
 * Il ne garde rien, ne journalise rien, et ne relaie que la recherche de titres, les cours et leur historique.
 * La clé de chaque utilisateur reste la sienne : elle voyage dans la demande, jamais stockée ici.
 */
const ALLOWED_ORIGINS = ['https://owenpadiolleau.github.io', 'http://localhost:5173', 'http://localhost:4173'];

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') ?? '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const url = new URL(request.url);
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
