import type { IconName } from '@fnb/contracts';
import {
  Ban,
  ChartColumn,
  Bell,
  ChefHat,
  Clock,
  FileText,
  Inbox,
  Landmark,
  Languages,
  LayoutDashboard,
  LayoutGrid,
  type LucideIcon,
  Mic,
  Package,
  Printer,
  Puzzle,
  QrCode,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Store,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';

/** Semantic icon names (shared with Flutter) → lucide icons. */
export const ICONS: Record<IconName, LucideIcon> = {
  'layout-dashboard': LayoutDashboard,
  'layout-grid': LayoutGrid,
  utensils: UtensilsCrossed,
  receipt: Receipt,
  'chef-hat': ChefHat,
  wallet: Wallet,
  landmark: Landmark,
  'qr-code': QrCode,
  clock: Clock,
  'bar-chart': ChartColumn,
  package: Package,
  'file-text': FileText,
  printer: Printer,
  settings: Settings,
  users: Users,
  store: Store,
  bell: Bell,
  puzzle: Puzzle,
  languages: Languages,
  shield: ShieldCheck,
  'scroll-text': ScrollText,
  mic: Mic,
  ban: Ban,
  inbox: Inbox,
};

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  const Component = ICONS[name];
  return <Component className={className} aria-hidden="true" strokeWidth={1.75} />;
}
