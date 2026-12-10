import {
  Banknote, Briefcase, Bus, Car, Coins, Dumbbell, Fuel, Gift, HandCoins, HeartPulse, Home, Landmark, MoreHorizontal,
  PartyPopper, PawPrint, PiggyBank, Plane, Receipt, Shield, ShoppingBag, ShoppingCart, Sparkles, Tv, Undo2,
  UtensilsCrossed, Wifi, Wine, Wrench, Zap, type LucideIcon,
} from 'lucide-react';
import { REFUND_CATEGORY, type CategoryFamily } from '../lib/finance';

export interface Category {
  id: string;
  label: string;
  icon: LucideIcon;
}

/** Teinte de la famille : clé d'une couleur du design system (voir index.css). */
export type FamilyTone = 'orange' | 'amber' | 'blue' | 'pink' | 'violet' | 'teal' | 'red' | 'brown' | 'slate';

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
      { id: 'internet', label: 'Internet & mobile', icon: Wifi },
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
      { id: 'transports', label: 'Transports & parking', icon: Bus },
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
      { id: 'abonnements', label: 'Abonnements', icon: Tv },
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
    id: 'sante', icon: HeartPulse, label: 'Santé', tone: 'red',
    categories: [{ id: 'sante', label: 'Santé', icon: HeartPulse }],
  },
  {
    id: 'animaux', icon: PawPrint, label: 'Animaux', tone: 'brown',
    categories: [{ id: 'animaux', label: 'Animaux', icon: PawPrint }],
  },
  {
    id: 'travail', icon: Briefcase, label: 'Travail', tone: 'amber',
    categories: [{ id: 'frais', label: 'Notes de frais', icon: Receipt }],
  },
  {
    id: 'divers', icon: MoreHorizontal, label: 'Divers', tone: 'slate',
    categories: [
      { id: 'especes', label: 'Retrait d’espèces', icon: Banknote },
      { id: 'frais-bancaires', label: 'Frais bancaires', icon: Landmark },
      { id: 'autres', label: 'Autres dépenses', icon: MoreHorizontal },
    ],
  },
];

export const INCOME_CATEGORIES: Category[] = [
  { id: 'salaire', label: 'Salaire', icon: Briefcase },
  { id: 'aides', label: 'Aides & allocations', icon: HandCoins },
  { id: 'autres-revenus', label: 'Autres revenus', icon: Coins },
  { id: REFUND_CATEGORY, label: 'Remboursement', icon: Undo2 },
];

type Tone = FamilyTone | 'income' | 'saving';
const all = new Map<string, { category: Category; tone: Tone; familyId?: string }>();
for (const f of EXPENSE_FAMILIES) for (const c of f.categories) all.set(c.id, { category: c, tone: f.tone, familyId: f.id });
for (const c of INCOME_CATEGORIES) all.set(c.id, { category: c, tone: 'income' });
all.set('epargne', { category: { id: 'epargne', label: 'Épargne', icon: PiggyBank }, tone: 'saving' });

export const findCategory = (id: string) => all.get(id);

export const findFamily = (id: string): Family | undefined => EXPENSE_FAMILIES.find((f) => f.id === id);
