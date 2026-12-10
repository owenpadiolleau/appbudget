import { Bitcoin, Landmark, Leaf, PiggyBank, Shield, TrendingUp, User, Users, type LucideIcon } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  'piggy-bank': PiggyBank,
  leaf: Leaf,
  shield: Shield,
  'trending-up': TrendingUp,
  bitcoin: Bitcoin,
  users: Users,
  user: User,
};

export const accountIcon = (name: string): LucideIcon => ICONS[name] ?? Landmark;
