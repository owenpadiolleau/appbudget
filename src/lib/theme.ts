export type ThemeChoice = 'light' | 'dark' | 'auto';

const KEY = 'theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export const getThemeChoice = (): ThemeChoice => {
  const v = localStorage.getItem(KEY);
  return v === 'dark' || v === 'auto' ? v : 'light';
};

/** Applique le thème sur <html> et met à jour la couleur de la barre du navigateur. */
export function applyTheme(choice: ThemeChoice = getThemeChoice()): void {
  const dark = choice === 'dark' || (choice === 'auto' && media().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#11171C' : '#F6F1E9');
}

export function setThemeChoice(choice: ThemeChoice): void {
  localStorage.setItem(KEY, choice);
  applyTheme(choice);
}

/** Suit les changements du réglage système quand le thème est sur « Auto ». */
export function watchSystemTheme(): void {
  media().addEventListener('change', () => {
    if (getThemeChoice() === 'auto') applyTheme('auto');
  });
}
