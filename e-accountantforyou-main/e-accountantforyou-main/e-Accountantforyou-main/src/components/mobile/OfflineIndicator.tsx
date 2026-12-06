import React, { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [simulatedOffline, setSimulatedOffline] = useState(false);

  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; enabled?: boolean } | null;
      if (data?.type === 'E_ACCOUNTANT_SET_OFFLINE_SIM') {
        setSimulatedOffline(Boolean(data.enabled));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  if (isOnline && !simulatedOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 left-4 z-toast neo-card px-3.5 py-2 border border-amber-500/50 flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {simulatedOffline && isOnline
          ? 'Offline Preview — On-device vault ready'
          : 'Offline Mode — On-device vault active'}
      </span>
    </div>
  );
};
