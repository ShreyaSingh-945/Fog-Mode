import { useEffect, useState } from 'react';
import {
  Clock,
  CloudFog,
  Flame,
  Gauge,
  GitBranch,
  RadioTower,
  RotateCcw,
  Save,
  ShieldAlert,
  Shuffle,
  Users,
  Zap,
} from 'lucide-react';
import { api } from '../services/api';

const DEFAULT_CHAOS = {
  fogLevel: 'NONE',
  leg1ExtraDelayMins: 0,
  corridorDisruption: false,
  injectGhostUpdate: false,
  forcePlatformSwitch: false,
  crowdMultiplier: 1.0,
  deadZoneActive: false,
  staleMinutesOverride: 0,
};

export default function ChaosPanelPage() {
  const [state, setState] = useState(DEFAULT_CHAOS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getChaosState()
      .then((res) => {
        if (res.chaosState) setState(res.chaosState);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function applyChaos(nextPayload, label = 'Chaos settings updated') {
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.triggerChaos(nextPayload);
      setState(res.chaosState);
      setFeedback(label);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.resetChaos();
      setState(res.chaosState);
      setFeedback('Reset to clean baseline (no fog/chaos)');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        Loading Chaos Control Panel...
      </div>
    );
  }

  const toggleSwitches = [
    { key: 'corridorDisruption', label: 'Corridor Domino Disruption (F1)', icon: GitBranch },
    { key: 'injectGhostUpdate', label: 'Inject Impossible Ghost Update (F5)', icon: ShieldAlert },
    { key: 'forcePlatformSwitch', label: 'Force Last-Minute Platform Switch (F3)', icon: Shuffle },
    { key: 'deadZoneActive', label: 'Simulate Cellular Dead-Zone (F8)', icon: RadioTower },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-[#0B2C5F] to-[#17468F] text-white p-5 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            <Flame className="h-6 w-6 text-[#F37021]" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold">
              Judge &amp; Admin Chaos Control Panel
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-1">
              Controlled simulation switches for fog delays, ghost feeds, platform volatility, FOB
              bottlenecks, and cellular dead zones.
            </p>
          </div>
        </div>
        <button
          onClick={handleReset}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-sm font-semibold text-white cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          Reset All
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 font-medium">
          {feedback}
        </div>
      )}

      {/* Quick Presets */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-[#0B2C5F]">
          <Zap className="h-4 w-4 text-[#F37021]" />
          One-Click Demo Scenarios
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() =>
              applyChaos(
                {
                  ...DEFAULT_CHAOS,
                  fogLevel: 'DENSE',
                  leg1ExtraDelayMins: 35,
                  corridorDisruption: true,
                },
                'Applied: Dense Fog +35m Delay & Corridor Disruption (triggers SPRINT mode)'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F37021] hover:bg-[#DF6116] text-white text-xs font-bold cursor-pointer"
          >
            <CloudFog className="h-3.5 w-3.5" />
            Dense Fog (+35m + Corridor · SPRINT)
          </button>
          <button
            type="button"
            onClick={() =>
              applyChaos(
                { ...state, injectGhostUpdate: true },
                'Applied: Ghost Update Injection Enabled (F5)'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold cursor-pointer"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Ghost Feed Attack
          </button>
          <button
            type="button"
            onClick={() =>
              applyChaos(
                { ...state, forcePlatformSwitch: true, crowdMultiplier: 1.9 },
                'Applied: Peak Crowd 1.9x + Platform Switch'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 text-xs font-bold cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" />
            FOB Surge + Platform Switch
          </button>
          <button
            type="button"
            onClick={() =>
              applyChaos(
                { ...state, deadZoneActive: true },
                'Applied: Cellular Dead-Zone Blackout (F8 CACHED Mode)'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer"
          >
            <RadioTower className="h-3.5 w-3.5" />
            Simulate Dead-Zone (F8)
          </button>
        </div>
      </div>

      {/* Detailed Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 mb-1.5">
              <CloudFog className="h-3.5 w-3.5 text-[#0B2C5F]" />
              Fog Severity
            </label>
            <select
              value={state.fogLevel}
              onChange={(e) => setState({ ...state, fogLevel: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 font-medium"
            >
              <option value="NONE">NONE (Clear Visibility)</option>
              <option value="MODERATE">MODERATE (Reduced Recovery)</option>
              <option value="DENSE">DENSE (Heavy Fog Corridor)</option>
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 mb-1.5">
              <Clock className="h-3.5 w-3.5 text-[#F37021]" />
              Leg 1 Simulated Extra Delay: <span className="font-rail">{state.leg1ExtraDelayMins}m</span>
            </label>
            <input
              type="range"
              min="0"
              max="120"
              step="5"
              value={state.leg1ExtraDelayMins}
              onChange={(e) =>
                setState({ ...state, leg1ExtraDelayMins: Number(e.target.value) })
              }
              className="w-full accent-[#0B2C5F]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 mb-1.5">
              <Gauge className="h-3.5 w-3.5 text-[#F37021]" />
              Station FOB Crowd Multiplier (F6): <span className="font-rail">{state.crowdMultiplier}x</span>
            </label>
            <input
              type="range"
              min="1.0"
              max="2.5"
              step="0.1"
              value={state.crowdMultiplier}
              onChange={(e) =>
                setState({ ...state, crowdMultiplier: Number(e.target.value) })
              }
              className="w-full accent-[#F37021]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 mb-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Data Staleness Override: <span className="font-rail">{state.staleMinutesOverride}m</span>
            </label>
            <input
              type="range"
              min="0"
              max="60"
              step="5"
              value={state.staleMinutesOverride}
              onChange={(e) =>
                setState({ ...state, staleMinutesOverride: Number(e.target.value) })
              }
              className="w-full accent-amber-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {toggleSwitches.map(({ key, label, icon: Icon }) => (
            <label
              key={key}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F9FBFE] px-4 py-3 cursor-pointer hover:border-[#0B2C5F]/40"
            >
              <span className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <Icon className="h-4 w-4 text-[#0B2C5F]" />
                {label}
              </span>
              <input
                type="checkbox"
                checked={Boolean(state[key])}
                onChange={(e) => setState({ ...state, [key]: e.target.checked })}
                className="h-4 w-4 accent-[#0B2C5F]"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => applyChaos(state, 'Chaos flags saved to MongoDB')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] disabled:opacity-50 text-white font-bold text-sm cursor-pointer shadow-sm"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Applying...' : 'Apply Chaos Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
