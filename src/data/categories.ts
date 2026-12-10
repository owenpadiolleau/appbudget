import {
  Briefcase, Car, Coins, PartyPopper, PiggyBank, Fuel, Gift, Home, Plane, Receipt, Shield, ShoppingBag, ShoppingCart,
  Sparkles, Dumbbell, UtensilsCrossed, Wifi, Wine, Wrench, Zap, type LucideIcon,
} from 'lucide-react';
import type { CategoryFamily } from '../lib/finance';

export interface Category {
  id: string;
  label: string;
  icon: LucideIcon;
}

/** Teinte de la famille : clé d'une couleur du design system (voir index.css). */
export type FamilyTone = 'orange' | 'amber' | 'blue' | 'pink' | 'violet' | 'teal';

export interface Family extends CategoryFamily {
  tone: FamilyTone;
  icon: LucideIcon;
  categories: Category[];
}

export const EXPENSE_FAMILIES: Family[] = [
  {
    id: 'logement', icon: Home, label: 'Logement & Charges', tone: 'teal',
    categories: [
      { id: 'loyer', label: 'Loyer / Prêt', icon: Home },
      { id: 'internet', label: 'Internet', icon: Wifi },
      { id: 'charges', label: 'Charges', icon: Zap },
    ],
  },
  {
    id: 'alimentation', icon: ShoppingCart, label: 'Alimentation', tone: 'orange',
    categories: [
      { id: 'supermarche', label: 'Supermarché', icon: ShoppingCart },
      { id: 'restaurants', label: 'Restaurants', icon: UtensilsCrossed },
    ],
  },
  {
    id: 'transports', icon: Car, label: 'Transports', tone: 'blue',
    categories: [
      { id: 'assurances', label: 'Assurances', icon: Shield },
      { id: 'carburant', label: 'Carburant', icon: Fuel },
      { id: 'reparations', label: 'Réparations', icon: Wrench },
    ],
  },
  {
    id: 'loisirs', icon: PartyPopper, label: 'Loisirs & Vacances', tone: 'pink',
    categories: [
      { id: 'sorties', label: 'Bars / Sorties', icon: Wine },
      { id: 'cosmetiques', label: 'Cosmétiques', icon: Sparkles },
      { id: 'vacances', label: 'Vacances', icon: Plane },
      { id: 'sport', label: 'Sport', icon: Dumbbell },
    ],
  },
  {
    id: 'shopping', icon: ShoppingBag, label: 'Shopping', tone: 'violet',
    categories: [
      { id: 'cadeaux', label: 'Cadeaux', icon: Gift },
      { id: 'achats', label: 'Achats', icon: ShoppingBag },
    ],
  },
  {
    id: 'travail', icon: Briefcase, label: 'Travail', tone: 'amber',
    categories: [{ id: 'frais', label: 'Notes de frais', icon: Receipt }],
  },
];

export const INCOME_CATEGORIES: Category[] = [
  { id: 'salaire', label: 'Salaire', icon: Briefcase },
  { id: 'autres-revenus', label: 'Autres revenus', icon: Coins },
];

const all = new Map<string, { category: Category; tone: FamilyTone | 'income' | 'saving' }>();
for (const f of EXPENSE_FAMILIES) for (const c of f.categories) all.set(c.id, { category: c, tone: f.tone });
for (const c of INCOME_CATEGORIES) all.set(c.id, { category: c, tone: 'income' });
all.set('epargne', { category: { id: 'epargne', label: 'Épargne', icon: PiggyBank }, tone: 'saving' });

export const findCategory = (id: string) => all.get(id);

export const findFamily = (id: string): Family | undefined => EXPENSE_FAMILIES.find((f) => f.id === id);
