export type TxType = 'expense' | 'income' | 'saving';
export type Owner = 'me' | 'joint' | 'partner';
export type View = 'me' | 'couple';

/** Mois au format ISO `YYYY-MM`. */
export type Month = string;

export interface Transaction {
  id: string;
  type: TxType;
  /** Par défaut = libellé de la catégorie. */
  name: string;
  /** Id de sous-catégorie ('supermarche'), 'salaire', ou 'epargne'. */
  category: string;
  /** Toujours > 0 : le signe vient du type. */
  amount: number;
  /** Date ISO `YYYY-MM-DD`. */
  date: string;
  /** « Chaque mois » (jamais pour le type 'saving'). */
  recurring?: boolean;
  /** Uniquement pour le type 'saving'. */
  targetAccountId?: string;
  note?: string;
}

/** Ligne d'un compte-titres (action, ETF, crypto). */
export interface Holding {
  id: string;
  name: string;
  /** Décimales autorisées (crypto). */
  quantity: number;
  /** Prix d'achat unitaire (PRU). */
  costPrice: number;
  /** Cours actuel unitaire, mis à jour à la main. */
  price: number;
}

export interface Account {
  id: string;
  name: string;
  icon: string;
  kind: 'precaution' | 'invest';
  owner: Owner;
  /** Comptes « simples » (Livret A, LDDS, Assurance-vie…). */
  value?: number;
  /** Objectif d'épargne (optionnel). */
  goal?: number;
  /** Comptes à lignes : liquidités. */
  cash?: number;
  /** Présent => compte « Actions / ETF / Crypto ». */
  holdings?: Holding[];
}
