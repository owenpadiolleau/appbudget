import { AlertTriangle, ArrowLeft, CalendarClock, Check, ChevronDown, CircleDashed, FileUp, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet } from '../../components/ui/Sheet';
import { accountIcon } from '../../data/accountIcons';
import { findCategory } from '../../data/categories';
import { formatDay, monthName, shortDate } from '../../lib/dates';
import {
  accountFlows,
  accountValue,
  addHistory,
  canReceiveSaving,
  investedByLine,
  addMonths,
  monthOf,
  SHIFTABLE_INCOME,
  type IncomeShift,
  isPortfolio,
  sum,
  type Account,
} from '../../lib/finance';
import { formatEUR, formatEURRound, formatSigned } from '../../lib/format';
import {
  ACCEPTED_FILES,
  answerQuestion,
  holderTokens,
  looksLikeSavingsStatement,
  matchAccount,
  accountFromStatement,
  statementKind,
  type StatementKind,
  normalize,
  planImport,
  planSavingsImport,
  questionsFor,
  readStatementFile,
  ruleFrom,
  toTransactions,
  type Answer,
  type ImportItem,
  type ParsedStatement,
  type Rule,
} from '../../lib/import';
import { addAccount, addTransactions, replaceAccount, setCheckingBalanceAt, setIncomeShift, upsertRule } from '../../store/actions';
import type { AppData } from '../../store/types';
import { CategoryPicker } from './CategoryPicker';

type Phase =
  | { kind: 'pick'; error?: string }
  | { kind: 'loading' }
  | { kind: 'sections' }
  | { kind: 'which'; statement: ParsedStatement }
  | { kind: 'savings'; statement: ParsedStatement; account: Account; isNew?: boolean }
  | { kind: 'review'; statement: ParsedStatement };

interface Props {
  data: AppData;
  /** Import lancé depuis la fiche d'un compte d'épargne. */
  accountId?: string;
  /** Fichier déjà choisi (déposé sur le bouton +) : lu dès l'ouverture. */
  initialFile?: File;
  onClose: () => void;
  /** Applique l'import ; `month` = mois à afficher ensuite dans Budget. */
  onDone: (fn: (d: AppData) => AppData, message: string, month?: string) => void;
  /** Applique l'import d'un compte sans fermer la fiche (fichier qui contient plusieurs comptes). */
  onApply?: (fn: (d: AppData) => AppData, message: string) => void;
}

