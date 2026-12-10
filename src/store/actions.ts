import { canReceiveSaving, creditAccount, type Transaction } from '../lib/finance';
import type { AppData } from './types';

/** Crédite (sign = 1) ou débite (sign = −1) le compte visé par un virement d'épargne. */
function applySaving(data: AppData, tx: Transaction, sign: 1 | -1): AppData {
  if (tx.type !== 'saving' || !tx.targetAccountId) return data;
  return {
    ...data,
    accounts: data.accounts.map((a) => (a.id === tx.targetAccountId ? creditAccount(a, sign * tx.amount) : a)),
  };
}

/** Ajoute une opération. Un virement d'épargne crédite aussi son compte cible. */
export function addTransaction(data: AppData, tx: Transaction): AppData {
  if (tx.amount <= 0) throw new Error('Le montant doit être positif');
  if (tx.type === 'saving') {
    const target = data.accounts.find((a) => a.id === tx.targetAccountId);
    if (!target || !canReceiveSaving(target)) throw new Error('Compte cible invalide');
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
