# Budget

App perso de gestion de budget et d'épargne (PWA), pensée pour le téléphone et l'ordi. Saisie manuelle, données stockées sur l'appareil.

**App en ligne :** https://owenpadiolleau.github.io/appbudget/

## Tester

- **Sur téléphone ou ordi :** ouvre le lien ci-dessus. Chaque fusion dans `main` remet l'app à jour en 1 à 2 minutes (onglet *Actions* du dépôt pour suivre).
- **En local :** `npm install`, puis `npm run dev` et ouvre l'adresse affichée.
- **Tests des calculs :** `npm test`.

## Organisation

```
src/
  lib/finance/   calculs financiers purs et testés (budget, récurrentes, comptes, patrimoine)
  lib/format.ts  formats fr-FR (1 234,56 €)
  data/          catégories par défaut, données de démo
  components/    barre d'onglets, cartes, anneau…
  features/      un dossier par écran
  index.css      design system « Lumière » (couleurs, ombres, mode sombre auto)
```

Référence produit et règles de calcul : [BRIEF.md](BRIEF.md).
