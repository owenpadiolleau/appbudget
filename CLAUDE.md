# Instructions pour Claude

- Lire `BRIEF.md` (produit, modèle de données, règles de calcul, backlog) avant toute modification.
- Interface en français, montants via `src/lib/format.ts` (format `1 234,56 €`).
- Toute logique financière va dans `src/lib/finance`, pure et couverte par `npm test`. Calculs au centime via `sum()`.
- Design « Lumière » : tokens dans `src/index.css`, jamais de couleur en dur hors tokens (sauf la carte sombre « hero » de l'accueil). Pas de rendu tableur, pas de tableaux en lignes/colonnes.
- TypeScript strict, pas de `any`. Vérifier avec `npx tsc && npm test && npm run build`.
