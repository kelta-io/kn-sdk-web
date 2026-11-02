import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Bold,
  Box,
  Building,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleAlert,
  Clock,
  Copy,
  Database,
  Ellipsis,
  ExternalLink,
  File,
  Folder,
  Globe,
  House,
  Info,
  Italic,
  KeyRound,
  Layers,
  LayoutGrid,
  Link,
  List,
  ListOrdered,
  LoaderCircle,
  Lock,
  LogOut,
  type LucideIcon,
  Mail,
  MapPin,
  Menu,
  Monitor,
  Moon,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Square,
  Star,
  Sun,
  Table,
  Trash,
  TriangleAlert,
  Underline,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn.ts';

/**
 * The catalog's icon set (spec p1/11 → `ui-routes` `icon`): names are data in route and category
 * rows, so an unknown name renders the default icon, never nothing.
 */
const ICONS: Readonly<Record<string, LucideIcon>> = {
  'arrow-down': ArrowDown,
  'arrow-left': ArrowLeft,
  'arrow-up': ArrowUp,
  'arrow-up-down': ArrowUpDown,
  bold: Bold,
  box: Box,
  building: Building,
  calendar: Calendar,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  circle: Circle,
  'circle-alert': CircleAlert,
  clock: Clock,
  copy: Copy,
  database: Database,
  ellipsis: Ellipsis,
  'external-link': ExternalLink,
  file: File,
  folder: Folder,
  globe: Globe,
  home: House,
  info: Info,
  italic: Italic,
  key: KeyRound,
  layers: Layers,
  'layout-grid': LayoutGrid,
  link: Link,
  list: List,
  'list-ordered': ListOrdered,
  loader: LoaderCircle,
  lock: Lock,
  'log-out': LogOut,
  mail: Mail,
  'map-pin': MapPin,
  menu: Menu,
  monitor: Monitor,
  moon: Moon,
  pencil: Pencil,
  pin: Pin,
  plus: Plus,
  refresh: RefreshCw,
  search: Search,
  settings: Settings,
  shield: Shield,
  square: Square,
  star: Star,
  sun: Sun,
  table: Table,
  trash: Trash,
  'triangle-alert': TriangleAlert,
  underline: Underline,
  user: User,
  users: Users,
  wrench: Wrench,
  x: X,
};

export const DEFAULT_ICON = 'square';
export const ICON_NAMES: readonly string[] = Object.keys(ICONS).sort();

export function hasIcon(name: string): boolean {
  return Object.hasOwn(ICONS, name);
}

export interface IconProps {
  /** A name of the set; an unknown name renders the default icon. */
  readonly name: string | null | undefined;
  /** An accessible name; without one the icon is decorative (`aria-hidden`). */
  readonly label?: string;
  readonly className?: string;
  readonly testId?: string | undefined;
}

/** Keyboard: not focusable. ARIA: `aria-hidden` without `label`, else `role="img"` with it. */
export function Icon({ name, label, className, testId }: IconProps): ReactNode {
  const Component = (name !== null && name !== undefined && ICONS[name]) || ICONS[DEFAULT_ICON] || Square;
  return (
    <Component
      data-testid={testId}
      className={cn('size-4 shrink-0', className)}
      {...(label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
    />
  );
}
