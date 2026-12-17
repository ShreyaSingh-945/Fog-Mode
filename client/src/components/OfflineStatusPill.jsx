import { Wifi, WifiOff } from 'lucide-react';
import { formatSyncedAgo } from '../services/offlineStore';

export default function OfflineStatusPill({ isOnline, deadZoneActive, syncedAt }) {
  const isCachedMode = !isOnline || deadZoneActive;
  const ago = formatSyncedAgo(syncedAt);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
        isCachedMode
          ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
          : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
      }`}
      title={
        syncedAt
          ? `Last IndexedDB contingency sync: ${new Date(syncedAt).toLocaleString()}`
          : 'Waiting for first offline bundle sync'
      }
    >
      {isCachedMode ? <WifiOff className="h-3 w-3" /> : <Wifi className="h-3 w-3" />}
      {isCachedMode ? `CACHED · Synced ${ago}` : `LIVE · Synced ${ago}`}
    </span>
  );
}
