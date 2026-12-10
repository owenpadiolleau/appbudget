import type { TxType } from '../finance';

/** Morceau de texte d'une ligne de relevé, avec sa position horizontale (bords gauche et droit). */
export interface Segment {
  x: number;
  x2: number;
  text: string;
}

/** Une ligne visuelle du relevé (PDF) : ses morceaux, de gauche à droite. */
export interface Line {
  page: number;
  /** Position verticale (plus grand = plus haut sur la page, comme dans un PDF). */
  y: number;
  segments: Segment[];
}

/** Opération brute lue dans un relevé. */
export interface RawOp {
  /** Date ISO YYYY-MM-DD. */
  date: string;
  label: string;
  /** Lignes de détail sous le libellé (références de mandat, etc.). */
  details: string[];
  /** Montant signé : négatif = débit, positif = crédit. */
  amount: number;
}

export type CheckStatus = 'ok' | 'mismatch' | 'unchecked';

export interface StatementCheck {
  status: CheckStatus;
  message: string;
}

export interface ParsedStatement {
  ops: RawOp[];
  /** Titulaire lu sur le relevé (« M. Dupont Jean »). */
  holder?: string;
  /** Numéro du compte du relevé. */
  accountNumber?: string;
  /** Type de compte écrit sur le relevé (« Compte Chèque », « Livret A », « Compte Espèce Pea »). */
  accountLabel?: string;
  openingBalance?: number;
  closingBalance?: number;
  /** Date d'arrêté du relevé (ISO). */
  closingDate?: string;
  check: StatementCheck;
  format: 'pdf' | 'csv' | 'ofx';
}

export type Direction = 'in' | 'out';

/** Règle de classement apprise : « un libellé de clé `key`, dans ce sens → ce classement ». */
export interface Rule {
  key: string;
  /** Sens de l'opération : un même nom peut t'envoyer de l'argent (remboursement) ou en recevoir (dépense). */
  direction?: Direction;
  type: TxType;
  category: string;
  /** Pour un versement ou un retrait d'épargne. */
  targetAccountId?: string;
  /** Opération à ne pas importer (ex. virement entre deux comptes non suivis). */
  ignore?: boolean;
}
