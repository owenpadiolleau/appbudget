import { describe, expect, it } from 'vitest';
import { accountValue, checkingBalance, type Transaction } from '../lib/finance';
import {
  addAccount,
  addTransaction,
  findStored,
  removeAccount,
  removeTransaction,
  sellHoldingIn,
  setCheckingBalance,
  updateAccount,
  updateTransaction,
  upsertHolding,
  upsertRule,
  removeRule,
  setIncomeShift,
} from './actions';
import { emptyData, type AppData } from './types';

const base: AppData = {
  ...emptyData(),
  accounts: [
    { id: 'la', name: 'Livret A', icon: '', kind: 'precaution', owner: 'me', value: 1000 },
    { id: 'pea', name: 'PEA', icon: '', kind: 'invest', owner: 'me', cash: 10, holdings: [] },
    { id: 'p', name: 'Partenaire', icon: '', kind: 'precaution', owner: 'partner', value: 0 },
  ],
};
const saving = (target: string, amount = 200): Transaction => ({
  id: 's1', type: 'saving', name: 'Épargne', category: 'epargne', amount, date: '2026-12-10', targetAccountId: target,
});

describe('ajout et suppression d’opérations', () => {
  it('un virement d’épargne crédite le compte, sa suppression le débite', () => {
    const added = addTransaction(base, saving('la'));
    expect(added.transactions).toHaveLength(1);
    expect(accountValue(added.accounts[0]!)).toBe(1200);
    const removed = removeTransaction(added, 's1');
    expect(removed.transactions).toHaveLength(0);
    expect(accountValue(removed.accounts[0]!)).toBe(1000);
  });
  it('sur un compte à lignes, crédite les liquidités', () => {
    expect(addTransaction(base, saving('pea', 50)).accounts[1]?.cash).toBe(60);
  });
  it('refuse un virement vers le partenaire, un montant nul ou une épargne récurrente', () => {
    expect(() => addTransaction(base, saving('p'))).toThrow();
    expect(() => addTransaction(base, saving('inconnu'))).toThrow();
    expect(() => addTransaction(base, saving('la', 0))).toThrow();
    expect(() => addTransaction(base, { ...saving('la'), recurring: true })).toThrow();
  });
  it('supprimer une instance virtuelle supprime la récurrente', () => {
    const rent: Transaction = { id: 'r', type: 'expense', name: 'Loyer', category: 'loyer', amount: 800, date: '2026-01-03', recurring: true };
    const data = addTransaction(base, rent);
    expect(removeTransaction(data, 'r@2026-05').transactions).toHaveLength(0);
  });
});

describe('modification d’opérations', () => {
  it('changer le montant d’un virement réajuste le compte', () => {
    const data = addTransaction(base, saving('la', 200));
    const edited = updateTransaction(data, 's1', { ...saving('la', 350) });
    expect(edited.transactions).toHaveLength(1);
    expect(accountValue(edited.accounts[0]!)).toBe(1350);
  });
  it('changer le compte cible déplace l’argent', () => {
    const data = addTransaction(base, saving('la', 200));
    const edited = updateTransaction(data, 's1', saving('pea', 200));
    expect(accountValue(edited.accounts[0]!)).toBe(1000);
    expect(edited.accounts[1]?.cash).toBe(210);
  });
  it('modifier une instance virtuelle modifie la récurrente d’origine', () => {
    const rent: Transaction = { id: 'r', type: 'expense', name: 'Loyer', category: 'loyer', amount: 800, date: '2026-01-03', recurring: true };
    const data = addTransaction(base, rent);
    expect(findStored(data, 'r@2026-05')?.date).toBe('2026-01-03');
    const edited = updateTransaction(data, 'r@2026-05', { ...rent, amount: 850 });
    expect(edited.transactions).toEqual([{ ...rent, amount: 850 }]);
  });
});

