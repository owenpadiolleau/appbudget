import type { Account, Transaction } from '../lib/finance';

export interface AppData {
  version: 1;
  transactions: Transaction[];
  accounts: Account[];
  checkingStartBalance: number;
  /** Données d'exemple ou vraies données. */
  mode: 'demo' | 'real';
}

export const emptyData = (checkingStartBalance = 0): AppData => ({
  version: 1,
  transactions: [],
  accounts: [],
  checkingStartBalance,
  mode: 'real',
});
