import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { caCsv, courantPdf, livretPdf, peaPdf, photoPng } from './fixtures';

const pdf = (name: string, buffer: Buffer) => ({ name, mimeType: 'application/pdf', buffer });
const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** Le « + » : barre du bas sur téléphone, barre latérale sur ordi. */
const plus = (page: Page) =>
  isDesktop(page) ? page.locator('aside').getByRole('button', { name: 'Ajouter' }) : page.locator('nav').getByRole('button', { name: 'Ajouter' });
const tab = (page: Page, name: string) =>
  isDesktop(page)
    ? page.locator('aside nav').getByRole('button', { name })
    : page.locator('nav').getByRole('button', { name });
/** Sur téléphone, les Réglages s'ouvrent par la roue de l'accueil ; sur ordi, par la barre latérale. */
const openSettings = async (page: Page) => {
  if (isDesktop(page)) return tab(page, 'Réglages').click();
  await tab(page, 'Accueil').click();
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
};
const sheet = (page: Page) => page.getByRole('dialog');

test.beforeEach(async ({ page }) => {
  // Date figée pour des mois stables ; pas de partage natif : la sauvegarde se télécharge.
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined });
  });
});

async function onboard(page: Page, names: string[]) {
  await page.goto('./');
  await page.getByRole('button', { name: /C'est parti/ }).click();
  await page.getByLabel('Ton prénom').fill(names[0]!);
  for (const [i, name] of names.slice(1).entries()) {
    await page.getByRole('button', { name: /Ajouter quelqu'un/ }).click();
    await page.getByLabel(`Prénom de la personne ${i + 2}`).fill(name);
  }
  await page.getByRole('button', { name: /Continuer/ }).click();
  if (names.length > 1) await page.getByRole('button', { name: names[0] }).click();
  await expect(page.getByText(`Salut ${names[0]} !`)).toBeVisible();
}

async function importCourant(page: Page) {
  await page.locator('input[type=file]').first().setInputFiles(pdf('releve.pdf', courantPdf()));
  const dlg = sheet(page);
  await expect(dlg.getByText('Question 1 sur 4')).toBeVisible();
  await dlg.getByRole('button', { name: 'Salaire', exact: true }).click();
  await expect(dlg.getByText('2 / 4')).toBeVisible();
  // Après chaque réponse, la carte suivante s'affiche en haut.
  await dlg.getByRole('button', { name: 'Autre compte' }).click();
  await expect(dlg.getByText('3 / 4')).toBeVisible();
  // Retour à la question précédente, et libellé exact de la banque.
  await dlg.getByRole('button', { name: 'Question précédente' }).click();
  await expect(dlg.getByText('2 / 4')).toBeVisible();
  await dlg.getByRole('button', { name: 'Voir le libellé de la banque' }).click();
  await expect(dlg.getByText(/Web M. Dupont Jean/).last()).toBeVisible();
  await dlg.getByRole('button', { name: 'Autre compte' }).click();
  await expect(dlg.getByText('3 / 4')).toBeVisible();
  await dlg.getByRole('button', { name: 'Supermarché' }).click();
  await expect(dlg.getByText('4 / 4')).toBeVisible();
  await dlg.getByRole('button', { name: 'Remboursement' }).first().click();
  await expect(dlg.getByText('Cet argent sert à payer quel mois ?')).toBeVisible();
  await dlg.getByRole('button', { name: /Novembre, le mois suivant/ }).click();
  // Depuis la vérification, on peut encore revenir à la question du salaire.
  await dlg.getByRole('button', { name: 'Question précédente' }).click();
  await expect(dlg.getByText('Cet argent sert à payer quel mois ?')).toBeVisible();
  await dlg.getByRole('button', { name: /Novembre, le mois suivant/ }).click();
  await expect(dlg.getByText('Relevé reconnu : Compte courant')).toBeVisible();
  await dlg.getByRole('button', { name: /^Importer \d+ opérations?/ }).click();
  await expect(dlg).toBeHidden();
}

test('premier lancement : profils avec photo et emoji au choix, puis « Qui est là ? » à la réouverture', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /Ton argent/ })).toBeVisible();
  await page.getByRole('button', { name: /C'est parti/ }).click();
  await expect(page.getByLabel('Étape 1 sur 3')).toBeVisible();
  await page.getByLabel('Ton prénom').fill('Jean');
  await page.locator('input[type=file][accept="image/*"]').first().setInputFiles({ name: 'moi.png', mimeType: 'image/png', buffer: photoPng() });
  await expect(page.getByRole('button', { name: 'Retirer la photo' })).toBeVisible();
  await page.getByRole('button', { name: /Ajouter quelqu'un/ }).click();
  await page.getByLabel('Prénom de la personne 2').fill('Alice');
  await page.getByRole('button', { name: 'Autre emoji' }).nth(1).click();
  await page.getByLabel('Tape un emoji').fill('🧑‍🚀');
  await expect(page.getByRole('radio', { name: 'Avatar 🧑‍🚀' })).toBeVisible();
  await page.getByRole('button', { name: /Continuer/ }).click();
  await expect(page.getByRole('heading', { name: 'Qui commence ?' })).toBeVisible();
  await page.getByRole('button', { name: 'Alice' }).click();
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  await expect(tab(page, 'Budget')).toBeVisible();

  // Rouvrir le lien (nouvel onglet) : on choisit son profil.
  const again = await context.newPage();
  await again.goto('./');
  await expect(again.getByRole('heading', { name: 'Qui est là ?' })).toBeVisible();
  await again.getByRole('button', { name: 'Jean' }).click();
  await expect(again.getByText('Salut Jean !')).toBeVisible();
});

test('import du relevé courant : questions, mois du salaire, bilan et budget', async ({ page }) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Importer mes relevés/ }).click();
  await importCourant(page);

  // Le salaire du 27 octobre compte pour novembre.
  await tab(page, 'Accueil').click();
  await expect(page.getByText('Novembre 2026')).toBeVisible();
  await expect(page.getByText('Entrées')).toBeVisible();
  await expect(page.locator('section').filter({ hasText: 'Entrées' })).toContainText('1 500 €');

  await tab(page, 'Budget').click();
  await expect(page.getByText('Novembre 2026')).toBeVisible();
  await expect(page.getByText('Zorblux Gadgets', { exact: true })).toBeVisible();

  // Rien n'est perdu en fermant puis rouvrant l'app.
  await page.reload();
  await tab(page, 'Budget').click();
  await expect(page.getByText('Zorblux Gadgets', { exact: true })).toBeVisible();

  // Un second import du même relevé n'ajoute rien en double.
  await plus(page).click();
  await sheet(page).locator('input[type=file]').setInputFiles(pdf('releve.pdf', courantPdf()));
  await expect(sheet(page).getByText('Ce relevé est déjà importé')).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Importer 0 opération' })).toBeDisabled();
});

test('le + reconnaît le Livret A et le PEA et crée les comptes', async ({ page }) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Tout saisir à la main/ }).click();
  await page.getByRole('button', { name: "C'est parti" }).click();

  await plus(page).click();
  await sheet(page).locator('input[type=file]').setInputFiles(pdf('livret.pdf', livretPdf()));
  await expect(sheet(page).getByText('Relevé reconnu : Livret')).toBeVisible();
  await sheet(page).getByRole('button', { name: /Créer mon Livret A/ }).click();

  await plus(page).click();
  await sheet(page).locator('input[type=file]').setInputFiles(pdf('pea.pdf', peaPdf()));
  await expect(sheet(page).getByText('Relevé reconnu : PEA')).toBeVisible();
  await expect(sheet(page).getByText('Vinci')).toBeVisible();
  await sheet(page).getByRole('button', { name: /Créer mon PEA/ }).click();

  await tab(page, 'Patrimoine').click();
  await expect(page.getByRole('button', { name: /Livret A/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /PEA/ })).toBeVisible();
  await expect(page.getByText('1 200 €').first()).toBeVisible();
});

