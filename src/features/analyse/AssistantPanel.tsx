import { ArrowUp, ExternalLink, KeyRound, RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Card } from '../../components/ui/Card';
import {
  askAssistant,
  getAssistantCode,
  getShareContext,
  loadChat,
  parseReply,
  saveChat,
  setAssistantCode,
  setShareContext,
  type ChatMessage,
  type Inline,
} from '../../lib/assistant';

interface Props {
  /** Résumé du portefeuille (envoyé seulement si la personne l'accepte). */
  context: string;
  /** Questions proposées, adaptées à ses lignes. */
  suggestions: string[];
}

/** Discussion avec l'assistant : actualité des marchés et questions sur ses placements. */
export function AssistantPanel({ context, suggestions }: Props) {
  const [code, setCode] = useState(getAssistantCode());
  const [editingCode, setEditingCode] = useState(!getAssistantCode());
  const [messages, setMessages] = useState<ChatMessage[]>(loadChat);
  const [draft, setDraft] = useState('');
  const [share, setShare] = useState(getShareContext());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => {
    saveChat(messages);
    if (messages.length) end.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [messages, busy]);

  const send = async (list: ChatMessage[]) => {
    setMessages(list);
    setError(null);
    setBusy(true);
    ctrl.current = new AbortController();
    try {
      const reply = await askAssistant(list, share ? context : '', ctrl.current.signal);
      setMessages([...list, reply]);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'L’assistant ne répond pas pour le moment.');
    } finally {
      setBusy(false);
    }
  };
  const ask = (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setDraft('');
    void send([...messages, { role: 'user', text: q }]);
  };

  if (editingCode) {
    return (
      <Card className="rise flex flex-col gap-3 p-5">
        <span className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-saving">
          <KeyRound size={20} aria-hidden="true" />
        </span>
        <h2 className="text-[17px] font-extrabold">Activer l’assistant</h2>
        <p className="text-[13px] text-muted">
          L’assistant lit l’actualité des marchés et répond à tes questions sur tes placements, gratuitement. Il fonctionne avec le code d’accès choisi
          par la personne qui a installé le relais.
        </p>
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setAssistantCode(code);
            setEditingCode(!code.trim());
          }}
        >
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-bold text-muted">Code d’accès</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              type="password"
              autoComplete="off"
              className="min-h-12 rounded-2xl bg-surface-2 px-4 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-accent"
            />
          </label>
          <button type="submit" disabled={!code.trim()} className="press min-h-12 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink disabled:opacity-50">
            Enregistrer
          </button>
        </form>
      </Card>
    );
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Assistant">
      {messages.length === 0 && (
        <Card className="rise flex flex-col gap-3 p-5">
          <span className="flex size-11 items-center justify-center rounded-full text-saving" style={{ background: 'color-mix(in srgb, var(--saving) 13%, var(--surface))' }}>
            <Sparkles size={20} aria-hidden="true" />
          </span>
          <h2 className="text-[17px] font-extrabold">Pose ta question</h2>
          <p className="text-[13px] text-muted">
            Une baisse sur une action, l’actu d’un ETF, ton exposition à un secteur : l’assistant cherche les infos récentes et les relie à ton
            portefeuille.
          </p>
          <ul className="flex flex-col gap-2" aria-label="Suggestions">
            {suggestions.map((s) => (
              <li key={s}>
                <button type="button" onClick={() => ask(s)} className="press w-full rounded-2xl bg-surface-2 px-3.5 py-3 text-left text-[14px] font-semibold">
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ol className="flex flex-col gap-2.5" aria-live="polite">
        {messages.map((m, i) =>
          m.role === 'user' ? (
            <li key={i} className="ml-10 self-end rounded-3xl rounded-br-lg bg-ink px-4 py-2.5 text-[14px] font-medium text-surface">
              {m.text}
            </li>
          ) : (
            <li key={i} className="mr-4 flex flex-col gap-2 rounded-3xl rounded-bl-lg bg-surface p-4 text-[14px] leading-relaxed shadow-card">
              <Reply text={m.text} />
              {m.sources && m.sources.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-line pt-2">
                  <p className="text-[11px] font-bold text-muted">Sources</p>
                  <ul className="flex flex-col gap-1">
                    {m.sources.slice(0, 5).map((s) => (
                      <li key={s.url}>
                        <a href={s.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1.5 text-[12px] font-semibold text-accent">
                          <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
                          <span className="truncate">{s.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ),
        )}
        {busy && (
          <li className="mr-4 flex items-center gap-2 self-start rounded-3xl rounded-bl-lg bg-surface px-4 py-3 text-[13px] font-semibold text-muted shadow-card">
            <span className="size-2 animate-pulse rounded-full bg-saving" aria-hidden="true" />
            Je cherche dans l’actualité…
          </li>
        )}
      </ol>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3.5 text-[13px] shadow-card">
          <span className="font-semibold text-danger">{error}</span>
          {messages.at(-1)?.role === 'user' && (
            <button type="button" onClick={() => void send(messages)} className="press shrink-0 font-bold text-accent">
              Réessayer
            </button>
          )}
        </div>
      )}
      <div ref={end} />

      <form
        className="sticky bottom-[100px] flex items-end gap-2 rounded-3xl bg-surface p-2 shadow-float lg:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          ask(draft);
        }}
      >
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              ask(draft);
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Ex. : pourquoi Nvidia baisse aujourd’hui ?"
          aria-label="Ta question"
          className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-[15px] outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || busy}
          aria-label="Envoyer"
          className="press flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink disabled:opacity-40"
        >
          <ArrowUp size={20} strokeWidth={2.6} aria-hidden="true" />
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-muted">
        <label className="flex min-h-9 items-center gap-2">
          <input
            type="checkbox"
            checked={share}
            onChange={(e) => {
              setShare(e.target.checked);
              setShareContext(e.target.checked);
            }}
            className="size-4 accent-[var(--accent)]"
          />
          Partager le résumé de mon portefeuille
        </label>
        <span className="flex gap-3">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                ctrl.current?.abort();
                setBusy(false);
                setError(null);
                setMessages([]);
              }}
              className="press flex min-h-9 items-center gap-1 font-bold"
            >
              <RotateCcw size={13} aria-hidden="true" /> Nouvelle discussion
            </button>
          )}
          <button type="button" onClick={() => setEditingCode(true)} className="press min-h-9 font-bold">
            Code d’accès
          </button>
        </span>
      </div>
      <p className="px-1 text-[11px] leading-snug text-muted">
        Réponses d’une IA gratuite (Gemma, sur Cloudflare) à partir des titres de Google Actualités : elles peuvent contenir des erreurs, vérifie les sources. Ce ne sont pas des conseils en
        investissement personnalisés. Le résumé partagé contient tes montants et tes titres, jamais ton nom ni tes numéros de compte.
      </p>
    </section>
  );
}

function Reply({ text }: { text: string }) {
  const parts = (list: Inline[]) => list.map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : <span key={i}>{p.text}</span>));
  return (
    <div className="flex flex-col gap-2">
      {parseReply(text).map((b, i) =>
        b.kind === 'ul' ? (
          <ul key={i} className="flex list-disc flex-col gap-1 pl-5">
            {b.items.map((it, j) => (
              <li key={j}>{parts(it)}</li>
            ))}
          </ul>
        ) : b.kind === 'h' ? (
          <p key={i} className="font-extrabold">
            {parts(b.parts)}
          </p>
        ) : (
          <p key={i}>{parts(b.parts)}</p>
        ),
      )}
    </div>
  );
}