describe('comptes', () => {
  it('ajoute, renomme et supprime un compte', () => {
    let d = addAccount(base, { id: 'n', name: 'Livret', icon: 'leaf', kind: 'precaution', owner: 'me', value: 50 });
    d = updateAccount(d, 'n', { name: 'LEP', goal: 1000 });
    expect(d.accounts.find((a) => a.id === 'n')).toMatchObject({ name: 'LEP', goal: 1000, value: 50 });
    d = removeAccount(d, 'n');
    expect(d.accounts.some((a) => a.id === 'n')).toBe(false);
  });
  it('supprimer un compte garde les virements mais sans cible', () => {
    const d = removeAccount(addTransaction(base, saving('la')), 'la');
    expect(d.transactions).toHaveLength(1);
    expect(d.transactions[0]?.targetAccountId).toBeUndefined();
    // et supprimer ensuite ce virement ne plante pas
    expect(removeTransaction(d, 's1').transactions).toHaveLength(0);
  });
  it('ajoute puis met à jour le cours d’une ligne, puis la vend', () => {
    const h = { id: 'h', name: 'ETF', quantity: 10, costPrice: 50, price: 50 };
    let d = upsertHolding(base, 'pea', h);
    d = upsertHolding(d, 'pea', { ...h, price: 60 });
    expect(d.accounts[1]?.holdings).toEqual([{ ...h, price: 60 }]);
    d = sellHoldingIn(d, 'pea', 'h');
    expect(d.accounts[1]?.holdings).toEqual([]);
    expect(d.accounts[1]?.cash).toBe(610);
  });
  it('recale le compte courant', () => {
    const d = setCheckingBalance(addTransaction(base, saving('la', 100)), 2000, '2026-12');
    expect(checkingBalance(d.checkingStartBalance, d.transactions, '2026-12')).toBe(2000);
  });
});

describe('retraits d’épargne', () => {
  it('un retrait débite le compte, son annulation le recrédite', () => {
    const w: Transaction = { id: 'w', type: 'withdrawal', name: 'Retrait', category: 'epargne', amount: 150, date: '2026-12-01', targetAccountId: 'la' };
    const d = addTransaction(base, w);
    expect(accountValue(d.accounts[0]!)).toBe(850);
    expect(accountValue(removeTransaction(d, 'w').accounts[0]!)).toBe(1000);
  });
  it('un retrait ou un versement sans compte identifié est accepté (import)', () => {
    expect(addTransaction(base, { ...saving('la'), targetAccountId: undefined }).transactions).toHaveLength(1);
    const w: Transaction = { id: 'w', type: 'withdrawal', name: 'Retrait', category: 'epargne', amount: 150, date: '2026-12-01' };
    expect(addTransaction(base, w).transactions).toHaveLength(1);
  });
});

describe('règles apprises', () => {
  it('ajoute, remplace et oublie une règle selon son sens', () => {
    let d = emptyData();
    d = upsertRule(d, { key: 'ACME', direction: 'in', type: 'income', category: 'salaire' });
    d = upsertRule(d, { key: 'ACME', direction: 'out', type: 'expense', category: 'achats' });
    d = upsertRule(d, { key: 'ACME', direction: 'in', type: 'income', category: 'aides' });
    expect(d.rules?.map((r) => `${r.direction}:${r.category}`)).toEqual(['out:achats', 'in:aides']);
    d = removeRule(d, 'ACME', 'in');
    expect(d.rules?.map((r) => r.category)).toEqual(['achats']);
  });
});

describe('mois du salaire', () => {
  it('s’applique aux opérations déjà enregistrées, et se retire', () => {
    const salary: Transaction = { id: 's', type: 'income', name: 'Salaire', category: 'salaire', amount: 1500, date: '2026-10-27' };
    let d = addTransaction(emptyData(), salary);
    d = setIncomeShift(d, { enabled: true, fromDay: 25 });
    expect(d.transactions[0]?.countsNextMonth).toBe(true);
    d = setIncomeShift(d, { enabled: false, fromDay: 25 });
    expect(d.transactions[0]?.countsNextMonth).toBeUndefined();
  });
});