test('export CSV de la banque avec plusieurs comptes : importés un par un', async ({ page }) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Tout saisir à la main/ }).click();
  await page.getByRole('button', { name: "C'est parti" }).click();

  await plus(page).click();
  await sheet(page).locator('input[type=file]').setInputFiles({ name: 'CA20261210_230400.csv', mimeType: 'text/csv', buffer: caCsv() });
  const dlg = sheet(page);
  await expect(dlg.getByText('Ce fichier contient 3 comptes')).toBeVisible();
  // Accents lus correctement malgré l'encodage Latin-1.
  await expect(dlg.getByText('Compte de Dépôt')).toBeVisible();

  await dlg.getByRole('button', { name: /Livret A/ }).click();
  await expect(dlg.getByText('Relevé reconnu : Livret')).toBeVisible();
  await dlg.getByRole('button', { name: /Créer mon Livret A/ }).click();
  await expect(dlg.getByText('Plus que 2 comptes à importer.')).toBeVisible();
  await expect(dlg.getByRole('button', { name: /Livret A.*Importé/ })).toBeDisabled();

  await dlg.getByRole('button', { name: /Compte espèce PEA/ }).click();
  await expect(dlg.getByText('Relevé reconnu : PEA')).toBeVisible();
  await dlg.getByRole('button', { name: /Créer mon PEA/ }).click();
  await expect(dlg.getByText('Plus que 1 compte à importer.')).toBeVisible();

  await dlg.getByRole('button', { name: /Compte de Dépôt/ }).click();
  await expect(dlg.getByText('Relevé reconnu : Compte courant')).toBeVisible();
  // Le virement vers le Livret A est reconnu grâce au compte créé juste avant : aucune question.
  await expect(dlg.getByText(/Question 1/)).toHaveCount(0);
  await dlg.getByRole('button', { name: /^Importer 3 opérations/ }).click();
  await expect(dlg).toBeHidden();

  await tab(page, 'Budget').click();
  await expect(page.getByText('Carrefour City Lyon', { exact: true })).toBeVisible();
  // « Où part l'argent ? » : famille → sous-catégorie → ses opérations, puis le détail d'une opération.
  await page.getByRole('button', { name: /^Alimentation/ }).click();
  await page.getByRole('button', { name: /^Supermarché/ }).click();
  const ops = page.getByRole('list', { name: 'Opérations : Supermarché' });
  await expect(ops.getByRole('button', { name: /Carrefour City Lyon/ })).toBeVisible();
  await ops.getByRole('button', { name: /Carrefour City Lyon/ }).click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  // Toucher « Épargne » dans le résultat du mois filtre la liste des opérations.
  await page.getByRole('button', { name: /^Épargne : .*voir les opérations/ }).click();
  const filters = page.getByRole('group', { name: 'Filtrer les opérations' });
  await expect(filters.getByRole('button', { name: 'Épargne' })).toHaveAttribute('aria-pressed', 'true');
  await filters.getByRole('button', { name: 'Tout' }).click();
  await expect(filters.getByRole('button', { name: 'Tout' })).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Patrimoine').click();
  await expect(page.getByRole('button', { name: /Livret A/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /PEA/ })).toBeVisible();
});

