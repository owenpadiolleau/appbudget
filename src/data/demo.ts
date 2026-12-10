import { addMonths, currentMonth, type Account, type Transaction } from '../lib/finance';

/** Jeu de démonstration réaliste (non personnel), daté par rapport au mois courant. */
export function demoData(now: Date = new Date()) {
  const m = currentMonth(now);
  const start = addMonths(m, -2);
  const today = now.getDate();
  const d = (day: number) => `${m}-${String(Math.min(day, today)).padStart(2, '0')}`;

  const transactions: Transaction[] = [
    { id: 'd1', type: 'income', name: 'Salaire', category: 'salaire', amount: 2800, date: `${start}-01`, recurring: true },
    { id: 'd2', type: 'expense', name: 'Loyer', category: 'loyer', amount: 800, date: `${start}-03`, recurring: true },
    { id: 'd3', type: 'expense', name: 'Internet', category: 'internet', amount: 30, date: `${start}-05`, recurring: true },
    { id: 'd4', type: 'expense', name: 'Charges', category: 'charges', amount: 60, date: `${start}-06`, recurring: true },
    { id: 'd5', type: 'income', name: 'Remboursement', category: 'autres-revenus', amount: 150, date: d(4) },
    { id: 'd6', type: 'saving', name: 'Épargne', category: 'epargne', amount: 300, date: d(2), targetAccountId: 'livret-a' },
    { id: 'd7', type: 'expense', name: 'Supermarché', category: 'supermarche', amount: 87.6, date: d(3) },
    { id: 'd8', type: 'expense', name: 'Carburant', category: 'carburant', amount: 64.2, date: d(5) },
    { id: 'd9', type: 'expense', name: 'Restaurants', category: 'restaurants', amount: 48, date: d(6) },
    { id: 'd10', type: 'expense', name: 'Restaurants', category: 'restaurants', amount: 38.5, date: d(9) },
    { id: 'd11', type: 'expense', name: 'Supermarché', category: 'supermarche', amount: 62.4, date: d(10) },
    { id: 'd12', type: 'expense', name: 'Supermarché', category: 'supermarche', amount: 62.4, date: d(1) },
  ];

  const accounts: Account[] = [
    { id: 'livret-a', name: 'Livret A', icon: 'piggy-bank', kind: 'precaution', owner: 'me', value: 6000, goal: 8000 },
    { id: 'ldds', name: 'LDDS', icon: 'leaf', kind: 'precaution', owner: 'me', value: 1500, goal: 5000 },
    { id: 'av', name: 'Assurance-vie', icon: 'shield', kind: 'invest', owner: 'me', value: 2000 },
    {
      id: 'pea', name: 'PEA', icon: 'trending-up', kind: 'invest', owner: 'me', cash: 120,
      holdings: [
        { id: 'h1', name: 'ETF MSCI World', quantity: 40, costPrice: 95, price: 104.3 },
        { id: 'h2', name: 'TotalEnergies', quantity: 15, costPrice: 58, price: 61.2 },
      ],
    },
    {
      id: 'crypto', name: 'Crypto', icon: 'bitcoin', kind: 'invest', owner: 'me', cash: 0,
      holdings: [{ id: 'h3', name: 'Bitcoin', quantity: 0.015, costPrice: 62000, price: 81000 }],
    },
    { id: 'joint', name: 'Livret joint', icon: 'users', kind: 'precaution', owner: 'joint', value: 2400 },
    { id: 'partner', name: 'Livret partenaire', icon: 'user', kind: 'precaution', owner: 'partner', value: 3200 },
  ];

  return { transactions, accounts, checkingStartBalance: 1200 };
}
