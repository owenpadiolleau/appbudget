/**
 * expense : dépense ; income : revenu ; saving : virement du compte courant vers un compte d'épargne ;
 * withdrawal : retrait d'épargne (l'argent revient d'un compte d'épargne vers le compte courant).
 */
export type TxType = 'expense' | 'income' | 'saving' | 'withdrawal';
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
  /** Compte d'épargne visé : types 'saving' et 'withdrawal'. */
  targetAccountId?: string;
  note?: string;
  /** Identifiant stable d'une opération importée d'un relevé (évite les doublons). */
  importId?: string;
  /** Importée sans modifier le solde du compte d'épargne visé (solde déjà à jour). */
  skipBalance?: boolean;
  /** Revenu reçu en fin de mois qui sert au mois suivant (salaire du 27 octobre → budget de novembre). */
  countsNextMonth?: boolean;
}

/** Ligne d'un compte-titres (action, ETF, crypto). */
export interface Holding {
  id: string;
  name: string;
  /** Décimales autorisées (crypto). */
  quantity: number;
  /** Prix d'achat unitaire (PRU). */
  costPrice: number;
  /** Cours actuel unitaire (mis à jour à la main, ou en direct pour une crypto). */
  price: number;
  /** Nature de la ligne ; devinée depuis le nom si absente. */
  asset?: AssetKind;
  /** Date (ISO, avec l'heure) du dernier cours connu. */
  priceAt?: string;
  /** Identifiant CoinGecko d'une crypto (« bitcoin ») : cours en direct. */
  coinId?: string;
  /** Symbole boursier d'une action ou d'un ETF (« DG.PA ») : cours différé automatique. */
  ticker?: string;
  /** Libellé du titre dans les relevés (« IS.MSCI WLD SW.PEA UC.ETF EUR »), si différent du nom. */
  opLabel?: string;
  /**
   * Nombre de parts saisi à la main (vrai nombre, vu dans l'appli de la banque).
   * Sinon, pour une ligne reliée à des achats de relevés, il est estimé au cours de chaque jour d'achat.
   */
  manualQuantity?: boolean;
}

export type AssetKind = 'etf' | 'stock' | 'crypto';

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
  /** Versé sur le compte avant le premier relevé importé (pour calculer la vraie plus-value). */
  depositedBefore?: number;
  /** Présent => compte « Actions / ETF / Crypto ». */
  holdings?: Holding[];
  /** Mouvements lus dans les relevés de ce compte (versements, achats, intérêts…). */
  history?: AccountOp[];
  /** Numéro de compte bancaire (facultatif) : sert à reconnaître les virements dans un relevé importé. */
  number?: string;
}

/** Catégorie des remboursements reçus (amis, Sécu…) : ils viennent en déduction des dépenses. */
export const REFUND_CATEGORY = 'remboursement';

/** Nature d'un mouvement sur un compte d'épargne ou un PEA. */
export type AccountOpKind = 'deposit' | 'withdrawal' | 'interest' | 'buy' | 'sell' | 'fee' | 'dividend' | 'other';

/** Mouvement d'un compte d'épargne, importé de son relevé. */
export interface AccountOp {
  /** Identifiant stable (évite les doublons quand on réimporte). */
  id: string;
  date: string;
  kind: AccountOpKind;
  /** Toujours > 0. */
  amount: number;
  /** « Vinci », « Is.msci Wld… », « Virement depuis le compte courant ». */
  label: string;
}

/** Réglage « mois du salaire » : les revenus réguliers reçus à partir de `fromDay` comptent pour le mois suivant. */
export interface IncomeShift {
  enabled: boolean;
  fromDay: number;
}

/** Catégories de revenus concernées par le décalage (pas les remboursements ni les revenus ponctuels). */
export const SHIFTABLE_INCOME = ['salaire', 'aides'] as const;
