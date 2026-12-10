# Brief : Budget & Patrimoine

Version de travail du brief d'origine, avec les décisions prises depuis.

## Objectif

Une PWA mobile-first pour suivre son budget mois par mois et son épargne (livrets, PEA, assurance-vie, crypto). Elle remplace un Google Sheets pénible. D'abord pour un usage perso, peut-être ouverte à d'autres plus tard.

## Principes produit

1. **Simplicité radicale.** Une idée forte par écran, on sait toujours où cliquer.
2. **Saisie ultra rapide.** Une dépense = taper le montant sur un clavier intégré, puis toucher une catégorie.
3. **Une page récap**, puis des pages de détail (Budget, Patrimoine, Comptes).
4. **Plusieurs comptes**, avec une vue d'ensemble. Le mode Couple (comptes joints / partenaire, vue Moi / Couple) est une **option ultérieure**.
5. **Méthode du tableur** : suivi mensuel, catégories en familles, comparatif revenus / dépenses / résultat, part de chaque catégorie en % des revenus.
6. **Données à l'utilisateur** : hors-ligne, stockage local, export/import JSON.
7. **Design FinTech premium**, sans aucun rendu tableur (pas de tableaux en lignes et colonnes).

## Décisions

- Direction visuelle **B « Lumière »** : clair et aéré, anneau de budget, carte patrimoine sombre, barre d’onglets flottante, Plus Jakarta Sans, accent émeraude. Clair par défaut, réglage Clair / Sombre / Auto dans Réglages.
- Saisie manuelle. Pas de connexion bancaire pour l'instant (piste : import CSV du relevé, puis éventuellement agrégateur DSP2 avec un petit serveur).
- Hébergement : GitHub Pages (dépôt public, les données restent sur l'appareil).

## Stack

Vite + React + TypeScript strict, Tailwind CSS v4, lucide-react, Vitest. Stockage local (IndexedDB) derrière une couche `repository` pour pouvoir brancher un backend plus tard. PWA installable (manifeste, hors-ligne, safe areas iOS). Pas de dépendance inutile, pas de `any`.

## Modèle de données

```ts
type TxType = 'expense' | 'income' | 'saving';
type Owner = 'me' | 'joint' | 'partner';

interface Transaction {
  id: string; type: TxType;
  name: string;            // par défaut = libellé de la catégorie
  category: string;        // id de sous-catégorie, 'salaire', 'epargne'…
  amount: number;          // toujours > 0, le signe vient du type
  date: string;            // YYYY-MM-DD
  recurring?: boolean;     // « chaque mois » (jamais pour 'saving')
  targetAccountId?: string;// uniquement pour 'saving'
  note?: string;
}

interface Holding { id: string; name: string; quantity: number; costPrice: number; price: number }

interface Account {
  id: string; name: string; icon: string;
  kind: 'precaution' | 'invest';
  owner: Owner;
  value?: number;          // compte simple (Livret A, LDDS, AV…)
  goal?: number;           // objectif d'épargne
  cash?: number;           // compte à lignes : liquidités
  holdings?: Holding[];    // présent => compte Actions / ETF / Crypto
}
```

Le compte courant n'est pas dans `accounts` : son solde est calculé.

## Règles de calcul (`src/lib/finance`, testées)

Pour un mois M :

- R = revenus, D = dépenses, E = épargne (virements vers un compte).
- Résultat = R − D. Taux d'épargne = Résultat / R (« — » si R = 0).
- Reste à vivre = R − D − E.
- Budget consommé = (D + E) / R, borné 0–100 %. Si R = 0 et D + E > 0 : 100 %. Couleur : < 60 % vert, < 85 % orange, sinon rouge.
- Part d'une catégorie ou d'une famille = montant / R (si R = 0, base = D).

**Récurrentes** : stockées une fois avec leur date de départ, elles apparaissent chaque mois ≥ ce mois, même jour (borné à la fin du mois). Supprimer une récurrente la supprime pour tous les mois (le dire dans l'UI). À venir : édition, pause, date de fin.

**Mois du salaire** : option `incomeShift` (jour ≥ N, par défaut proposé à l'import) : un salaire ou une aide reçu à partir de ce jour compte pour le mois suivant (`countsNextMonth`). Le solde du compte courant reste daté au jour réel.

**Compte courant** = solde de départ + Σ effets (revenu +, dépense −, épargne −), les récurrentes comptant une fois par mois jusqu'au mois courant. Recaler le solde à la valeur réelle v : solde de départ = v − Σ effets.

**Virement d'épargne** : crée une opération `saving` et crédite le compte cible (liquidités si compte à lignes, sinon valeur). L'annuler fait l'inverse. Jamais vers un compte du partenaire.

**Comptes** : valeur d'un compte simple = `value` ; d'un compte à lignes = liquidités + Σ(quantité × cours). Plus-value d'une ligne = (cours − PRU) × quantité, en % = cours / PRU − 1. Plus-value d'un compte = Σ lignes, en % = plus-value / Σ(quantité × PRU). Vendre une ligne la supprime et ajoute quantité × cours aux liquidités.

**Patrimoine net** = Σ(valeur × part) + compte courant. Part : vue Moi = mes comptes 100 %, joints 50 %, partenaire 0 % ; vue Couple = tout à 100 %. Détail : Épargne de précaution / Investi / Compte courant + plus-value latente en bourse.

## Catégories par défaut

- Revenus : Salaire, Autres revenus.
- Logement & Charges : Loyer / Prêt, Internet, Charges
- Alimentation : Supermarché, Restaurants
- Transports : Assurances, Carburant, Réparations
- Loisirs & Vacances : Bars / Sorties, Cosmétiques, Vacances, Sport
- Shopping : Cadeaux, Achats
- Travail : Notes de frais

À terme modifiables (ajout, renommage, icône, couleur, archivage).

## Écrans

Barre d'onglets : Accueil · Budget · (+) · Patrimoine · Compte.

- **Accueil** = bilan du mois (l'app s'ouvre en fin de mois pour regarder le mois écoulé) : dépensé du mois et écart vs mois précédent / moyenne (à date si mois en cours), entrées / mis de côté / résultat, barres des dépenses sur 6 mois (toucher = changer de mois), « À retenir », top catégories avec écart, plus grosses dépenses, patrimoine net. Pas de « reste à vivre ». Le 1er mois de données, s'il commence après le 7, n'est comparé à rien.
- **Budget** : navigation de mois (pas dans le futur), comparatif du mois, « Où part l'argent ? » par famille (dépliable), liste des opérations, détail avec modifier / supprimer + Annuler.
- **Saisie rapide** (+) : feuille modale, modes Dépense / Revenu / Épargne, gros montant + clavier intégré (2 décimales max), date (Aujourd'hui, Hier, libre), « Chaque mois », note, catégories récentes puis toutes. Toucher une catégorie enregistre. Toast « Annuler » ~5 s.
- **Patrimoine** : total net, plus-value, tuiles Précaution / Investi / Compte courant, groupes de comptes avec barres d'objectif.
- **Détail d'un compte** : valeur, mise à jour, objectif ; pour un compte à lignes : lignes avec plus-value, Cours, Vendre, Liquidités, Ajouter une ligne.
- **Compte** : import de relevé, compte courant (recalage), ajout et liste des comptes, export / import / réinitialisation, mode démo.

## Étapes

1. Squelette, calculs testés, design system, mise en ligne automatique ✅
2. Saisie rapide et sauvegarde locale ✅
3. Accueil branché sur les vraies données et écran Budget ✅
4. Patrimoine, comptes et détail des lignes ✅
5. Import de relevés (PDF, CSV, OFX) avec classement automatique ✅
6. Accueil « bilan du mois » (dernier mois avec des opérations, comparaisons, tendance 6 mois) ✅
7. Import par compte : relevé de livret / PEA reconnu (intitulé, n°, nom), création du compte depuis le relevé ✅
8. Livret A et PEA analysés : historique, versé / retiré / investi / intérêts du mois, investi par ligne ✅
9. Profils d'utilisateurs sur le même appareil (choix d'Owen) ✅ ; plus tard : vue Couple
10. App installable et sauvegarde JSON ✅ ; plus tard : assistant IA pour classer les opérations
12. Interface ordi (barre latérale, 2 colonnes, fenêtres centrées), avatar photo ou emoji libre, verrouillage code + biométrie, restauration dès l'accueil, tests de bout en bout ✅
11. Accueil de départ avec création des profils, sauvegarde chiffrée, mois du salaire, Budget ouvert sur le mois précédent ✅

## Profils (`src/store/profiles.ts`)

- Plusieurs profils sur un même appareil, chacun avec ses propres données (clé IndexedDB `app-data:<id>` ; le 1er profil garde `app-data`).
- Premier lancement, remise à zéro complète (Réglages → « Repartir de zéro ») ou données sans profils créés : parcours bienvenue → profils (prénom + avatar) → qui commence → comment démarrer.
- À chaque ouverture de l'app avec plusieurs profils : écran « Qui est là ? » (une fois par session d'onglet).
- Pastille du profil en haut de l'accueil et dans Réglages : changer, ajouter, renommer, supprimer. Pas de synchro entre appareils (choix d'Owen) : la sauvegarde JSON sert à passer d'un appareil à l'autre.

## Import de relevés (`src/lib/import`)

- Bouton + : menu « Déposer un relevé » (type reconnu seul : compte courant, livret, PEA ; compte d'épargne créé s'il n'existe pas) ou saisie Dépense / Revenu / Épargne. Sur ordi, un relevé glissé n'importe où ouvre l'import.
- Tout est lu sur l'appareil (pdf.js chargé à la demande). Aucun relevé réel dans le dépôt : tests sur faux relevés.
- PDF : lecteur générique par position (date, libellé, montant dans la colonne Débit ou Crédit), année déduite de la date d'arrêté, lignes de détail rattachées, contrôle par « Total des opérations » et anciens / nouveaux soldes.
- Questions : « Question précédente » pour revenir en arrière (jusqu’à la question du salaire depuis la vérification), « Voir le libellé de la banque » pour savoir d’où vient un virement.
- Classement : règles apprises (clé du libellé + sens) > numéro d'un compte d'épargne > virement au nom du titulaire (question « quel compte ? ») > dictionnaire de commerçants > question.
- Doublons : `importId` = date|centimes|clé|rang ; saisie manuelle de même montant à ±3 jours = « déjà saisie ? », décochée.
- Relevé d'un livret / PEA (reconnu par n°, intitulé « Livret A » / « PEA », ou nom du compte) : mouvements rangés dans `Account.history` (versement, retrait, intérêts, achat, vente, frais, dividende), jamais dans le budget ; solde ou liquidités recalés. Le relevé « compte espèces » PEA ne donne pas les quantités.
- Virement à son nom dans le relevé courant : retrouvé dans l'historique d'un livret (même montant, ±3 jours) → compte deviné sans question.
- Retrait d'épargne = type `withdrawal`. Remboursements = catégorie `remboursement`, déduits des dépenses.

## Pour tout le monde (principe)

L'app doit marcher pour n'importe qui, sur n'importe quel téléphone (iPhone, Android) et n'importe quel ordi. Rien de propre à Owen dans le code ou les textes.

## Interface ordi

Dès 1024 px : barre latérale (Ajouter, onglets, profil), écrans sur deux colonnes, feuilles affichées en fenêtres centrées. Sur téléphone : barre du bas et tiroirs.

## Verrouillage (`src/lib/lock.ts`)

- Code à 4 chiffres par profil (PBKDF2, jamais en clair), demandé à l'ouverture et après plus d'une minute hors de l'app.
- Biométrie en option (Face ID / Touch ID / empreinte / Windows Hello) via une passkey WebAuthn de l'appareil, sans serveur : à réactiver sur chaque nouvel appareil. Le code reste le secours.
- Code oublié : impossible à récupérer ; effacer le profil puis restaurer une sauvegarde.
- C'est un verrou d'écran : les données ne sont pas chiffrées sur l'appareil.

## Tests de bout en bout (`e2e/`, Playwright)

`npm run test:e2e` : parcours complets sur téléphone et sur ordi (démarrage, profils, import de faux relevés PDF générés, saisie, sauvegarde/restauration, verrouillage, mise en page). Lancés en CI à chaque PR.

## Sauvegarde (`src/store/backup.ts`)

- Fichier JSON, chiffré si mot de passe (PBKDF2 250 000 itérations + AES-GCM 256, dans le navigateur). Aucun serveur : le fichier part où l'utilisateur veut (Partager → iCloud, Drive, Fichiers). Mot de passe perdu = sauvegarde illisible.
- Le fichier emporte le prénom et l'avatar du profil (jamais le code). Nouvel appareil : écran de bienvenue → « J'ai déjà une sauvegarde ». Autre profil sur le même appareil : Profils → « Ajouter depuis une sauvegarde ».
- Rappel sur l'accueil si jamais sauvegardé ou plus de 30 jours (dès 10 opérations).

## Backlog (plus tard)

Historique du patrimoine et courbe, plafonds par catégorie, objectifs d'épargne, catégories personnalisables, recherche et filtres, plusieurs comptes courants, cours en direct (ETF / crypto), synchro multi-appareils, code PIN, rappels, multi-devises.