test('PEA : versé, achats des relevés comptés, ligne crypto au cours en direct', async ({ page }) => {
  // Cours simulé : l'app interroge CoinGecko depuis l'appareil.
  await page.route('https://api.coingecko.com/api/v3/simple/price**', (route) =>
    route.fulfill({ json: { bitcoin: { eur: 80000 } }, headers: { 'access-control-allow-origin': '*' } }),
  );
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Tout saisir à la main/ }).click();
  await page.getByRole('button', { name: "C'est parti" }).click();
  await plus(page).click();
  await sheet(page).locator('input[type=file]').setInputFiles(pdf('pea.pdf', peaPdf()));
  await sheet(page).getByRole('button', { name: /Créer mon PEA/ }).click();

  await tab(page, 'Patrimoine').click();
  await page.getByRole('button', { name: /PEA/ }).first().click();
  const dlg = sheet(page);
  // 300 € versés, dont 110,92 € placés en Vinci (au prix d'achat) et 189,08 € de liquidités.
  await expect(dlg.getByRole('button', { name: /Total versé/ })).toContainText('300 €');
  await expect(dlg.getByText('300,00 €').first()).toBeVisible();

  await dlg.getByRole('radio', { name: 'Lignes' }).click();
  await dlg.getByRole('button', { name: /Ajouter une action, un ETF/ }).click();
  await dlg.getByLabel('Nom').fill('Bitcoin');
  await expect(dlg.getByRole('radio', { name: 'Crypto' })).toHaveAttribute('aria-checked', 'true');
  await dlg.getByLabel('Quantité').fill('0,01');
  await dlg.getByLabel('Prix d’achat').fill('50000');
  await dlg.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dlg.getByText(/^En direct/)).toBeVisible();
  // 0,01 × 80 000 € = 800 €, mis à jour tout seul.
  await expect(dlg.getByText('800,00 €').first()).toBeVisible();
  await expect(dlg.getByText('1 100,00 €')).toBeVisible();
});

