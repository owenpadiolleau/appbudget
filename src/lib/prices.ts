/**
 * Cours des cryptos en direct via l'API publique de CoinGecko (gratuite, sans clé, appelée depuis l'appareil).
 * Seuls les identifiants des cryptos sont envoyés : jamais de montant ni de quantité.
 * Il n'existe pas d'équivalent gratuit et sans clé pour les ETF et actions d'Euronext : leur cours se met à jour à la main.
 */
const API = 'https://api.coingecko.com/api/v3';

export async function fetchCryptoPrices(ids: readonly string[], signal?: AbortSignal): Promise<Record<string, number>> {
  if (ids.length === 0) return {};
  const res = await fetch(`${API}/simple/price?ids=${ids.map(encodeURIComponent).join(',')}&vs_currencies=eur`, { signal });
  if (!res.ok) throw new Error(`Cours indisponibles (${res.status})`);
  const body = (await res.json()) as Record<string, { eur?: number }>;
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(body)) if (typeof v.eur === 'number') out[id] = v.eur;
  return out;
}

/** Cherche une crypto par son nom ou son symbole (« Solana », « PEPE »). */
export async function searchCoin(query: string): Promise<{ id: string; name: string; symbol: string } | undefined> {
  const res = await fetch(`${API}/search?query=${encodeURIComponent(query.trim())}`);
  if (!res.ok) return undefined;
  const body = (await res.json()) as { coins?: { id: string; name: string; symbol: string }[] };
  return body.coins?.[0];
}
