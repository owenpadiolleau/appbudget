import { accountGain, accountValue } from './accounts';
import { sum } from './money';
import type { Account, Owner, View } from './types';

/** Part d'un compte selon la vue : Moi = 100 % / joint 50 % / partenaire 0 % ; Couple = tout à 100 %. */
export function ownerShare(owner: Owner, view: View): number {
  if (view === 'couple') return 1;
  if (owner === 'me') return 1;
  if (owner === 'joint') return 0.5;
  return 0;
}

export interface NetWorth {
  total: number;
  precaution: number;
  invest: number;
  checking: number;
  /** Plus-value latente en bourse (lignes des comptes-titres). */
  marketGain: number;
}

export function netWorth(accounts: readonly Account[], checking: number, view: View): NetWorth {
  const precaution: number[] = [];
  const invest: number[] = [];
  const gains: number[] = [];
  for (const a of accounts) {
    const part = ownerShare(a.owner, view);
    if (part === 0) continue;
    (a.kind === 'precaution' ? precaution : invest).push(accountValue(a) * part);
    gains.push(accountGain(a) * part);
  }
  const p = sum(precaution);
  const i = sum(invest);
  return { total: sum([p, i, checking]), precaution: p, invest: i, checking, marketGain: sum(gains) };
}