test('PEA : clé de cours, titre relié aux achats des relevés, parts et prix moyen, cours actualisé', async ({ page }) => {
  // Service de cours simulé (EODHD), interrogé depuis l'appareil avec la clé de l'utilisateur.
  let vinci = 110;
  // Un cours par jour ouvré, de 55,24 € le 3 novembre à 120 € le 10 décembre.
  const history: { date: string; close: number }[] = [];
  for (let d = new Date('2026-11-03T12:00:00Z'); d <= new Date('2026-12-10T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() % 6 !== 0) history.push({ date: d.toISOString().slice(0, 10), close: 0 });
  }
  history.forEach((h, i) => (h.close = Math.round((55.24 + ((120 - 55.24) * i) / (history.length - 1)) * 100) / 100));
  const cors = { 'access-control-allow-origin': '*' };
  await page.route('https://budget-cours.owen-padiolleau.workers.dev/api/**', (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get('api_token')).toBe('demo-key-123');
    if (url.pathname.includes('/search/'))
      return route.fulfill({
        headers: cors,
        json: [
          { Code: 'VCISY', Exchange: 'US', Name: 'Vinci ADR', Currency: 'USD' },
          { Code: 'DG', Exchange: 'PA', Name: 'Vinci SA', Currency: 'EUR', ISIN: 'FR0000125486' },
        ],
      });
    // Historique : cours de clôture du jour de l'achat lu dans le relevé (110,48 € le 3 novembre = 2 parts).
    if (url.pathname.includes('/eod/')) return route.fulfill({ headers: cors, json: history });
    return route.fulfill({ headers: cors, json: { code: 'DG.PA', close: vinci } });
  });
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Tout saisir à la main/ }).click();
  await page.getByRole('button', { name: "C'est parti" }).click();

  await openSettings(page);
  await page.getByLabel('Clé EODHD').fill('demo-key-123');
  await page.getByRole('button', { name: /Enregistrer et tester ma clé/ }).click();
  await expect(page.getByText('Ça marche : Vinci cote 110,00 €')).toBeVisible();
  await expect(page.getByText(/Il en reste 19 aujourd'hui/)).toBeVisible();

  await plus(page).click();
  await sheet(page).locator('input[type=file]').setInputFiles(pdf('pea.pdf', peaPdf()));
  await sheet(page).getByRole('button', { name: /Créer mon PEA/ }).click();
  await tab(page, 'Patrimoine').click();
  await page.getByRole('button', { name: /PEA/ }).first().click();
  const dlg = sheet(page);

  vinci = 120;
  // Page en onglets : Vue d'ensemble, Lignes, Historique.
  await dlg.getByRole('radio', { name: 'Historique' }).click();
  await expect(dlg.getByRole('heading', { name: 'Historique' })).toBeVisible();
  await dlg.getByRole('radio', { name: 'Lignes' }).click();
  await expect(dlg.getByRole('heading', { name: 'Achats pas encore suivis' })).toBeVisible();
  await dlg.getByRole('button', { name: /Ajouter une action, un ETF/ }).click();
  await dlg.getByLabel('Nom').fill('Vinci');
  await dlg.getByRole('radio', { name: 'Action' }).click();
  await dlg.getByRole('button', { name: 'Chercher le titre' }).click();
  const found = dlg.getByRole('list', { name: 'Titres trouvés' });
  await expect(found.getByRole('button')).toHaveCount(1); // seulement les titres en euros
  await found.getByRole('button', { name: /Vinci SA/ }).click();
  await expect(dlg.getByText('Cours suivi : DG.PA')).toBeVisible();
  await expect(dlg.getByLabel('Cours actuel')).toHaveValue('120');
  // Le relevé contient déjà l'achat de Vinci : la ligne y est reliée, le nombre de parts est facultatif.
  await expect(dlg.getByText('Relié à tes relevés')).toBeVisible();
  await expect(dlg.getByText('110,92 € investis en 1 achat')).toBeVisible();
  await dlg.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dlg.getByText(/DG\.PA · cours différé/)).toBeVisible();
  // Parts estimées au cours du jour d'achat, prix moyen frais compris, plus-value au cours actuel.
  await expect(dlg.getByText('Parts (estimées)')).toBeVisible();
  await expect(dlg.getByText('55,46 €')).toBeVisible();
  await expect(dlg.getByText('240,00 €').first()).toBeVisible();
  await expect(dlg.getByText('+129,08 €').first()).toBeVisible();
  await expect(dlg.getByRole('heading', { name: 'Achats pas encore suivis' })).toHaveCount(0);
  await expect(dlg.getByRole('img', { name: /Cours de Vinci sur un an/ })).toBeVisible();
  // Courbe de la valeur face à l'investi, et cours de la ligne sur l'année.
  await dlg.getByRole('radio', { name: 'Résumé' }).click();
  await expect(dlg.getByRole('region', { name: 'Évolution de tes lignes' })).toBeVisible();
  await expect(dlg.getByRole('img', { name: /Valeur de 110,48 € à 240,00 €, pour 110,92 € investis/ })).toBeVisible();
  await dlg.getByRole('radio', { name: '1M' }).click();
  await dlg.getByRole('radio', { name: 'Lignes' }).click();
  await dlg.getByRole('button', { name: /Achats \(1\)/ }).click();
  await expect(dlg.getByRole('list', { name: 'Achats : Vinci' })).toContainText('≈ 2 parts à 55,24 €');

  vinci = 125;
  await dlg.getByRole('button', { name: 'Actualiser les cours' }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 cours actualisé' })).toBeVisible();
  await expect(dlg.getByText('250,00 €').first()).toBeVisible();
});

