import {
  canReceiveSaving,
  creditAccount,
  recalibrateStartBalance,
  recalibrateStartBalanceAt,
  sellHolding,
  withIncomeShift,
  type IncomeShift,
  type Account,
  type Holding,
  type Month,
  type Transaction,
} from '../lib/finance';
import type { AppData, Rule } from './types';

/**
 * Répercute une opération sur son compte d'épargne : un versement le crédite, un retrait le débite.
 * `sign` = 1 pour appliquer, −1 pour annuler.
 */
function applySaving(data: AppData, tx: Transaction, sign: 1 | -1): AppData {
  if ((tx.type !== 'saving' && tx.type !== 'withdrawal') || !tx.targetAccountId || tx.skipBalance) return data;
  const direction = tx.type === 'saving' ? 1 : -1;
  return {
    ...data,
    accounts: data.accounts.map((a) => (a.id === tx.targetAccountId ? creditAccount(a, sign * direction * tx.amount) : a)),
  };
}

/** Ajoute une opération. Un virement d'épargne crédite aussi son compte cible. */
export function addTransaction(data: AppData, tx: Transaction): AppData {
  if (tx.amount <= 0) throw new Error('Le montant doit être positif');
  if (tx.type === 'saving' || tx.type === 'withdrawal') {
    // Sans compte identifié (import d'un relevé), l'opération compte dans le budget sans toucher à un compte.
    if (tx.targetAccountId) {
      const target = data.accounts.find((a) => a.id === tx.targetAccountId);
      if (!target || !canReceiveSaving(target)) throw new Error('Compte cible invalide');
    }
    if (tx.recurring) throw new Error('Une épargne ne peut pas être récurrente');
  }
  return applySaving({ ...data, transactions: [...data.transactions, tx] }, tx, 1);
}

/** Supprime une opération (et annule l'effet d'un virement d'épargne). Une récurrente disparaît de tous les mois. */
export function removeTransaction(data: AppData, id: string): AppData {
  const baseId = id.split('@')[0];
  const tx = data.transactions.find((t) => t.id === baseId);
  if (!tx) return data;
  return applySaving({ ...data, transactions: data.transactions.filter((t) => t.id !== baseId) }, tx, -1);
}

/**
 * Modifie une opération : on annule l'ancienne puis on applique la nouvelle,
 * ce qui garde les comptes d'épargne justes même si le montant ou le compte change.
 */
export function updateTransaction(data: AppData, id: string, next: Transaction): AppData {
  const baseId = id.split('@')[0] ?? id;
  const removed = removeTransaction(data, baseId);
  return addTransaction(removed, { ...next, id: baseId });
}

/** Retrouve l'opération stockée derrière une instance (récurrente virtuelle « id@mois »). */
export const findStored = (data: AppData, id: string): Transaction | undefined =>
  data.transactions.find((t) => t.id === id.split('@')[0]);

/* ---------- Comptes ---------- */

export function addAccount(data: AppData, account: Account): AppData {
  return { ...data, accounts: [...data.accounts, account] };
}

export function updateAccount(data: AppData, id: string, patch: Partial<Omit<Account, 'id'>>): AppData {
  return { ...data, accounts: data.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) };
}

/**
 * Supprime un compte. Les virements d'épargne qui le visaient restent dans le budget
 * (l'argent est bien sorti du compte courant), mais ne pointent plus vers rien.
 */
export function removeAccount(data: AppData, id: string): AppData {
  return {
    ...data,
    accounts: data.accounts.filter((a) => a.id !== id),
    transactions: data.transactions.map((t) => {
      if (t.targetAccountId !== id) return t;
      const { targetAccountId: _removed, ...rest } = t;
      return rest;
    }),
  };
}

/** Ajoute ou remplace une ligne (action, ETF, crypto) dans un compte-titres. */
export function upsertHolding(data: AppData, accountId: string, holding: Holding): AppData {
  return {
    ...data,
    accounts: data.accounts.map((a) => {
      if (a.id !== accountId) return a;
      const list = a.holdings ?? [];
      const exists = list.some((h) => h.id === holding.id);
      return { ...a, holdings: exists ? list.map((h) => (h.id === holding.id ? holding : h)) : [...list, holding] };
    }),
  };
}

export function sellHoldingIn(data: AppData, accountId: string, holdingId: string): AppData {
  return { ...data, accounts: data.accounts.map((a) => (a.id === accountId ? sellHolding(a, holdingId) : a)) };
}

/** Ajoute plusieurs opérations d'un coup (import d'un relevé). */
export function addTransactions(data: AppData, txs: readonly Transaction[]): AppData {
  return txs.reduce(addTransaction, data);
}

/** Recale le compte courant sur le solde d'un relevé, au soir de sa date d'arrêté. */
export function setCheckingBalanceAt(data: AppData, actual: number, isoDate: string): AppData {
  return { ...data, checkingStartBalance: recalibrateStartBalanceAt(actual, data.transactions, isoDate) };
}

/** Mémorise (ou remplace) une règle de classement apprise. */
export function upsertRule(data: AppData, rule: Rule): AppData {
  const rules = (data.rules ?? []).filter((r) => r.key !== rule.key || r.direction !== rule.direction);
  return { ...data, rules: [...rules, rule] };
}

/** Règle le « mois du salaire » et l'applique à toutes les opérations existantes. */
export function setIncomeShift(data: AppData, shift: IncomeShift): AppData {
  return { ...data, incomeShift: shift, transactions: data.transactions.map((t) => withIncomeShift(t, shift)) };
}

/** Oublie une règle apprise. */
export function removeRule(data: AppData, key: string, direction: Rule['direction']): AppData {
  return { ...data, rules: (data.rules ?? []).filter((r) => r.key !== key || r.direction !== direction) };
}

/** Recale le compte courant sur le solde réel affiché par la banque. */
export function setCheckingBalance(data: AppData, actual: number, upTo: Month): AppData {
  return { ...data, checkingStartBalance: recalibrateStartBalance(actual, data.transactions, upTo) };
}

/** Remplace entièrement un compte (formulaire de modification : le type peut changer). */
export function replaceAccount(data: AppData, account: Account): AppData {
  return { ...data, accounts: data.accounts.map((a) => (a.id === account.id ? account : a)) };
}
