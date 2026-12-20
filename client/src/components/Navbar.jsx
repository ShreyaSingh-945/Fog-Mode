import { NavLink } from 'react-router-dom';
import {
  Cloud,
  Compass,
  Database,
  Flame,
  PlusCircle,
  Radio,
  ShieldCheck,
  TrainFront,
  Users,
} from 'lucide-react';
import OfflineStatusPill from './OfflineStatusPill';

const navItems = [
  { to: '/', label: 'Journey Dashboard', icon: TrainFront },
  { to: '/trip/new', label: 'Plan 2-Leg Trip', icon: PlusCircle },
  { to: '/group', label: 'Group & Speed', icon: Users },
  { to: '/chaos', label: 'Chaos Simulator', icon: Flame },
];

export default function Navbar({ health, isOnline = true, offlineMeta = {} }) {
  const dbConnected = health?.database?.state === 'connected';
  const awsEnabled = Boolean(health?.awsIntegrationEnabled);
  const railwayLive =
    health?.dataMode === 'LIVE' && Boolean(health?.integrations?.railway?.liveActive);
  const rateLimit = health?.integrations?.railway?.rateLimit;

  return (
    <header className="sticky top-0 z-30 shadow-sm">
      {/* IRCTC-style Top Navy Utility Strip */}
      <div className="bg-[#071E42] text-slate-200 border-b border-[#163B70]">
        <div className="mx-auto max-w-6xl px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F37021]" />
            <span className="font-semibold tracking-wide text-white">
              FOG MODE 2.0 · NEXTGEN CONNECTION ENGINE
            </span>
            <span className="hidden sm:inline text-slate-400">|</span>
            <span
              title={
                railwayLive
                  ? `RailRadar Live active${rateLimit?.remainingMonth !== undefined && rateLimit?.remainingMonth !== null ? ` (${rateLimit.remainingMonth}/${rateLimit.limitMonth} calls left this month)` : ''}`
                  : 'Set RAILWAY_DATA_MODE=LIVE and RAILRADAR_API_KEY in server/.env for live feed'
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-semibold ${
                railwayLive
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                  : 'bg-[#F37021]/20 text-[#FFB380] border-[#F37021]/40'
              }`}
            >
              <Radio className="h-3 w-3" />
              {railwayLive ? 'LIVE RAIL FEED' : `${health?.dataMode || 'SIMULATED'} RAIL FEED`}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <OfflineStatusPill
              isOnline={isOnline}
              deadZoneActive={Boolean(offlineMeta.deadZoneActive)}
              syncedAt={offlineMeta.syncedAt}
            />
            <span
              title={
                awsEnabled
                  ? `AWS Live (${health?.aws?.region || 'ap-south-1'})`
                  : 'AWS local fallback mode (Phase 9 flags disabled)'
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${
                awsEnabled
                  ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                  : 'bg-slate-700/80 border-slate-500 text-slate-300'
              }`}
            >
              <Cloud className="h-3 w-3" />
              {awsEnabled ? 'AWS: LIVE' : 'AWS: LOCAL'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-semibold ${
                isOnline && dbConnected
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-slate-700/80 border-slate-500 text-slate-200'
              }`}
            >
              <Database className="h-3 w-3" />
              {!isOnline
                ? 'Offline Mode'
                : dbConnected
                  ? `DB: ${health.database.dbName}`
                  : 'Connecting...'}
            </span>
          </div>
        </div>
      </div>

      {/* Main White Navigation Bar */}
      <div className="bg-white border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <NavLink to="/" className="flex items-center gap-3 group">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#0B2C5F] to-[#17468F] flex items-center justify-center text-white shadow-sm group-hover:shadow transition">
              <TrainFront className="h-5 w-5 text-[#F37021]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-[#0B2C5F]">
                  FOG MODE <span className="text-[#F37021]">2.0</span>
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                <Compass className="h-3 w-3 text-[#0B2C5F]" />
                Smart Rail Connection, Delay &amp; Backup Assistant
              </p>
            </div>
          </NavLink>

          <nav className="flex items-center gap-1.5 flex-wrap">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    isActive
                      ? 'bg-[#0B2C5F] text-white shadow-sm border-b-2 border-[#F37021]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B2C5F]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
    </header>
  );
}
