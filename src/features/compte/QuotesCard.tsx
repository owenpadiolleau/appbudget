import { CandlestickChart, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Field } from '../../components/ui/Field';
import { formatEUR } from '../../lib/format';
import { DAILY_QUOTES, getQuotesKey, quotesLeft, setQuotesKey, testQuotesKey } from '../../lib/stockQuotes';

/** Réglage « Cours de la bourse » : clé gratuite EODHD, gardée sur l'appareil, pour les cours des actions et ETF. */
export function QuotesCard() {
  const [saved, setSaved] = useState(getQuotesKey());
  const [key, setKey] = useState(saved);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setQuotesKey(key);
    setSaved(key.trim());
    if (!key.trim()) {
      setStatus({ ok: true, text: 'Clé retirée. Les cours se mettent à jour à la main.' });
      return;
    }
    setBusy(true);
    try {
      const vinci = await testQuotesKey(key.trim());
      setStatus({ ok: true, text: `Ça marche : Vinci cote ${formatEUR(vinci)}. Les lignes reliées à un titre se mettront à jour toutes seules.` });
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? e.message : 'La clé n’a pas pu être vérifiée.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="rise flex flex-col gap-3 p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
        <CandlestickChart size={18} aria-hidden="true" /> Cours de la bourse
      </h2>
      <p className="text-[13px] text-muted">
        Pour le cours de tes actions et ETF (toutes les places, avec 15 à 20 min de retard), colle ta clé gratuite EODHD. Elle reste sur cet appareil.
        La crypto, elle, est déjà en direct sans clé.
      </p>
      <a
        href="https://eodhd.com/register"
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1 self-start text-[13px] font-bold underline underline-offset-2"
      >
        Créer ma clé gratuite <ExternalLink size={14} aria-hidden="true" />
      </a>
      <Field label="Clé EODHD" value={key} onChange={setKey} autoComplete="off" spellCheck={false} placeholder="Colle ta clé ici" />
      <button
        type="button"
        onClick={() => void save()}
        disabled={busy || key.trim() === saved}
        className="press min-h-11 rounded-2xl bg-accent text-[14px] font-bold text-accent-ink disabled:opacity-40"
      >
        {busy ? 'Vérification…' : saved && !key.trim() ? 'Retirer la clé' : 'Enregistrer et tester ma clé'}
      </button>
      {status && (
        <p role="status" className={`text-[13px] font-semibold ${status.ok ? 'text-income' : 'text-danger'}`}>
          {status.text}
        </p>
      )}
      {saved && (
        <p className="text-[12px] text-muted">
          Offre gratuite : {DAILY_QUOTES} cours par jour (un par titre). Il en reste {quotesLeft()} aujourd'hui. L'app actualise au plus toutes les 2 heures.
        </p>
      )}
    </Card>
  );
}
