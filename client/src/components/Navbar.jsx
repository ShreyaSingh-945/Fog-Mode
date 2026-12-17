import { NavLink } from 'react-router-dom';
import { TrainFront, PlusCircle, Users, Flame, Radio } from 'lucide-react';

const navItems = [
  { to: '/', label: 'Dashboard', icon: TrainFront },
  { to: '/trip/new', label: 'New Trip', icon: PlusCircle },
  { to: '/group', label: 'Group Travel', icon: Users },
  { to: '/chaos', label: 'Chaos Panel', icon: Flame },
];

export default function Navbar({ health }) {
  const dbConnected = health?.database?.state === 'connected';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
            <TrainFront className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-white tracking-tight">FOG MODE 2.0</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {health?.dataMode || 'SIMULATED'} DATA
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Connection-Aware Railway Decision Assistant
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1.5 flex-wrap">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              dbConnected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            {dbConnected ? `Atlas: ${health.database.dbName}` : 'Backend / DB Offline'}
          </span>
        </div>
      </div>
    </header>
  );
}
