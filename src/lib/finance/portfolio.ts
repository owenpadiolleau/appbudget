import { holdingCost, holdingValue, accountValue, untrackedInvested } from './accounts';
import { sum } from './money';
import type { Account, AssetKind, Holding, Transaction } from './types';

/** Nature d'une ligne : celle choisie, sinon devinée depuis son nom. */
export function assetKind(h: Pick<Holding, 'name' | 'asset' | 'coinId'>): AssetKind {
  if (h.asset) return h.asset;
  if (h.coinId) return 'crypto';
  const n = h.name.toUpperCase();
  if (/\b(BTC|ETH|SOL|XRP|ADA|DOGE|BITCOIN|ETHEREUM|SOLANA|CRYPTO|USDT|USDC|BNB|DOT|AVAX|LINK|MATIC|LTC)\b/.test(n)) return 'crypto';
  if (/\b(ETF|UCITS|TRACKER|MSCI|S&P|SP500|S P 500|STOXX|NASDAQ|CAC 40|WORLD|ISHARES|IS\.|AMUNDI|LYXOR|BNPP|BNP PARIBAS EASY|XTRACKERS|VANGUARD|SPDR|INVESCO|HSBC|EMERGING|EUROPE 600)\b|\.ETF\b|\bPEA\b/.test(n)) return 'etf';
  return 'stock';
}

export const ASSET_LABEL: Record<AssetKind, string> = { etf: 'ETF', stock: 'Actions', crypto: 'Crypto' };

/** Identifiants CoinGecko des cryptos les plus courantes (sinon recherche par nom). */
const COINS: Record<string, string> = {
  BTC: 'bitcoin', BITCOIN: 'bitcoin', ETH: 'ethereum', ETHEREUM: 'ethereum', SOL: 'solana', SOLANA: 'solana',
  XRP: 'ripple', ADA: 'cardano', CARDANO: 'cardano', DOGE: 'dogecoin', DOGECOIN: 'dogecoin', BNB: 'binancecoin',
  DOT: 'polkadot', AVAX: 'avalanche-2', LINK: 'chainlink', LTC: 'litecoin', LITECOIN: 'litecoin', USDT: 'tether',
  USDC: 'usd-coin', TRX: 'tron', TON: 'the-open-network', SHIB: 'shiba-inu', PEPE: 'pepe', SUI: 'sui', ATOM: 'cosmos',
};

/** Identifiant CoinGecko deviné depuis le nom (« Bitcoin », « BTC », « ETH (Ledger) »). */
export function guessCoinId(name: string): string | undefined {
  const words = name.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  for (const w of words) if (COINS[w]) return COINS[w];
  return undefined;
}

export interface PortfolioSummary {
  /** Valeur totale : lignes + liquidités. */
  value: number;
  holdingsValue: number;
  /** Achats des relevés pas encore suivis en ligne (au prix d'achat). */
  untracked: number;
  cash: number;
  /** Argent versé sur le compte (versements − retraits), ou `null` si inconnu. */
  deposited: number | null;
  /** Valeur − versé : ce que le compte a vraiment rapporté. */
  gain: number | null;
  gainPct: number | null;
  /** Prix de revient des lignes suivies. */
  cost: number;
  byKind: { kind: AssetKind; value: number; holdings: Holding[] }[];
}

/**
 * Bilan d'un compte-titres. Le versé vient des relevés importés (+ ce qui a été versé avant),
 * ou, sans relevé, des virements d'épargne saisis dans le budget.
 */
export function portfolioSummary(account: Account, txs: readonly Transaction[] = []): PortfolioSummary {
  const holdings = account.holdings ?? [];
  const holdingsValue = sum(holdings.map(holdingValue));
  const cash = account.cash ?? 0;
  const value = accountValue(account);
  const history = account.history ?? [];
  let deposited: number | null = null;
  if (history.length > 0) {
    deposited = sum([
      account.depositedBefore ?? 0,
      ...history.filter((o) => o.kind === 'deposit').map((o) => o.amount),
      ...history.filter((o) => o.kind === 'withdrawal').map((o) => -o.amount),
    ]);
  } else {
    const mine = txs.filter((t) => t.targetAccountId === account.id && !t.recurring);
    if (mine.length || account.depositedBefore) {
      deposited = sum([
        account.depositedBefore ?? 0,
        ...mine.filter((t) => t.type === 'saving').map((t) => t.amount),
        ...mine.filter((t) => t.type === 'withdrawal').map((t) => -t.amount),
      ]);
    }
  }
  const gain = deposited !== null && deposited > 0 ? sum([value, -deposited]) : null;
  const kinds: AssetKind[] = ['etf', 'stock', 'crypto'];
  const byKind = kinds
    .map((kind) => {
      const list = holdings.filter((h) => assetKind(h) === kind);
      return { kind, value: sum(list.map(holdingValue)), holdings: list };
    })
    .filter((g) => g.holdings.length > 0);
  return {
    value,
    holdingsValue,
    untracked: untrackedInvested(account),
    cash,
    deposited,
    gain,
    gainPct: gain !== null && deposited ? gain / deposited : null,
    cost: sum(holdings.map(holdingCost)),
    byKind,
  };
}

/** Identifiants des cryptos à cours en direct, tous comptes confondus. */
export const liveCoinIds = (accounts: readonly Account[]): string[] =>
  [...new Set(accounts.flatMap((a) => (a.holdings ?? []).map((h) => h.coinId).filter((id): id is string => !!id)))].sort();

/** Applique des cours reçus (en euros, par identifiant CoinGecko) aux lignes concernées. */
export function withLivePrices(accounts: readonly Account[], prices: Readonly<Record<string, number>>, at: string): Account[] {
  return accounts.map((a) => {
    if (!a.holdings?.some((h) => h.coinId && prices[h.coinId] !== undefined)) return a;
    return {
      ...a,
      holdings: a.holdings.map((h) => {
        const p = h.coinId ? prices[h.coinId] : undefined;
        return p !== undefined && p > 0 ? { ...h, price: p, priceAt: at } : h;
      }),
    };
  });
}

/** Symboles des actions et ETF à cours automatique, tous comptes confondus. */
export const liveTickers = (accounts: readonly Account[]): string[] =>
  [...new Set(accounts.flatMap((a) => (a.holdings ?? []).map((h) => h.ticker?.toUpperCase()).filter((t): t is string => !!t)))].sort();

/** Applique des cours d'actions / ETF (par symbole) aux lignes concernées. */
export function withTickerPrices(accounts: readonly Account[], prices: Readonly<Record<string, number>>, at: string): Account[] {
  return accounts.map((a) => {
    if (!a.holdings?.some((h) => h.ticker && prices[h.ticker.toUpperCase()] !== undefined)) return a;
    return {
      ...a,
      holdings: a.holdings.map((h) => {
        const p = h.ticker ? prices[h.ticker.toUpperCase()] : undefined;
        return p !== undefined && p > 0 ? { ...h, price: p, priceAt: at } : h;
      }),
    };
  });
}