/** Fichier qui contient plusieurs comptes : on les importe un par un. */
interface Multi {
  statements: ParsedStatement[];
  done: number[];
  current?: number;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const digits = (s: string | undefined) => (s ?? '').replace(/\D/g, '');
const sameNumber = (a: string | undefined, b: string | undefined) => {
  const x = digits(a);
  const y = digits(b);
  return x.length >= 5 && y.length >= 5 && (x === y || x.endsWith(y) || y.endsWith(x));
};
const toneVar = (tone: string) => (tone === 'income' ? 'var(--income)' : tone === 'saving' ? 'var(--saving)' : `var(--tone-${tone})`);

/** Import d'un relevé : choix du fichier, questions sur les opérations inconnues, revue, ajout au budget. */
export function ImportSheet({ data, accountId, initialFile, onClose, onDone, onApply }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: initialFile ? 'loading' : 'pick' });
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const toTop = () => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
  const savingAccounts = data.accounts.filter(canReceiveSaving);

  const [multi, setMulti] = useState<Multi | null>(null);

  /** Envoie un relevé vers la bonne étape : compte courant, épargne connue, nouvelle épargne ou question. */
  const route = (statement: ParsedStatement) => {
    const chosen = savingAccounts.find((a) => a.id === accountId);
    const match = matchAccount(statement, savingAccounts);
    if (chosen) setPhase({ kind: 'savings', statement, account: chosen });
    else if (sameNumber(data.checkingNumber, statement.accountNumber)) setPhase({ kind: 'review', statement });
    else if (match) setPhase({ kind: 'savings', statement, account: match });
    // Livret / PEA inconnu de l'app : on prépare directement le compte qui va avec.
    else if (looksLikeSavingsStatement(statement)) setPhase({ kind: 'savings', statement, account: accountFromStatement(statement, crypto.randomUUID()), isNew: true });
    else if (savingAccounts.length > 0 && statement.accountNumber && !/CHEQUE|COURANT|DEPOT/.test(normalize(statement.accountLabel ?? ''))) {
      setPhase({ kind: 'which', statement });
    } else setPhase({ kind: 'review', statement });
  };

  const open = async (file: File) => {
    setPhase({ kind: 'loading' });
    try {
      const statements = (await readStatementFile(file)).filter((s) => s.ops.length > 0);
      if (statements.length === 0) {
        setPhase({ kind: 'pick', error: 'Aucune opération trouvée dans ce fichier.' });
        return;
      }
      if (statements.length === 1) {
        setMulti(null);
        route(statements[0]!);
        return;
      }
      setMulti({ statements, done: [] });
      setPhase({ kind: 'sections' });
    } catch (e) {
      setPhase({ kind: 'pick', error: e instanceof Error ? e.message : 'Lecture impossible.' });
    }
  };

  /** Fin de l'import d'un relevé : s'il reste d'autres comptes dans le fichier, on revient à la liste. */
  const finish = (fn: (d: AppData) => AppData, message: string, month?: string) => {
    const current = multi?.current;
    if (multi && current !== undefined && onApply) {
      const done = [...multi.done, current];
      if (done.length < multi.statements.length) {
        onApply(fn, message);
        setMulti({ ...multi, done, current: undefined });
        setPhase({ kind: 'sections' });
        toTop();
        return;
      }
    }
    onDone(fn, message, month);
  };

  const pickSection = (i: number) => {
    if (!multi) return;
    setMulti({ ...multi, current: i });
    route(multi.statements[i]!);
    toTop();
  };

  const started = useRef(false);
  useEffect(() => {
    if (!initialFile || started.current) return;
    started.current = true;
    void open(initialFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  return (
    <Sheet label="Importer un relevé" onClose={onClose}>
      <div ref={scroller} className="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1 pt-1 pb-2">
        {phase.kind === 'pick' && (
          <>
            <h2 className="text-center text-[18px] font-extrabold">Importer un relevé</h2>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) void open(f);
              }}
              className="press flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-line bg-surface-2 px-5 py-8 text-center"
            >
              <span className="flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink">
                <FileUp size={26} aria-hidden="true" />
              </span>
              <span className="text-[15px] font-extrabold">Choisir un relevé</span>
              <span className="text-[12px] text-muted">PDF de ta banque, ou export CSV / OFX</span>
            </button>
            <input
              ref={input}
              type="file"
              accept={ACCEPTED_FILES}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void open(f);
              }}
            />
            {phase.error && (
              <p className="flex gap-2 rounded-2xl bg-surface-2 p-3 text-[13px] font-semibold text-danger">
                <AlertTriangle size={18} className="shrink-0" aria-hidden="true" /> {phase.error}
              </p>
            )}
            <ul className="flex flex-col gap-2.5 text-[13px] text-muted">
              <li className="flex gap-2.5">
                <Lock size={16} className="mt-0.5 shrink-0 text-income" aria-hidden="true" />
                Ton relevé est lu sur cet appareil. Rien n'est envoyé sur internet.
              </li>
              <li className="flex gap-2.5">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-income" aria-hidden="true" />
                Les opérations déjà présentes ne sont pas ajoutées deux fois.
              </li>
              <li className="flex gap-2.5">
                <Check size={16} className="mt-0.5 shrink-0 text-income" aria-hidden="true" />
                Tu valides tout avant l'ajout, et l'app retient tes réponses pour la prochaine fois.
              </li>
            </ul>
          </>
        )}

        {phase.kind === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <CircleDashed size={32} className="animate-spin text-accent" aria-hidden="true" />
            <p className="text-[14px] font-bold">Lecture du relevé…</p>
          </div>
        )}

        {multi && phase.kind !== 'sections' && phase.kind !== 'loading' && phase.kind !== 'pick' && (
          <button
            type="button"
            onClick={() => {
              setMulti({ ...multi, current: undefined });
              setPhase({ kind: 'sections' });
            }}
            className="press flex min-h-9 items-center gap-1 self-start pt-1 text-[13px] font-bold text-muted"
          >
            <ArrowLeft size={16} aria-hidden="true" /> Autres comptes du fichier
          </button>
        )}

        {phase.kind === 'sections' && multi && <Sections multi={multi} onPick={pickSection} onClose={onClose} />}

        {phase.kind === 'which' && (
          <WhichAccount
            statement={phase.statement}
            accounts={savingAccounts}
            onChecking={() => setPhase({ kind: 'review', statement: phase.statement })}
            onAccount={(account, isNew) => setPhase({ kind: 'savings', statement: phase.statement, account, isNew })}
          />
        )}

        {phase.kind === 'savings' && (
          <SavingsStatement
            statement={phase.statement}
            account={phase.account}
            isNew={phase.isNew ?? false}
            onBack={() => setPhase({ kind: 'review', statement: phase.statement })}
            onOther={phase.isNew ? () => setPhase({ kind: 'which', statement: phase.statement }) : undefined}
            onConfirm={(fn, message) => finish(fn, message)}
          />
        )}

        {phase.kind === 'review' && <Review key={multi?.current ?? -1} data={data} statement={phase.statement} onDone={finish} toTop={toTop} />}
      </div>
    </Sheet>
  );
}

