import { ArrowDownLeft, ArrowUpRight, Coins, FileUp, Percent, Receipt, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { formatDay, formatMonth, monthName } from '../../lib/dates';
import {
  accountFlows,
  historyByMonth,
  investedByLine,
  isPortfolio,
  lineKey,
  netDeposit,
  type Account,
  type AccountOpKind,
  type LineInvestment,
} from '../../lib/finance';
import { formatEUR, formatEURRound, formatSigned } from '../../lib/format';

const KIND: Record<AccountOpKind, { label: string; icon: typeof Coins; color: string; sign: 1 | -1 }> = {
  deposit: { label: 'Versement', icon: ArrowDownLeft, color: 'var(--income)', sign: 1 },
  withdrawal: { label: 'Retrait', icon: ArrowUpRight, color: 'var(--expense)', sign: -1 },
  interest: { label: 'Intérêts', icon: Percent, color: 'var(--income)', sign: 1 },
  buy: { label: 'Achat', icon: ShoppingBag, color: 'var(--saving)', sign: -1 },
  sell: { label: 'Vente', icon: Coins, color: 'var(--saving)', sign: 1 },
  fee: { label: 'Frais', icon: Receipt, color: 'var(--muted)', sign: -1 },
  dividend: { label: 'Dividende', icon: Coins, color: 'var(--income)', sign: 1 },
  other: { label: 'Autre', icon: Coins, color: 'var(--muted)', sign: 1 },
};

/** Activité d'un compte d'épargne lue dans ses relevés : bilan du mois, lignes investies, historique. */
export function AccountActivity({
  account,
  onImport,
  onAddLine,
  part = 'all',
}: {
  account: Account;
  onImport: () => void;
  onAddLine: (line: LineInvestment) => void;
  /** Page PEA en onglets : « lines » = achats pas encore suivis, « history » = mois et historique. */
  part?: 'all' | 'lines' | 'history';
}) {
  const months = historyByMonth(account);
  const [showAll, setShowAll] = useState(false);
  const last = months[0];
  const flows = last ? accountFlows(account, last.month) : null;
  const known = new Set((account.holdings ?? []).map((h) => lineKey(h.opLabel ?? h.name)));
  const all = isPortfolio(account) && part !== 'history' ? investedByLine(account) : [];
  // Dans l'onglet Lignes, les titres déjà suivis ont leur carte : on ne garde que les achats à suivre.
  const lines = part === 'lines' ? all.filter((l) => !known.has(lineKey(l.name)) && l.invested > 0) : all;
  const history = part !== 'lines';

  return (
    <>
      {history && flows && last && (
        <section className="flex flex-col gap-2">
          <h3 className="text-[15px] font-extrabold">En {monthName(last.month)}</h3>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Versé" value={formatEURRound(flows.deposit)} color="var(--income)" />
            <Stat label="Retiré" value={formatEURRound(flows.withdrawal)} color="var(--expense)" />
            {isPortfolio(account) ? (
              <>
                <Stat label="Investi en bourse" value={formatEURRound(flows.buy - flows.sell)} color="var(--saving)" />
                <Stat label="Frais" value={formatEUR(flows.fee)} color="var(--muted)" />
              </>
            ) : (
              <>
                <Stat label="Solde net du mois" value={formatSigned(netDeposit(flows))} color={netDeposit(flows) >= 0 ? 'var(--income)' : 'var(--expense)'} />
                <Stat label="Intérêts" value={formatEUR(flows.interest)} color="var(--income)" />
              </>
            )}
          </div>
        </section>
      )}

      {lines.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-[15px] font-extrabold">{part === 'lines' ? 'Achats pas encore suivis' : 'Investi par ligne'}</h3>
          <p className="-mt-1 text-[12px] text-muted">D'après tes relevés (achats, frais compris). Le relevé espèces ne donne pas le nombre de titres.</p>
          <ul className="flex flex-col gap-1.5">
            {lines.map((l) => (
              <li key={l.name} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-bold">{l.name}</span>
                  <span className="block text-[11px] text-muted">
                    {l.buys} achat{l.buys > 1 ? 's' : ''} · dernier le {formatDay(l.lastDate)}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-0.5">
                  <span className="tabular text-[14px] font-extrabold">{formatEUR(l.invested)}</span>
                  {!known.has(lineKey(l.name)) && (
                    <button type="button" onClick={() => onAddLine(l)} className="press text-[11px] font-bold text-accent">
                      + Suivre sa valeur
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {history && <button
        type="button"
        onClick={onImport}
        className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-line text-[14px] font-bold"
      >
        <FileUp size={18} aria-hidden="true" /> Importer un relevé de ce compte
      </button>}

      {history && months.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-[15px] font-extrabold">Historique</h3>
          {(showAll ? months : months.slice(0, 2)).map((m) => (
            <div key={m.month} className="flex flex-col">
              <p className="pb-1 text-[12px] font-bold text-muted">{formatMonth(m.month)}</p>
              <ul className="flex flex-col">
                {m.ops.map((op) => {
                  const k = KIND[op.kind];
                  const Icon = k.icon;
                  return (
                    <li key={op.id} className="flex min-h-12 items-center gap-3">
                      <span
                        className="flex size-9 shrink-0 items-center justify-center rounded-full"
                        style={{ background: `color-mix(in srgb, ${k.color} 13%, var(--surface))`, color: k.color }}
                      >
                        <Icon size={16} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{op.kind === 'buy' || op.kind === 'sell' ? `${k.label} · ${op.label}` : op.label}</span>
                        <span className="block text-[11px] text-muted">{formatDay(op.date)}</span>
                      </span>
                      <span className="tabular text-[13px] font-bold">{formatSigned(k.sign * op.amount)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {months.length > 2 && !showAll && (
            <button type="button" onClick={() => setShowAll(true)} className="press min-h-10 text-[13px] font-bold text-accent">
              Voir tout l'historique
            </button>
          )}
        </section>
      )}
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <p className="text-[11px] font-bold text-muted">{label}</p>
      <p className="tabular text-[17px] font-extrabold" style={{ color }}>
        {value}
      </p>
    </div>
  );
}
