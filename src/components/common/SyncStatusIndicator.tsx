import React from 'react';
import { Cloud, CloudOff, HardDrive, Loader2, WifiOff } from 'lucide-react';
import { useBooksData, type SyncStatus } from '../../hooks/useBooksData';
import { useLanguage } from '../../context/LanguageContext';

function formatSyncedAt(iso: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

const STATUS_META: Record<
  SyncStatus,
  { labelKey: string; fallback: string; className: string; Icon: React.ElementType }
> = {
  demo: {
    labelKey: 'sync.demoDeviceOnly',
    fallback: 'Demo (this device only)',
    className: 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/40',
    Icon: HardDrive,
  },
  offline: {
    labelKey: 'sync.offline',
    fallback: 'Offline — changes queue locally',
    className: 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/40',
    Icon: WifiOff,
  },
  syncing: {
    labelKey: 'sync.syncing',
    fallback: 'Syncing…',
    className: 'bg-sky-500/15 text-sky-800 dark:text-sky-200 border border-sky-500/40',
    Icon: Loader2,
  },
  synced: {
    labelKey: 'sync.cloudSynced',
    fallback: 'Synced to cloud',
    className: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40',
    Icon: Cloud,
  },
  local: {
    labelKey: 'sync.localDeviceOnly',
    fallback: 'On-device only',
    className: 'neo-inset text-slate-600 dark:text-slate-300',
    Icon: CloudOff,
  },
};

interface Props {
  /** When true, always visible (e.g. mobile). Default: hide on small screens except demo/offline/syncing */
  alwaysShow?: boolean;
  className?: string;
}

export const SyncStatusIndicator: React.FC<Props> = ({ alwaysShow = false, className = '' }) => {
  const { syncStatus, lastSyncedAt } = useBooksData();
  const { t } = useLanguage();
  const meta = STATUS_META[syncStatus];
  const Icon = meta.Icon;

  let label: string;
  try {
    label = t(meta.labelKey as any) || meta.fallback;
  } catch {
    label = meta.fallback;
  }

  const time = syncStatus === 'synced' ? formatSyncedAt(lastSyncedAt) : '';
  const title =
    syncStatus === 'synced' && time
      ? `${label} · ${time}`
      : label;

  const visibility =
    alwaysShow || syncStatus === 'demo' || syncStatus === 'offline' || syncStatus === 'syncing'
      ? 'inline-flex'
      : 'hidden md:inline-flex';

  return (
    <span
      role="status"
      aria-live="polite"
      title={title}
      className={`${visibility} items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap ${meta.className} ${className}`}
    >
      <Icon
        className={`w-3.5 h-3.5 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
      />
      <span>
        {label}
        {time ? <span className="opacity-70"> · {time}</span> : null}
      </span>
    </span>
  );
};