test('analyse : profil, répartition, conseils et projection', async ({ page }) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  await tab(page, 'Analyse').click();
  await expect(page.getByRole('heading', { name: 'Analyse' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ton profil' })).toContainText('Surtout des ETF');
  await expect(page.getByRole('img', { name: /ETF .*Épargne de précaution/ })).toBeVisible();
  await expect(page.getByText('Ta plus grosse ligne')).toContainText('ETF MSCI World');
  await expect(page.getByRole('region', { name: 'Conseils' })).toContainText('Ton matelas de sécurité est solide');
  // 8 425 € placés + 200 €/mois pendant 20 ans.
  await page.getByLabel('Versement par mois, en euros').fill('200');
  await page.getByRole('radio', { name: '20 ans' }).click();
  await expect(page.getByText(/Dont 56\s425\s€ versés/)).toBeVisible();
});

test('assistant : code d’accès, question suggérée, réponse avec sources', async ({ page }) => {
  const asked: { code: string | null; body: { messages: { role: string; text: string }[]; context: string } }[] = [];
  await page.route('https://budget-cours.owen-padiolleau.workers.dev/chat', async (route) => {
    const req = route.request();
    asked.push({ code: req.headers()['x-chat-code'] ?? null, body: req.postDataJSON() });
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { text: 'L’ETF a **monté de 2 %** cette semaine.\n- Grâce à la tech', sources: [{ url: 'https://exemple.test/actu', title: 'Actu marchés' }] },
    });
  });
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  await tab(page, 'Analyse').click();
  await page.getByRole('radio', { name: 'Assistant' }).click();
  await page.getByLabel('Code d’accès').fill('code-test');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('list', { name: 'Suggestions' }).getByRole('button', { name: 'Quoi de neuf sur ETF MSCI World ?' }).click();
  const chat = page.getByRole('region', { name: 'Assistant' });
  await expect(chat.getByText('monté de 2 %')).toBeVisible();
  await expect(chat.getByRole('link', { name: 'Actu marchés' })).toHaveAttribute('href', 'https://exemple.test/actu');
  expect(asked[0]?.code).toBe('code-test');
  expect(asked[0]?.body.context).toContain('ETF MSCI World');
  // Sans partage du portefeuille, seul le texte de la conversation part.
  await chat.getByLabel('Partager le résumé de mon portefeuille').uncheck();
  await chat.getByLabel('Ta question').fill('Et le Bitcoin ?');
  await chat.getByRole('button', { name: 'Envoyer' }).click();
  await expect(chat.getByText('Et le Bitcoin ?')).toBeVisible();
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[1]?.body.context).toBe('');
  expect(asked[1]?.body.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
});

