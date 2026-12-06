import {
  LayoutDashboard,
  BookOpen,
  FolderTree,
  Scale,
  FileSpreadsheet,
  Settings,
  Repeat,
  BookMarked,
  Plus,
  LucideIcon,
} from 'lucide-react';
import { TranslationKey } from '../locales/translations';

export type NavGroup = 'record' | 'review' | 'setup';

export interface NavItemConfig {
  path: string;
  labelKey: TranslationKey;
  bottomLabelKey?: TranslationKey;
  icon: LucideIcon;
  tourId: string;
  group: NavGroup;
}

/**
 * Core navigation routes grouped into Record, Review, and Setup. Books (the shelf where you create
 * books per business entity) is a primary item again; Recurring Entries stays a secondary link.
 */
export const NAV_ITEMS: NavItemConfig[] = [
  {
    path: '/shelf',
    labelKey: 'nav.shelf',
    bottomLabelKey: 'nav.bottom.shelf',
    icon: BookMarked,
    tourId: 'nav-shelf',
    group: 'record',
  },
  {
    path: '/journal',
    labelKey: 'nav.journal',
    bottomLabelKey: 'nav.bottom.journal',
    icon: BookOpen,
    tourId: 'nav-journal',
    group: 'record',
  },
  {
    path: '/dashboard',
    labelKey: 'nav.dashboard',
    icon: LayoutDashboard,
    tourId: 'nav-dashboard',
    group: 'review',
  },
  {
    path: '/ledger',
    labelKey: 'nav.ledger',
    bottomLabelKey: 'nav.bottom.ledger',
    icon: Scale,
    tourId: 'nav-ledger',
    group: 'review',
  },
  {
    path: '/reports',
    labelKey: 'nav.reports',
    bottomLabelKey: 'nav.bottom.reports',
    icon: FileSpreadsheet,
    tourId: 'nav-reports',
    group: 'review',
  },
  {
    path: '/accounts',
    labelKey: 'nav.accounts',
    icon: FolderTree,
    tourId: 'nav-accounts',
    group: 'setup',
  },
  {
    path: '/settings',
    labelKey: 'nav.settings',
    icon: Settings,
    tourId: 'nav-settings',
    group: 'setup',
  },
];

export const NAV_GROUP_ORDER: Array<{ id: NavGroup; labelKey: TranslationKey }> = [
  { id: 'record', labelKey: 'nav.groupRecord' },
  { id: 'review', labelKey: 'nav.groupReview' },
  { id: 'setup', labelKey: 'nav.groupSetup' },
];

export const SECONDARY_NAV_ITEMS: Array<{
  path: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
}> = [
  {
    path: '/recurring',
    labelKey: 'nav.recurring',
    icon: Repeat,
  },
];

export const BOTTOM_BAR_ACTION = {
  path: '/journal?new=1',
  labelKey: 'nav.newEntry' as TranslationKey,
  ariaLabelKey: 'nav.newEntryAria' as TranslationKey,
  icon: Plus,
};
