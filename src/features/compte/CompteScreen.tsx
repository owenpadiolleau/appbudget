import { ChevronRight, Database, FileUp, Palette, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Segmented } from '../../components/ui/Segmented';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from '../../lib/theme';
import { findCategory } from '../../data/categories';
import { removeRule } from '../../store/actions';
import { useApp } from '../../store/useApp';
import { activeProfile } from '../../store/profiles';
import { Avatar } from '../profils/Avatar';
import { BackupPanel } from './BackupPanel';
import { IncomeShiftCard } from './IncomeShiftCard';
import { LockCard } from './LockCard';
import { QuotesCard } from './QuotesCard';

const THEMES = [
  { id: 'light', label: 'Clair' },
  { id: 'dark', label: 'Sombre' },
  { id: 'auto', label: 'Auto' },
] as const;

export function CompteScreen({ onImport, onProfiles }: { onImport: () => void; onProfiles: () => void }) {
  const profileIndex = useApp((st) => st.profiles);
  const profile = activeProfile(profileIndex);
  const data = useApp((s) => s.data);
  const reset = useApp((s) => s.reset);
  const resetAll = useApp((s) => s.resetAll);
  const [confirmAll, setConfirmAll] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>(getThemeChoice());
  const [confirm, setConfirm] = useState(false);
  const apply = useApp((s) => s.apply);
  const [showRules, setShowRules] = useState(false);
  const rules = data?.rules ?? [];
  const ruleTarget = (id: string | undefined) => data?.accounts.find((a) => a.id === id)?.name;

  return (
    <div className="stagger flex flex-col gap-3.5">
      <h1 className="rise px-1 pt-2 text-[24px] font-extrabold tracking-tight">Réglages</h1>
      {/* Sur ordi : les réglages en deux colonnes. */}
      <div className="flex flex-col gap-3.5 lg:block lg:columns-2 lg:gap-5 lg:[&>*]:mb-5 lg:[&>*]:w-full lg:[&>*]:break-inside-avoid">

      <button type="button" onClick={onProfiles} className="press rise text-left">
        <Card className="flex items-center gap-3.5 p-5">
          <Avatar profile={profile} size={44} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-extrabold">{profile.name}</span>
            <span className="block text-[12px] text-muted">
              {profileIndex.profiles.length > 1 ? `${profileIndex.profiles.length} profils sur cet appareil · changer` : 'Changer le prénom, l’avatar, ou ajouter un profil'}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
        </Card>
      </button>

      <button type="button" onClick={onImport} className="press rise text-left">
        <Card className="flex items-center gap-3.5 p-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink">
            <FileUp size={20} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">Importer un relevé</span>
            <span className="block text-[12px] text-muted">PDF, CSV ou OFX de ta banque. Classement automatique.</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
        </Card>
      </button>

      {rules.length > 0 && (
        <Card className="rise flex flex-col gap-3 p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
            <Wand2 size={18} aria-hidden="true" /> Classement appris
          </h2>
          <p className="text-[13px] text-muted">
            {rules.length} libellé{rules.length > 1 ? 's' : ''} retenu{rules.length > 1 ? 's' : ''} lors de tes imports. Supprime une règle si elle classe mal.
          </p>
          {showRules ? (
            <ul className="flex flex-col gap-1.5">
              {rules.map((r) => (
                <li key={`${r.direction}|${r.key}`} className="flex items-center gap-2 rounded-2xl bg-surface-2 py-1.5 pr-1.5 pl-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold">{r.key}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {r.direction === 'in' ? 'Reçu' : r.direction === 'out' ? 'Payé' : ''} →{' '}
                      {r.ignore
                        ? 'pas importé'
                        : r.type === 'saving' || r.type === 'withdrawal'
                          ? `Épargne · ${ruleTarget(r.targetAccountId) ?? 'compte non suivi'}`
                          : (findCategory(r.category)?.category.label ?? r.category)}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Oublier ${r.key}`}
                    onClick={() => apply((d) => removeRule(d, r.key, r.direction))}
                    className="press flex size-9 shrink-0 items-center justify-center rounded-full text-muted"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <button type="button" onClick={() => setShowRules(true)} className="press min-h-11 rounded-2xl bg-surface-2 text-[13px] font-bold">
              Voir les règles
            </button>
          )}
        </Card>
      )}

      <LockCard />
      <QuotesCard />
      {data && data.mode !== 'demo' && <IncomeShiftCard data={data} />}

      <Card className="rise flex flex-col gap-3 p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
          <Palette size={18} aria-hidden="true" /> Apparence
        </h2>
        <Segmented
          label="Thème"
          options={THEMES}
          value={theme}
          onChange={(t) => {
            setTheme(t);
            setThemeChoice(t);
          }}
        />
        <p className="text-[12px] text-muted">« Auto » suit le réglage de ton téléphone ou de ton ordi.</p>
      </Card>

      <Card className="rise flex flex-col gap-3 p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
          <Database size={18} aria-hidden="true" /> Données
        </h2>
        <p className="text-[13px] text-muted">
          {data?.mode === 'demo'
            ? 'Tu utilises les données d’exemple. Efface-les pour démarrer avec tes vraies données.'
            : 'Tes données sont enregistrées sur cet appareil uniquement. Fais une sauvegarde de temps en temps, ou pour passer du téléphone à l’ordi.'}
        </p>
        {data && data.mode !== 'demo' && <BackupPanel data={data} />}
        {confirm ? (
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="press min-h-11 flex-1 rounded-2xl bg-surface-2 text-[13px] font-bold">
              Garder
            </button>
            <button
              type="button"
              onClick={() => void reset()}
              className="press min-h-11 flex-1 rounded-2xl bg-danger text-[13px] font-bold text-danger-ink"
            >
              Oui, tout effacer
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirm(true)}
            className="press min-h-11 rounded-2xl border border-line text-[13px] font-bold text-danger"
          >
            {data?.mode === 'demo' ? 'Effacer les exemples et recommencer' : `Effacer les données de ${profile.name}`}
          </button>
        )}
        {confirmAll ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3">
            <p className="text-[13px] font-semibold">
              Tous les profils et toutes leurs données seront effacés de cet appareil. Tu repars de l'écran de bienvenue.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfirmAll(false)} className="press min-h-11 flex-1 rounded-2xl bg-surface text-[13px] font-bold">
                Annuler
              </button>
              <button type="button" onClick={() => void resetAll()} className="press min-h-11 flex-1 rounded-2xl bg-danger text-[13px] font-bold text-danger-ink">
                Tout effacer
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmAll(true)} className="press min-h-11 text-[13px] font-bold text-muted">
            Repartir de zéro (tous les profils)
          </button>
        )}
      </Card>
      </div>
      <p className="px-1 pb-2 text-center text-[12px] text-muted">
        Dernière mise à jour de l'app le{' '}
        {new Date(__BUILD_TIME__).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(' ', ' à ')}
      </p>
    </div>
  );
}
