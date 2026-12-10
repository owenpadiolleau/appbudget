import type { Account, Transaction } from '../lib/finance';
import type { Rule } from '../lib/import/types';

export type { Rule };

export interface AppData {
  version: 1;
  transactions: Transaction[];
  accounts: Account[];
  checkingStartBalance: number;
  /** Données d'exemple ou vraies données. */
  mode: 'demo' | 'real';
  /** Règles de classement apprises lors des imports. */
  rules?: Rule[];
  /** Numéro du compte courant, retenu au premier import pour reconnaître ses relevés. */
  checkingNumber?: string;
}

export const emptyData = (checkingStartBalance = 0): AppData => ({
  version: 1,
  transactions: [],
  accounts: [],
  checkingStartBalance,
  mode: 'real',
});