test('lancement : animation du logo, puis l’écran suivant ; un toucher la passe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  const splash = page.locator('.splash');
  await expect(splash).toBeVisible();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0e1a2b');
  // Elle se termine seule en moins de 3 s.
  await expect(splash).toHaveCount(0, { timeout: 3000 });
  await expect(page.getByRole('button', { name: /C'est parti/ })).toBeVisible();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F3F4F6');

  // Une seule fois par ouverture ; à la suivante, un toucher passe directement à la suite.
  await page.reload();
  await expect(splash).toBeVisible();
  await page.mouse.click(10, 10);
  await expect(splash).toHaveCount(0);
  await expect(page.getByRole('button', { name: /C'est parti/ })).toBeVisible();
});

test('lancement : l’écran révélé ne se recrée pas à la fin de l’animation (pas de double affichage)', async ({ page, context }) => {
  // Marque un élément pendant l'ouverture en cercle, puis vérifie que c'est toujours le même après.
  const sameAfterLaunch = async (p: Page, name: RegExp) => {
    const target = p.getByRole('button', { name }).first();
    await expect(p.locator('.splash')).toBeVisible();
    await target.waitFor({ state: 'attached' });
    await target.evaluate((el) => el.setAttribute('data-avant', '1'));
    await expect(p.locator('.splash')).toHaveCount(0, { timeout: 3000 });
    await expect(target).toHaveAttribute('data-avant', '1');
  };

  // Premier lancement : écran de bienvenue.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  await sameAfterLaunch(page, /C'est parti/);

  // Avec un code : l'écran de verrouillage.
  await page.getByRole('button', { name: /C'est parti/ }).click();
  await page.getByLabel('Ton prénom').fill('Jean');
  await page.getByRole('button', { name: /Continuer/ }).click();
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  await openSettings(page);
  await page.getByRole('button', { name: 'Activer un code' }).click();
  await page.getByLabel('Code', { exact: true }).fill('2580');
  await page.getByLabel('Confirme le code').fill('2580');
  await page.getByRole('button', { name: 'Enregistrer le code' }).click();
  const again = await context.newPage();
  await again.emulateMedia({ reducedMotion: 'no-preference' });
  await again.goto('./');
  await sameAfterLaunch(again, /^5$/);
  for (const k of '2580') await again.getByRole('button', { name: k, exact: true }).click();
  await expect(tab(again, 'Budget')).toBeVisible();
});

test('saisie rapide : dépense puis revenu, avec annulation', async ({ page }) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Tout saisir à la main/ }).click();
  await page.getByRole('button', { name: "C'est parti" }).click();

  await plus(page).click();
  await sheet(page).getByRole('button', { name: /Dépense/ }).click();
  for (const k of ['1', '2', 'Virgule', '5']) await sheet(page).getByRole('button', { name: k, exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Restaurants' }).click();
  await expect(page.getByRole('status')).toContainText('Dépense ajoutée');

  await plus(page).click();
  await sheet(page).getByRole('button', { name: /Revenu/ }).click();
  await expect(sheet(page).getByRole('button', { name: 'Revenu', pressed: true })).toBeVisible();
  for (const k of ['5', '0']) await sheet(page).getByRole('button', { name: k, exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Salaire' }).click();
  await page.getByRole('status').getByRole('button', { name: 'Annuler' }).click();

  await tab(page, 'Budget').click();
  await expect(page.getByText('Décembre 2026')).toBeVisible();
  await expect(page.getByText('12,50 €').first()).toBeVisible();
  await expect(page.getByText('50,00 €')).toHaveCount(0);
});

test('sauvegarde chiffrée puis tout récupérer sur un nouveau téléphone', async ({ page, browser }, testInfo) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Importer mes relevés/ }).click();
  await importCourant(page);

  await openSettings(page);
  await page.getByRole('button', { name: 'Sauvegarder' }).click();
  await page.getByLabel('Mot de passe', { exact: true }).fill('secret123');
  await page.getByLabel('Confirme le mot de passe').fill('secret123');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Créer \(chiffrée\)/ }).click()]);
  expect(download.suggestedFilename()).toBe('budget-jean-sauvegarde-2026-12-10.json');
  const file = testInfo.outputPath('sauvegarde.json');
  await download.saveAs(file);
  await expect(page.getByText(/Dernière sauvegarde/)).toBeVisible();

  // Nouveau téléphone : stockage vide.
  const phone = await browser.newContext({ ...testInfo.project.use, baseURL: 'http://localhost:4173/appbudget/', serviceWorkers: 'block' });
  const fresh = await phone.newPage();
  await fresh.goto('./');
  await fresh.getByRole('button', { name: "J'ai déjà une sauvegarde" }).click();
  await fresh.getByLabel('Fichier de sauvegarde').setInputFiles({ name: 'sauvegarde.json', mimeType: 'application/json', buffer: readFileSync(file) });
  await fresh.getByLabel('Mot de passe de la sauvegarde').fill('mauvais');
  await fresh.getByRole('button', { name: 'Ouvrir' }).click();
  await expect(fresh.getByText('Mot de passe incorrect.')).toBeVisible();
  await fresh.getByLabel('Mot de passe de la sauvegarde').fill('secret123');
  await fresh.getByRole('button', { name: 'Ouvrir' }).click();
  await expect(fresh.getByRole('heading', { name: 'Re-bonjour Jean !' })).toBeVisible();
  await fresh.getByRole('button', { name: /Tout récupérer/ }).click();
  await (isDesktop(fresh) ? fresh.locator('aside nav') : fresh.locator('nav')).getByRole('button', { name: 'Budget' }).click();
  await expect(fresh.getByText('Zorblux Gadgets', { exact: true })).toBeVisible();
  await phone.close();
});

