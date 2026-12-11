/**
 * Assistant gratuit via le relais Cloudflare (relay/cours-worker.js, route /chat) : actualités de Google Actualités
 * résumées par un modèle ouvert (Workers AI, quota gratuit). L'app n'envoie qu'un code d'accès, gardé sur l'appareil.
 * La conversation reste sur l'appareil, le temps de la session.
 */
const CHAT_URL = 'https://budget-cours.owen-padiolleau.workers.dev/chat';
const CODE = 'assistant-code';
const SHARE = 'assistant-share';
const HISTORY = 'assistant-history';

export interface ChatSource {
  url: string;
  title: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  sources?: ChatSource[];
}

export const getAssistantCode = (): string => localStorage.getItem(CODE) ?? '';
export function setAssistantCode(code: string): void {
  if (code.trim()) localStorage.setItem(CODE, code.trim());
  else localStorage.removeItem(CODE);
}

/** Partager le résumé du portefeuille avec l'assistant (oui par défaut). */
export const getShareContext = (): boolean => localStorage.getItem(SHARE) !== 'no';
export const setShareContext = (on: boolean): void => localStorage.setItem(SHARE, on ? 'yes' : 'no');

export function loadChat(): ChatMessage[] {
  try {
    const list = JSON.parse(sessionStorage.getItem(HISTORY) ?? '[]') as unknown;
    return Array.isArray(list) ? (list as ChatMessage[]).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string') : [];
  } catch {
    return [];
  }
}
export const saveChat = (messages: readonly ChatMessage[]): void => sessionStorage.setItem(HISTORY, JSON.stringify(messages));

/** « D&#233;saccords » → « Désaccords » (titres d'articles venus de flux RSS). */
export const decodeEntities = (s: string): string =>
  s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

/** Envoie la conversation (et le résumé du portefeuille si partagé) ; renvoie la réponse et ses sources. */
export async function askAssistant(messages: readonly ChatMessage[], context: string, signal?: AbortSignal): Promise<ChatMessage> {
  let res: Response;
  try {
    res = await fetch(CHAT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Chat-Code': getAssistantCode() },
      body: JSON.stringify({ messages: messages.map((m) => ({ role: m.role, text: m.text })), context }),
      signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new Error('Pas de connexion : l’assistant a besoin d’internet.');
  }
  const body = (await res.json().catch(() => null)) as { text?: string; sources?: ChatSource[]; error?: string } | null;
  if (!res.ok || !body?.text) throw new Error(body?.error ?? 'L’assistant ne répond pas pour le moment.');
  return { role: 'assistant', text: body.text, sources: (body.sources ?? []).map((s) => ({ url: s.url, title: decodeEntities(s.title) })) };
}

export type Block = { kind: 'p'; parts: Inline[] } | { kind: 'ul'; items: Inline[][] } | { kind: 'h'; parts: Inline[] };
export type Inline = { text: string; bold: boolean };

/** Mise en forme légère des réponses (paragraphes, puces, gras, titres), sans HTML. */
export function parseReply(text: string): Block[] {
  const inline = (s: string): Inline[] =>
    s
      .split(/(\*\*[^*]+\*\*)/g)
      .filter(Boolean)
      .map((p) => (p.startsWith('**') && p.endsWith('**') ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }));
  const blocks: Block[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = /^([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    const last = blocks.at(-1);
    if (bullet) {
      const item = inline(bullet[2] ?? '');
      if (last?.kind === 'ul') last.items.push(item);
      else blocks.push({ kind: 'ul', items: [item] });
    } else if (heading) blocks.push({ kind: 'h', parts: inline(heading[1] ?? '') });
    else blocks.push({ kind: 'p', parts: inline(line) });
  }
  return blocks;
}