/** Liste des comptes trouvés dans le fichier : épargne d'abord, pour que l'app reconnaisse ensuite les virements vers ces comptes. */
function Sections({ multi, onPick, onClose }: { multi: Multi; onPick: (i: number) => void; onClose: () => void }) {
  const order = multi.statements
    .map((st, i) => ({ st, i, kind: statementKind(st) }))
    .sort((a, b) => Number(a.kind === 'checking') - Number(b.kind === 'checking') || a.i - b.i);
  const left = multi.statements.length - multi.done.length;
  return (
    <>
      <div className="text-center">
        <h2 className="text-[18px] font-extrabold">Ce fichier contient {multi.statements.length} comptes</h2>
        <p className="mt-1 text-[13px] text-muted">
          {left === multi.statements.length
            ? 'Importe-les un par un. Commence par l’épargne : l’app reconnaîtra ensuite tes virements vers ces comptes.'
            : `Plus que ${left} compte${left > 1 ? 's' : ''} à importer.`}
        </p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {order.map(({ st, i, kind }) => {
          const done = multi.done.includes(i);
          const dates = st.ops.map((o) => o.date).sort();
          return (
            <li key={i}>
              <button
                type="button"
                disabled={done}
                onClick={() => onPick(i)}
                className="press flex w-full items-center gap-3 rounded-card bg-surface-2 p-4 text-left disabled:opacity-70"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-extrabold">{st.accountLabel ?? KIND_LABEL[kind]}</span>
                  <span className="block text-[12px] text-muted">
                    {KIND_LABEL[kind]}
                    {st.accountNumber ? ` · n° ••••${digits(st.accountNumber).slice(-4)}` : ''} · {st.ops.length} opérations
                  </span>
                  <span className="block text-[12px] text-muted">
                    du {shortDate(dates[0]!)} au {shortDate(dates.at(-1)!)}
                    {st.closingBalance !== undefined ? ` · solde ${formatEUR(st.closingBalance)}` : ''}
                  </span>
                </span>
                {done ? (
                  <span className="flex shrink-0 items-center gap-1 text-[12px] font-bold text-income">
                    <Check size={16} aria-hidden="true" /> Importé
                  </span>
                ) : (
                  <span className="shrink-0 text-[13px] font-bold text-accent">Importer</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onClose} className="press min-h-11 text-[13px] font-bold text-muted">
        {multi.done.length ? 'Terminer' : 'Annuler'}
      </button>
    </>
  );
}

function WhichAccount({
  statement,
  accounts,
  onChecking,
  onAccount,
}: {
  statement: ParsedStatement;
  accounts: Account[];
  onChecking: () => void;
  onAccount: (a: Account, isNew?: boolean) => void;
}) {
  const savings = looksLikeSavingsStatement(statement);
  const fresh = useMemo(() => accountFromStatement(statement, crypto.randomUUID()), [statement]);
  const name = fresh.name;
  const create = () => {
    onAccount(fresh, true);
  };
  return (
    <>
      <h2 className="text-center text-[18px] font-extrabold">C'est le relevé de quel compte ?</h2>
      <p className="text-center text-[13px] text-muted">
        {statement.accountLabel ?? 'Compte'}
        {statement.accountNumber ? ` n° ••••${digits(statement.accountNumber).slice(-4)}` : ''} · {statement.ops.length} opérations
      </p>
      {savings && (
        <button type="button" onClick={create} className="press min-h-14 rounded-2xl bg-accent px-4 text-[15px] font-bold text-accent-ink">
          Créer mon compte « {name} »
        </button>
      )}
      {accounts.length > 0 && <p className="text-[12px] font-bold text-muted">{savings ? 'Ou un compte déjà créé' : 'Un compte d’épargne'}</p>}
      <div className="grid grid-cols-2 gap-2">
        {accounts.map((a) => {
          const Icon = accountIcon(a.icon);
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onAccount(a)}
              className="press flex min-h-12 items-center gap-2 rounded-2xl bg-surface-2 px-3 text-left text-[14px] font-bold"
            >
              <Icon size={18} className="shrink-0 text-saving" aria-hidden="true" />
              <span className="truncate">{a.name}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onChecking}
        className={`press min-h-12 rounded-2xl px-4 text-[14px] font-bold ${savings ? 'text-muted' : 'bg-accent text-accent-ink'}`}
      >
        {savings ? 'Non, c’est mon compte courant' : 'Mon compte courant'}
      </button>
    </>
  );
}

/** Relevé d'un livret ou d'un PEA : on ne touche pas au budget ; on range les mouvements dans le compte et on recale son solde. */
function SavingsStatement({
  statement,
  account,
  isNew,
  onBack,
  onOther,
  onConfirm,
}: {
  statement: ParsedStatement;
  account: Account;
  isNew: boolean;
  onBack: () => void;
  onOther?: () => void;
  onConfirm: (fn: (d: AppData) => AppData, message: string) => void;
}) {
  const portfolio = isPortfolio(account);
  const closing = statement.closingBalance;
  const current = portfolio ? (account.cash ?? 0) : accountValue(account);
  const Icon = accountIcon(account.icon);
  const date = statement.closingDate ? formatDay(statement.closingDate) : 'la fin du relevé';
  const plan = planSavingsImport(statement, account);
  const preview = addHistory({ ...account, history: [] }, plan.ops);
  const flows = accountFlows(preview);
  const lines = portfolio ? investedByLine(preview) : [];
  const [updateBalance, setUpdateBalance] = useState(closing !== undefined);

  const confirm = () => {
    onConfirm((d) => {
      const base = isNew ? addAccount(d, account) : d;
      const target = base.accounts.find((a) => a.id === account.id);
      if (!target) return base;
      let next = addHistory(target, plan.ops);
      if (!next.number && statement.accountNumber) next = { ...next, number: digits(statement.accountNumber) };
      if (updateBalance && closing !== undefined) next = portfolio ? { ...next, cash: closing } : { ...next, value: closing };
      return replaceAccount(base, next);
    }, isNew ? `${account.name} créé` : `${account.name} mis à jour`);
  };

  return (
    <>
      <div className="flex flex-col items-center gap-2 pt-2 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-surface-2 text-saving">
          <Icon size={26} aria-hidden="true" />
        </span>
        <KindChip kind={statementKind(statement)} />
        <h2 className="text-[18px] font-extrabold">Relevé de ton {account.name}</h2>
        <p className="text-[13px] text-muted">Rangé dans ton {account.name}, en dehors du budget : tes virements sont déjà comptés côté compte courant.</p>
      </div>
      <CheckBanner statement={statement} />

      {plan.ops.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          <MiniStat label="Versé" value={formatEURRound(flows.deposit)} color="var(--income)" />
          <MiniStat label="Retiré" value={formatEURRound(flows.withdrawal)} color="var(--expense)" />
          {portfolio && <MiniStat label="Investi" value={formatEURRound(flows.buy - flows.sell)} color="var(--saving)" />}
          {(flows.interest > 0 || !portfolio) && <MiniStat label="Intérêts" value={formatEUR(flows.interest)} color="var(--income)" />}
          {portfolio && flows.fee > 0 && <MiniStat label="Frais" value={formatEUR(flows.fee)} color="var(--muted)" />}
        </div>
      ) : (
        <p className="rounded-2xl bg-surface-2 p-3 text-center text-[13px] text-muted">Toutes ces opérations sont déjà dans ton compte.</p>
      )}

      {lines.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[12px] font-bold text-muted">Achats</p>
          {lines.map((l) => (
            <div key={l.name} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[13px]">
              <span className="truncate font-bold">{l.name}</span>
              <span className="tabular font-extrabold">{formatEUR(l.invested)}</span>
            </div>
          ))}
        </div>
      )}

      {closing !== undefined && (
        <label className="flex items-start justify-between gap-3 rounded-2xl bg-surface-2 p-3.5 text-[13px]">
          <span>
            <span className="font-bold">{portfolio ? 'Mettre à jour les liquidités' : 'Mettre à jour le solde'} : {formatEUR(closing)}</span>
            <span className="block text-[12px] text-muted">
              Au {date}, d'après le relevé. Aujourd'hui dans l'app : {formatEUR(current)}
            </span>
          </span>
          <input type="checkbox" checked={updateBalance} onChange={(e) => setUpdateBalance(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
        </label>
      )}

      <button type="button" onClick={confirm} className="press min-h-12 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink">
        {isNew ? `Créer mon ${account.name}` : `Importer dans mon ${account.name}`}
        {plan.ops.length > 0 ? ` (${plan.ops.length})` : ''}
      </button>
      {portfolio && <p className="text-center text-[12px] text-muted">Le relevé espèces ne donne pas le nombre de titres : ajoute-les dans tes lignes pour suivre leur valeur.</p>}
      <div className="flex justify-center gap-4">
        {onOther && (
          <button type="button" onClick={onOther} className="press min-h-11 text-[13px] font-bold text-muted">
            C'est un autre compte
          </button>
        )}
        <button type="button" onClick={onBack} className="press min-h-11 text-[13px] font-bold text-muted">
          C'est mon compte courant
        </button>
      </div>
    </>
  );
}

function MiniStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <p className="text-[11px] font-bold text-muted">{label}</p>
      <p className="tabular text-[17px] font-extrabold" style={{ color }}>
        {value}
      </p>
    </div>
  );
}

function Review({
  data,
  statement,
  onDone,
  toTop,
}: {
  data: AppData;
  statement: ParsedStatement;
  onDone: (fn: (d: AppData) => AppData, message: string, month?: string) => void;
  /** Remonte en haut de la feuille (après chaque réponse). */
  toTop: () => void;
}) {
  const [items, setItems] = useState<ImportItem[]>(() =>
    planImport(statement, data.transactions, {
      rules: data.rules ?? [],
      accounts: data.accounts,
      holder: holderTokens(statement.holder),
    }),
  );
  const [learned, setLearned] = useState<Rule[]>([]);
  const [remember, setRemember] = useState(true);
  const [skipQuestions, setSkipQuestions] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [recalibrate, setRecalibrate] = useState(statement.closingBalance !== undefined);
  const [moveBalances, setMoveBalances] = useState(false);
  const questions = useMemo(() => questionsFor(items), [items]);
  const [initialCount] = useState(questions.length);

  const [shiftAnswer, setShiftAnswer] = useState<IncomeShift | undefined>(undefined);
  // Pour revenir à la question précédente : état avant chaque réponse.
  const [history, setHistory] = useState<{ items: ImportItem[]; learned: Rule[] }[]>([]);
  const [showRaw, setShowRaw] = useState(false);
  const snapshot = () => setHistory((h) => [...h, { items, learned }]);
  const goBack = () => {
    const last = history.at(-1);
    if (!last) return;
    setItems(last.items);
    setLearned(last.learned);
    setHistory((h) => h.slice(0, -1));
    setShowRaw(false);
    toTop();
  };
  const backButton = history.length > 0 && (
    <button type="button" onClick={goBack} className="press flex min-h-9 items-center gap-1 text-[13px] font-bold text-muted">
      <ArrowLeft size={16} aria-hidden="true" /> Question précédente
    </button>
  );
  const question = skipQuestions ? undefined : questions[0];
  const editingItem = items.find((it) => it.id === editing);
  const edit = (id: string | null) => {
    setEditing(id);
    toTop();
  };

  // Salaire ou aides reçus en fin de mois : servent-ils au mois suivant ? (demandé une seule fois)
  const payItems = items.filter(
    (it) =>
      it.include &&
      it.suggestion.type === 'income' &&
      it.suggestion.confidence !== 'ask' &&
      (SHIFTABLE_INCOME as readonly string[]).includes(it.suggestion.category) &&
      Number(it.op.date.slice(8, 10)) >= 15,
  );
  const pay = payItems.find((it) => it.suggestion.category === 'salaire') ?? payItems[0];
  const askShift = !question && !editingItem && data.incomeShift === undefined && shiftAnswer === undefined && pay !== undefined;

  if (askShift && pay) {
    const day = Number(pay.op.date.slice(8, 10));
    const fromDay = Math.min(20, day);
    const received = monthOf(pay.op.date);
    const next = addMonths(received, 1);
    const what = pay.suggestion.category === 'salaire' ? 'Ton salaire' : 'Tes aides';
    const choose = (enabled: boolean) => {
      setShiftAnswer({ enabled, fromDay });
      toTop();
    };
    return (
      <>
        {backButton && <div className="pt-1">{backButton}</div>}
        <div className="flex flex-col items-center gap-2 pt-4 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface-2 text-income">
            <CalendarClock size={26} aria-hidden="true" />
          </span>
          <p className="text-[13px] font-semibold text-muted">Une dernière question</p>
          <h2 className="text-[20px] font-extrabold">
            {what} arrive{pay.suggestion.category === 'salaire' ? '' : 'nt'} le {formatDay(pay.op.date).replace(/\.$/, '')}.
          </h2>
          <p className="text-[14px]">Cet argent sert à payer quel mois ?</p>
          <p className="tabular text-[13px] text-muted">
            {pay.name} · {formatEUR(pay.op.amount)}
          </p>
        </div>
        <button type="button" onClick={() => choose(true)} className="press min-h-14 rounded-2xl bg-accent px-4 text-[15px] font-bold text-accent-ink">
          {capitalize(monthName(next))}, le mois suivant
        </button>
        <button type="button" onClick={() => choose(false)} className="press min-h-14 rounded-2xl bg-surface-2 px-4 text-[15px] font-bold">
          {capitalize(monthName(received))}, le mois où il arrive
        </button>
        <p className="text-center text-[12px] text-muted">
          Ça s'appliquera au salaire et aux aides reçus à partir du {fromDay} du mois. Modifiable dans Réglages.
        </p>
      </>
    );
  }

  if (editingItem) {
    return (
      <>
        <BackHeader title={editingItem.name} onBack={() => setEditing(null)} />
        <p className="-mt-2 text-center text-[13px] text-muted">
          {formatDay(editingItem.op.date)} · <span className="tabular font-bold text-ink">{formatSigned(editingItem.op.amount)}</span>
        </p>
        <p className="rounded-2xl bg-surface-2 p-3 text-[12px] break-words text-muted">{[editingItem.op.label, ...editingItem.op.details].join(' · ')}</p>
        <button
          type="button"
          onClick={() => {
            setItems((all) => all.map((it) => (it.id === editingItem.id ? { ...it, include: !it.include } : it)));
            edit(null);
          }}
          className="press min-h-11 rounded-2xl border border-line text-[13px] font-bold"
        >
          {editingItem.include ? 'Ne pas importer cette opération' : 'Importer cette opération'}
        </button>
        <CategoryPicker
          direction={editingItem.direction}
          accounts={data.accounts}
          onPick={(answer) => {
            setItems((all) =>
              all.map((it) =>
                it.id === editingItem.id
                  ? { ...it, include: !answer.ignore, suggestion: { ...it.suggestion, ...answer, confidence: 'rule', question: undefined } }
                  : it,
              ),
            );
            edit(null);
          }}
        />
      </>
    );
  }

  if (question) {
    const group = items.filter((it) => question.itemIds.includes(it.id));
    const answer = (a: Answer) => {
      snapshot();
      setShowRaw(false);
      setItems((all) => answerQuestion(all, question, a));
      toTop();
      if (remember) setLearned((r) => [...r.filter((x) => x.key !== question.key || x.direction !== question.direction), ruleFrom(question, a)]);
    };
    const step = initialCount - questions.length + 1;
    return (
      <>
        <div className="flex items-center justify-between pt-1">
          {backButton || (
            <span className="text-[12px] font-bold text-muted">
              Question {step} sur {initialCount}
            </span>
          )}
          {backButton && (
            <span className="text-[12px] font-bold text-muted">
              {step} / {initialCount}
            </span>
          )}
          <button type="button" onClick={() => {
              setSkipQuestions(true);
              toTop();
            }} className="press min-h-9 text-[13px] font-bold text-accent">
            Tout voir
          </button>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((step - 1) / Math.max(1, initialCount)) * 100}%` }} />
        </div>
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-[13px] font-semibold text-muted">
            {question.kind === 'target'
              ? question.direction === 'out'
                ? 'Virement à ton nom : vers quel compte ?'
                : 'Virement à ton nom : depuis quel compte ?'
              : question.direction === 'out'
                ? "C'est quoi, cette dépense ?"
                : "C'est quoi, cet argent reçu ?"}
          </p>
          <h2 className="text-[22px] font-extrabold break-words">{question.name}</h2>
          <p className="tabular text-[14px] font-bold" style={{ color: question.direction === 'in' ? 'var(--income)' : 'var(--ink)' }}>
            {group.length > 1 ? `${group.length} opérations · ` : ''}
            {formatSigned(question.direction === 'in' ? question.total : -question.total)}
          </p>
          <p className="max-w-full truncate text-[12px] text-muted">
            {group
              .slice(0, 3)
              .map((it) => `${formatDay(it.op.date)} ${formatEUR(Math.abs(it.op.amount))}`)
              .join(' · ')}
            {group.length > 3 ? ' …' : ''}
          </p>
          {/* D'où ça vient ? Le libellé exact de la banque (nom de l'émetteur, référence…). */}
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            aria-expanded={showRaw}
            className="press mt-1 flex min-h-9 items-center gap-1 text-[12px] font-bold text-accent"
          >
            {showRaw ? 'Masquer le libellé de la banque' : 'Voir le libellé de la banque'}
            <ChevronDown size={14} className={showRaw ? 'rotate-180' : ''} aria-hidden="true" />
          </button>
          {showRaw && (
            <ul className="flex w-full flex-col gap-1.5 rounded-2xl bg-surface-2 p-3 text-left text-[12px] break-words">
              {group.slice(0, 5).map((it) => (
                <li key={it.id}>
                  <span className="font-bold">{formatDay(it.op.date)}</span> · {[it.op.label, ...it.op.details].join(' · ')}
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 text-[13px] font-semibold">
          Retenir pour les prochains relevés
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-5 accent-[var(--accent)]" />
        </label>
        <CategoryPicker direction={question.direction} accounts={data.accounts} accountsFirst={question.kind === 'target'} onPick={answer} />
        <button
          type="button"
          onClick={() => {
            snapshot();
            setShowRaw(false);
            setItems((all) => answerQuestion(all, question, group[0]!.suggestion));
            toTop();
          }}
          className="press min-h-11 text-[13px] font-bold text-muted"
        >
          Je ne sais pas, passer
        </button>
      </>
    );
  }

  const included = items.filter((it) => it.include && !it.suggestion.ignore);
  const left = items.filter((it) => !included.includes(it));
  const groups = groupByCategory(included);
  const income = sum(included.filter((it) => it.op.amount > 0).map((it) => it.op.amount));
  const spent = sum(included.filter((it) => it.op.amount < 0).map((it) => -it.op.amount));
  const remaining = questions.length;

  const confirm = () => {
    let n = 0;
    const txs = toTransactions(items, { newId: () => `${Date.now().toString(36)}-${n++}-${crypto.randomUUID().slice(0, 8)}`, moveBalances });
    const closing = statement.closingBalance;
    const closingDate = statement.closingDate;
    onDone((d) => {
      let next = addTransactions(d, txs);
      for (const r of learned) next = upsertRule(next, r);
      const number = digits(statement.accountNumber);
      if (number) next = { ...next, checkingNumber: number };
      const shift = shiftAnswer ?? next.incomeShift;
      if (shift) next = setIncomeShift(next, shift);
      if (recalibrate && closing !== undefined && closingDate) next = setCheckingBalanceAt(next, closing, closingDate);
      return next;
    }, `${txs.length} opération${txs.length > 1 ? 's' : ''} importée${txs.length > 1 ? 's' : ''}`, txs.map((t) => t.date).sort().at(-1)?.slice(0, 7));
  };

  const canGoBack = history.length > 0 || shiftAnswer !== undefined;
  return (
    <>
      {canGoBack && (
        <button
          type="button"
          onClick={() => {
            setSkipQuestions(false);
            if (shiftAnswer !== undefined && data.incomeShift === undefined) {
              setShiftAnswer(undefined);
              toTop();
            } else goBack();
          }}
          className="press flex min-h-9 items-center gap-1 self-start pt-1 text-[13px] font-bold text-muted"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Question précédente
        </button>
      )}
      {statementKind(statement) === 'checking' && (
        <div className="flex justify-center">
          <KindChip kind="checking" />
        </div>
      )}
      <h2 className="text-center text-[18px] font-extrabold">Vérifie avant d'importer</h2>
      <CheckBanner statement={statement} />
      {items.length > 0 && items.every((it) => it.duplicate === 'exact') && (
        <p className="flex gap-2 rounded-2xl bg-surface-2 p-3 text-[13px] font-semibold">
          <Check size={18} className="shrink-0 text-income" aria-hidden="true" /> Ce relevé est déjà importé : toutes ses opérations sont dans l'app.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-[12px] font-bold text-muted">Entrées</p>
          <p className="tabular text-[18px] font-extrabold text-income">{formatSigned(income)}</p>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-[12px] font-bold text-muted">Sorties</p>
          <p className="tabular text-[18px] font-extrabold">{formatSigned(-spent)}</p>
        </div>
      </div>

      {remaining > 0 && (
        <button
          type="button"
          onClick={() => setSkipQuestions(false)}
          className="press flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-surface-2 text-[13px] font-bold text-accent"
        >
          {remaining} question{remaining > 1 ? 's' : ''} en attente : y répondre
        </button>
      )}

      <p className="text-[12px] text-muted">Touche une opération pour changer sa catégorie ou l'enlever.</p>
      <div className="flex flex-col gap-2">
        {groups.map((g) => (
          <CategoryGroup key={g.id} id={g.id} items={g.items} accounts={data.accounts} onEdit={edit} />
        ))}
      </div>

      {left.length > 0 && <CategoryGroup id="__left" items={left} accounts={data.accounts} onEdit={edit} />}

      <div className="flex flex-col gap-2">
        {statement.closingBalance !== undefined && statement.closingDate && (
          <label className="flex items-start justify-between gap-3 rounded-2xl bg-surface-2 p-3.5 text-[13px]">
            <span>
              <span className="font-bold">Recaler mon compte courant</span>
              <span className="block text-[12px] text-muted">
                {formatEUR(statement.closingBalance)} au {formatDay(statement.closingDate)}, d'après le relevé
              </span>
            </span>
            <input type="checkbox" checked={recalibrate} onChange={(e) => setRecalibrate(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
          </label>
        )}
        {included.some((it) => it.suggestion.targetAccountId) && (
          <label className="flex items-start justify-between gap-3 rounded-2xl bg-surface-2 p-3.5 text-[13px]">
            <span>
              <span className="font-bold">Ajouter ces virements au solde de mes comptes d'épargne</span>
              <span className="block text-[12px] text-muted">Laisse décoché si leurs soldes sont déjà à jour dans l'app.</span>
            </span>
            <input type="checkbox" checked={moveBalances} onChange={(e) => setMoveBalances(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
          </label>
        )}
      </div>

      <button
        type="button"
        disabled={included.length === 0}
        onClick={confirm}
        className="press sticky bottom-0 min-h-12 shrink-0 rounded-2xl bg-accent text-[15px] font-bold text-accent-ink shadow-card disabled:opacity-50"
      >
        Importer {included.length} opération{included.length > 1 ? 's' : ''}
      </button>
    </>
  );
}

function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <button type="button" onClick={onBack} aria-label="Retour" className="press flex size-10 items-center justify-center rounded-full bg-surface-2">
        <ArrowLeft size={18} aria-hidden="true" />
      </button>
      <h2 className="min-w-0 flex-1 truncate text-[18px] font-extrabold">{title}</h2>
    </div>
  );
}

function CheckBanner({ statement }: { statement: ParsedStatement }) {
  const first = statement.ops.map((o) => o.date).sort()[0];
  const last = statement.ops.map((o) => o.date).sort().at(-1);
  const period = first && last ? `du ${formatDay(first)} au ${formatDay(last)}` : '';
  const ok = statement.check.status === 'ok';
  const bad = statement.check.status === 'mismatch';
  return (
    <div
      className="flex gap-2.5 rounded-2xl p-3 text-[13px]"
      style={{ background: `color-mix(in srgb, ${bad ? 'var(--warn)' : ok ? 'var(--income)' : 'var(--muted)'} 12%, var(--surface))` }}
    >
      {bad ? (
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
      ) : (
        <ShieldCheck size={18} className={`mt-0.5 shrink-0 ${ok ? 'text-income' : 'text-muted'}`} aria-hidden="true" />
      )}
      <span>
        <span className="font-bold">
          {statement.ops.length} opérations {period}
        </span>
        <span className="block text-[12px] text-muted">{statement.check.message}</span>
      </span>
    </div>
  );
}

interface Group {
  id: string;
  items: ImportItem[];
}

const groupKey = (it: ImportItem) =>
  it.suggestion.type === 'saving' || it.suggestion.type === 'withdrawal' ? `epargne:${it.suggestion.targetAccountId ?? ''}` : it.suggestion.category;

function groupByCategory(items: readonly ImportItem[]): Group[] {
  const map = new Map<string, ImportItem[]>();
  for (const it of items) map.set(groupKey(it), [...(map.get(groupKey(it)) ?? []), it]);
  return [...map.entries()]
    .map(([id, list]) => ({ id, items: list }))
    .sort((a, b) => sum(b.items.map((i) => Math.abs(i.op.amount))) - sum(a.items.map((i) => Math.abs(i.op.amount))));
}

/** Carte repliable : une catégorie, son total, et ses opérations. */
function CategoryGroup({
  id,
  items,
  accounts,
  onEdit,
}: {
  id: string;
  items: ImportItem[];
  accounts: readonly Account[];
  onEdit: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const isLeft = id === '__left';
  const categoryId = id.startsWith('epargne:') ? 'epargne' : id;
  const found = findCategory(categoryId);
  const Icon = found?.category.icon ?? CircleDashed;
  const color = isLeft ? 'var(--muted)' : toneVar(found?.tone ?? 'slate');
  const total = sum(items.map((it) => it.op.amount));
  const target = id.startsWith('epargne:') ? accounts.find((a) => a.id === id.slice(8)) : undefined;
  const label = isLeft
    ? 'Pas importées (doublons, ignorées)'
    : id.startsWith('epargne:')
      ? `Épargne · ${target?.name ?? 'compte non suivi'}`
      : (found?.category.label ?? 'Autres');

  return (
    <div className="rounded-2xl bg-surface-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="press flex min-h-14 w-full items-center gap-3 px-3 text-left">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-full"
          style={{ background: `color-mix(in srgb, ${color} 14%, var(--surface))`, color }}
        >
          <Icon size={18} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-bold">{label}</span>
          <span className="block text-[12px] text-muted">
            {items.length} opération{items.length > 1 ? 's' : ''}
          </span>
        </span>
        {!isLeft && <span className="tabular text-[14px] font-extrabold">{formatSigned(total)}</span>}
        <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <ul className="flex flex-col px-2 pb-2">
          {items.map((it) => (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => onEdit(it.id)}
                className="press flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left hover:bg-surface"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{it.name}</span>
                  <span className="block text-[11px] text-muted">
                    {formatDay(it.op.date)}
                    {it.duplicate === 'exact' && ' · déjà importée'}
                    {it.duplicate === 'probable' && ' · déjà saisie à la main ?'}
                                      </span>
                </span>
                <span className={`tabular text-[13px] font-bold ${it.op.amount > 0 ? 'text-income' : ''}`}>{formatSigned(it.op.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const KIND_LABEL: Record<StatementKind, string> = {
  pea: 'PEA',
  livret: 'Livret',
  savings: 'Compte épargne',
  checking: 'Compte courant',
};

/** Pastille « Relevé reconnu : … ». */
function KindChip({ kind }: { kind: StatementKind }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-[12px] font-bold text-income">
      <Check size={14} aria-hidden="true" /> Relevé reconnu : {KIND_LABEL[kind]}
    </span>
  );
}