test('repartir de zéro ramène à l’écran de bienvenue', async ({ page }) => {
  await onboard(page, ['Jean', 'Alice']);
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  await openSettings(page);
  await page.getByRole('button', { name: /Repartir de zéro/ }).click();
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await expect(page.getByRole('heading', { name: /Ton argent/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /Ton argent/ })).toBeVisible();
});

test('mise en page adaptée à l’écran', async ({ page }) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  await plus(page).click();
  await page.waitForTimeout(500); // fin de l'animation d'ouverture
  const box = await sheet(page).locator('> div').last().boundingBox();
  const vp = page.viewportSize()!;
  if (isDesktop(page)) {
    await expect(page.locator('aside')).toBeVisible();
    await expect(page.locator('nav.fixed')).toBeHidden();
    // Fenêtre centrée, pas collée en bas.
    expect(box!.y + box!.height).toBeLessThan(vp.height - 40);
    expect(Math.abs(box!.x + box!.width / 2 - vp.width / 2)).toBeLessThan(4);
  } else {
    await expect(page.locator('aside')).toBeHidden();
    expect(Math.round(box!.y + box!.height)).toBe(vp.height);
  }
});

test('verrouillage : code à l’ouverture, puis empreinte / Face ID', async ({ page, context }) => {
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  await openSettings(page);
  await page.getByRole('button', { name: 'Activer un code' }).click();
  await page.getByLabel('Code', { exact: true }).fill('2580');
  await page.getByLabel('Confirme le code').fill('2580');
  await page.getByRole('button', { name: 'Enregistrer le code' }).click();
  await expect(page.getByText(/Code activé/)).toBeVisible();

  // Rouvrir l'app : le code est demandé.
  const again = await context.newPage();
  await again.goto('./');
  await expect(again.getByText("Entre ton code pour ouvrir l'app")).toBeVisible();
  for (const k of '1111') await again.getByRole('button', { name: k, exact: true }).click();
  await expect(again.getByText('Code incorrect')).toBeVisible();
  for (const k of '2580') await again.getByRole('button', { name: k, exact: true }).click();
  await expect(tab(again, 'Budget')).toBeVisible();

  // Biométrie : authentificateur virtuel de Chromium (comme Face ID / Windows Hello).
  const cdp = await context.newCDPSession(again);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true, hasResidentKey: true, automaticPresenceSimulation: true },
  });
  await openSettings(again);
  await again.getByRole('checkbox', { name: /Déverrouiller avec/ }).click();
  await expect(again.getByRole('checkbox', { name: /Déverrouiller avec/ })).toBeChecked();
  // Retour dans l'app plus tard : Face ID / empreinte suffit.
  await again.evaluate(() => sessionStorage.removeItem('profiles-unlocked'));
  await again.reload();
  // La biométrie est proposée dès l'écran de verrouillage : l'app s'ouvre sans taper le code.
  await expect(tab(again, 'Budget')).toBeVisible();
  await expect(again.getByText("Entre ton code pour ouvrir l'app")).toBeHidden();
});

test.describe('accessibilité', () => {
  // Sans animations : on mesure les vraies couleurs, pas un fondu en cours.
  test.use({ reducedMotion: 'reduce' });
for (const theme of ['light', 'dark'] as const) {
test(`aucun problème grave sur les écrans principaux (${theme === 'dark' ? 'sombre' : 'clair'})`, async ({ page }) => {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const check = async (where: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${where} : ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
  };
  await page.goto('./');
  await check('bienvenue');
  await onboard(page, ['Jean']);
  await page.getByRole('button', { name: /Explorer avec des exemples/ }).click();
  for (const t of ['Accueil', 'Budget', 'Patrimoine', 'Analyse', 'Réglages']) {
    if (t === 'Réglages') await openSettings(page);
    else await tab(page, t).click();
    await page.waitForTimeout(400);
    await check(t);
  }
  await tab(page, 'Analyse').click();
  await page.getByRole('radio', { name: 'Assistant' }).click();
  await page.waitForTimeout(400);
  await check('assistant');
  await plus(page).click();
  await page.waitForTimeout(400);
  await check('menu +');
});
}
});
