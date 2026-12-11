import { AlertTriangle, CheckCircle2, FileUp, Lightbulb, Wallet, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { CountUp } from '../../components/ui/CountUp';
import { Segmented } from '../../components/ui/Segmented';
import { formatMonth, monthAbbr } from '../../lib/dates';
import {
  adviceFor,
  budgetHabits,
  currentMonth,
  investorProfile,
  portfolioContext,
  projectValue,
  SLICE_LABEL,
  type AdviceTone,
  type InvestorProfile,
  type SliceKind,
} from '../../lib/finance';
import { formatEURRound, formatPct, formatSigned } from '../../lib/format';
import type { AppData } from '../../store/types';
import { AssistantPanel } from './AssistantPanel';

interface Props {
  data: AppData;
  onPatrimoine: () => void;
  onImport: () => void;
}

const SLICE_COLOR: Record<SliceKind, string> = {
  etf: 'var(--accent)',
  stock: 'var(--saving)',
  crypto: 'var(--tone-amber)',
  cash: 'var(--tone-slate)',
  other: 'var(--tone-pink)',
  precaution: 'var(--precaution)',
};

const TONE: Record<AdviceTone, { icon: LucideIcon; color: string; label: string }> = {
  warn: { icon: AlertTriangle, color: 'var(--warn)', label: 'À surveiller' },
  tip: { icon: Lightbulb, color: 'var(--saving)', label: 'Idée' },
  good: { icon: CheckCircle2, color: 'var(--income)', label: 'Bien joué' },
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Comment la personne épargne et investit : profil, répartition, versements, conseils et projection. */
export function AnalyseScreen({ data, onPatrimoine, onImport }: Props) {
  const now = currentMonth();
  const profile = investorProfile(data.accounts, data.transactions, now);
  const habits = budgetHabits(data.transactions, profile.precaution, now);
  const advice = adviceFor(data.accounts, profile, habits, today());
  const [view, setView] = useState<'analyse' | 'assistant'>('analyse');
  const top = [...new Set(profile.lines.map((l) => l.name))].slice(0, 2);
  const suggestions = [
    ...top.map((n) => `Quoi de neuf sur ${n} ?`),
    'Qu’est-ce qui fait bouger les marchés cette semaine ?',
    top.length ? 'Mon portefeuille est-il assez diversifié ?' : 'Par où commencer pour investir chaque mois ?',
  ];

  return (
    <div className="stagger flex flex-col gap-3.5">
      <header className="rise px-1 pt-2">
        <p className="text-[13px] font-medium text-muted">Comment tu épargnes et investis</p>
        <h1 className="mt-0.5 text-[24px] font-extrabold tracking-tight">Analyse</h1>
      </header>
      <div className="rise lg:max-w-sm">
        <Segmented
          options={[
            { id: 'analyse', label: 'Mon analyse' },
            { id: 'assistant', label: 'Assistant' },
          ]}
          value={view}
          onChange={setView}
          label="Partie de l’analyse"
        />
      </div>

      {view === 'assistant' ? (
        <div className="lg:max-w-2xl">
          <AssistantPanel context={portfolioContext(data.accounts, profile, habits)} suggestions={suggestions} />
        </div>
      ) : profile.total === 0 ? (
        <Card className="rise flex flex-col items-center gap-3 p-6 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface-2 text-muted">
            <Wallet size={22} aria-hidden="true" />
          </span>
          <p className="text-[15px] font-bold">Pas encore de quoi t'analyser</p>
          <p className="text-[13px] text-muted">Ajoute tes livrets et ton PEA, ou importe un relevé : l'analyse se remplit toute seule.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={onPatrimoine} className="press min-h-11 rounded-full bg-accent px-4 text-[14px] font-bold text-accent-ink">
              Ajouter un compte
            </button>
            <button type="button" onClick={onImport} className="press flex min-h-11 items-center gap-1.5 rounded-full bg-surface-2 px-4 text-[14px] font-bold">
              <FileUp size={16} aria-hidden="true" /> Importer un relevé
            </button>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-3.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
          <div className="flex flex-col gap-3.5 max-lg:contents">
            <ProfileHero profile={profile} />
            <Allocation profile={profile} />
            {profile.spanMonths > 0 && <Deposits profile={profile} />}
          </div>
          <div className="flex flex-col gap-3.5 max-lg:contents">
            {advice.length > 0 && (
              <section className="rise flex flex-col gap-2.5" aria-label="Conseils">
                <h2 className="px-1 pt-1 text-[17px] font-extrabold">Conseils</h2>
                {advice.map((a) => {
                  const t = TONE[a.tone];
                  return (
                    <Card key={a.id} className="flex gap-3 p-4">
                      <span
                        className="flex size-10 shrink-0 items-center justify-center rounded-full"
                        style={{ background: `color-mix(in srgb, ${t.color} 13%, var(--surface))`, color: t.color }}
                      >
                        <t.icon size={19} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold tracking-wide text-muted uppercase">{t.label}</p>
                        <h3 className="text-[15px] font-bold">{a.title}</h3>
                        <p className="mt-0.5 text-[13px] leading-snug text-muted">{a.text}</p>
                      </div>
                    </Card>
                  );
                })}
              </section>
            )}
            {profile.invested > 0 && <Projection profile={profile} />}
            <p className="px-2 text-[12px] leading-snug text-muted">
              Ces repères sont calculés à partir de tes données, sur ton appareil. Ce ne sont pas des conseils en investissement personnalisés : les
              marchés peuvent baisser, et les performances passées ne garantissent rien.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileHero({ profile }: { profile: InvestorProfile }) {
  const stats = [
    { label: 'Versé par mois', value: profile.spanMonths ? formatEURRound(profile.monthlyAverage) : '—' },
    { label: 'Régularité', value: profile.spanMonths ? `${profile.activeMonths}/${profile.spanMonths} mois` : '—' },
    { label: 'Plus-value', value: profile.gain ? formatSigned(Math.round(profile.gain.amount)).replace(',00', '') : '—' },
  ];
  return (
    <section className="rise flex flex-col gap-3 rounded-card bg-hero p-5 text-hero-ink" aria-label="Ton profil">
      <span className="text-[13px] font-semibold text-hero-muted">Ton profil</span>
      <span className="text-[28px] leading-tight font-extrabold tracking-tight">{profile.title}</span>
      {profile.tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {profile.tags.map((t) => (
            <li key={t} className="rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-bold">
              {t}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[13px] text-hero-muted">
        Épargne totale : <span className="tabular font-bold text-hero-ink"><CountUp value={profile.total} format={formatEURRound} /></span>
      </p>
      <dl className="mt-1 grid grid-cols-3 border-t border-white/10 pt-3">
        {stats.map((k, i) => (
          <div key={k.label} className={i === 1 ? 'border-x border-white/10 text-center' : i === 2 ? 'text-right' : ''}>
            <dt className="text-[11px] font-semibold text-hero-muted">{k.label}</dt>
            <dd className="tabular mt-0.5 text-[15px] font-extrabold">{k.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Allocation({ profile }: { profile: InvestorProfile }) {
  return (
    <Card className="rise flex flex-col gap-3 p-4">
      <h2 className="text-[17px] font-extrabold">Répartition de ton épargne</h2>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={profile.allocation.map((s) => `${SLICE_LABEL[s.kind]} ${formatPct(s.share)}`).join(', ')}>
        {profile.allocation.map((s) => (
          <span key={s.kind} className="h-full" style={{ width: `${s.share * 100}%`, background: SLICE_COLOR[s.kind], minWidth: 4 }} />
        ))}
      </div>
      <ul className="flex flex-col gap-2">
        {profile.allocation.map((s) => (
          <li key={s.kind} className="flex items-center gap-2.5 text-[14px]">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: SLICE_COLOR[s.kind] }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate font-semibold">{SLICE_LABEL[s.kind]}</span>
            <span className="tabular text-muted">{formatPct(s.share)}</span>
            <span className="tabular w-24 text-right font-bold">{formatEURRound(s.value)}</span>
          </li>
        ))}
      </ul>
      {profile.lines.length > 0 && (
        <p className="border-t border-line pt-3 text-[13px] text-muted">
          Ta plus grosse ligne : <span className="font-bold text-ink">{profile.lines[0]!.name}</span>, {formatPct(profile.lines[0]!.share)} de tes placements en
          bourse ({profile.lines.length} ligne{profile.lines.length > 1 ? 's' : ''}).
        </p>
      )}
    </Card>
  );
}

function Deposits({ profile }: { profile: InvestorProfile }) {
  const [picked, setPicked] = useState<string | null>(null);
  const max = Math.max(...profile.months.map((m) => m.amount), 1);
  const sel = profile.months.find((m) => m.month === picked);
  return (
    <Card className="rise flex flex-col gap-3 p-4">
      <div>
        <h2 className="text-[17px] font-extrabold">Tes versements</h2>
        <p className="text-[13px] text-muted" aria-live="polite">
          {sel ? `${formatMonth(sel.month)} : ${formatEURRound(sel.amount)}` : `Sur 12 mois, sur tes comptes d'investissement. Moyenne : ${formatEURRound(profile.monthlyAverage)}/mois.`}
        </p>
      </div>
      <div className="flex h-[120px] items-end gap-1" role="group" aria-label="Versements des 12 derniers mois">
        {profile.months.map((m) => {
          const active = m.month === picked;
          const h = m.amount > 0 ? Math.max(4, (m.amount / max) * 92) : 0;
          return (
            <button
              key={m.month}
              type="button"
              onClick={() => setPicked(active ? null : m.month)}
              aria-pressed={active}
              aria-label={`${formatMonth(m.month)} : ${formatEURRound(m.amount)}`}
              className="press flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            >
              <span
                className="w-full max-w-6 rounded-t-[4px]"
                style={{
                  height: h,
                  background: active || !picked ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 30%, var(--surface))',
                }}
              />
              {m.amount <= 0 && <span className="h-[2px] w-full max-w-6 rounded-full bg-line" />}
              <span className={`text-[10px] ${active ? 'font-extrabold text-ink' : 'font-semibold text-muted'}`}>
                {monthAbbr(m.month).replace('.', '').slice(0, 3)}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

const YEARS = [
  { id: '5', label: '5 ans' },
  { id: '10', label: '10 ans' },
  { id: '20', label: '20 ans' },
] as const;

const SCENARIOS = [
  { label: 'Prudent', rate: 0.02, hint: '2 %/an' },
  { label: 'Moyen', rate: 0.05, hint: '5 %/an' },
  { label: 'Dynamique', rate: 0.07, hint: '7 %/an' },
];

function Projection({ profile }: { profile: InvestorProfile }) {
  const [years, setYears] = useState<(typeof YEARS)[number]['id']>('10');
  const [monthlyText, setMonthlyText] = useState(String(Math.round(profile.monthlyAverage)));
  const monthly = Math.max(0, Number(monthlyText.replace(',', '.')) || 0);
  const n = Number(years);
  const start = profile.invested;
  const paid = start + monthly * 12 * n;
  return (
    <Card className="rise flex flex-col gap-3 p-4">
      <div>
        <h2 className="text-[17px] font-extrabold">Et si tu continues ?</h2>
        <p className="text-[13px] text-muted">
          Tes placements ({formatEURRound(start)}) plus un versement chaque mois, selon trois rendements moyens.
        </p>
      </div>
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3 py-2">
        <span className="text-[13px] font-semibold">Versement par mois</span>
        <span className="flex items-center gap-1">
          <input
            inputMode="decimal"
            value={monthlyText}
            onChange={(e) => setMonthlyText(e.target.value.replace(/[^\d,.]/g, ''))}
            className="tabular w-20 bg-transparent text-right text-[15px] font-bold outline-none"
            aria-label="Versement par mois, en euros"
          />
          <span className="text-[15px] font-bold">€</span>
        </span>
      </label>
      <Segmented options={YEARS} value={years} onChange={setYears} label="Durée" />
      <ul className="grid grid-cols-3 gap-2">
        {SCENARIOS.map((s) => (
          <li key={s.label} className="flex flex-col gap-0.5 rounded-2xl bg-surface-2 p-3">
            <span className="text-[12px] font-bold">{s.label}</span>
            <span className="tabular text-[16px] leading-tight font-extrabold">{formatEURRound(projectValue(start, monthly, s.rate, n))}</span>
            <span className="text-[11px] text-muted">{s.hint}</span>
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-muted">
        Dont {formatEURRound(paid)} versés de ta poche. Hypothèses lissées : en vrai, les marchés montent et baissent.
      </p>
    </Card>
  );
}
