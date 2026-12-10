import { describe, expect, it } from 'vitest';
import { accountValue, type Transaction } from '../lib/finance';
import { addTransaction, findStored, removeTransaction, updateTransaction } from './actions';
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
