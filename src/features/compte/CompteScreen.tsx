import { Database, Palette } from 'lucide-react';
import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Segmented } from '../../components/ui/Segmented';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from '../../lib/theme';
import { useApp } from '../../store/useApp';

const THEMES = [
  { id: 'light', label: 'Clair' },
  { id: 'dark', label: 'Sombre' },
  { id: 'auto', label: 'Auto' },
] as const;

export function CompteScreen() {
  const data = useApp((s) => s.data);
  const reset = useApp((s) => s.reset);
  const [theme, setTheme] = useState<ThemeChoice>(getThemeChoice());
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="rise px-1 pt-2 text-[24px] font-extrabold tracking-tight">Compte</h1>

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
            : 'Tes données sont enregistrées sur cet appareil uniquement. L’export et l’import arrivent bientôt.'}
        </p>
        {confirm ? (
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="press min-h-11 flex-1 rounded-2xl bg-surface-2 text-[13px] font-bold">
              Garder
            </button>
            <button
              type="button"
              onClick={() => void reset()}
              className="press min-h-11 flex-1 rounded-2xl bg-danger text-[13px] font-bold text-white"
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
            {data?.mode === 'demo' ? 'Effacer les exemples et recommencer' : 'Tout effacer et recommencer'}
          </button>
        )}
      </Card>
    </div>
  );
}
