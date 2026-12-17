import { useEffect, useState } from 'react';
import { Flame, RotateCcw, Save, Zap } from 'lucide-react';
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
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">
        Loading Chaos Control Panel...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Flame className="h-6 w-6 text-amber-400" />
            Judge &amp; Admin Chaos Control Panel
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Controlled simulation switches for fog delays, ghost feeds, platform volatility,
            FOB bottlenecks, and dead zones.
          </p>
        </div>
        <button
          onClick={handleReset}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-sm text-slate-200 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          Reset All
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Quick Presets */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-400">
          <Zap className="h-4 w-4 text-amber-400" />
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
                  leg1ExtraDelayMins: 28,
                  corridorDisruption: true,
                },
                'Applied: Dense Fog +28m Delay & Corridor Disruption'
              )
            }
            className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-semibold cursor-pointer"
          >
            Dense Fog (+28m + Corridor)
          </button>
          <button
            type="button"
            onClick={() =>
              applyChaos(
                { ...state, injectGhostUpdate: true },
                'Applied: Ghost Update Injection Enabled (F5)'
              )
            }
            className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-200 text-xs font-semibold cursor-pointer"
          >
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
            className="px-3.5 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-xs font-semibold cursor-pointer"
          >
            FOB Surge + Platform Switch
          </button>
        </div>
      </div>

      {/* Detailed Controls */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
              Fog Severity
            </label>
            <select
              value={state.fogLevel}
              onChange={(e) => setState({ ...state, fogLevel: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            >
              <option value="NONE">NONE (Clear Visibility)</option>
              <option value="MODERATE">MODERATE (Reduced Recovery)</option>
              <option value="DENSE">DENSE (Heavy Fog Corridor)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
              Leg 1 Simulated Extra Delay: {state.leg1ExtraDelayMins} mins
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
              className="w-full accent-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
              Station FOB Crowd Multiplier (F6): {state.crowdMultiplier}x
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
              className="w-full accent-purple-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
              Data Staleness Override: {state.staleMinutesOverride} mins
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
              className="w-full accent-amber-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {[
            { key: 'corridorDisruption', label: 'Corridor Domino Disruption (F1)' },
            { key: 'injectGhostUpdate', label: 'Inject Impossible Ghost Update (F5)' },
            { key: 'forcePlatformSwitch', label: 'Force Last-Minute Platform Switch (F3)' },
            { key: 'deadZoneActive', label: 'Simulate Cellular Dead-Zone (F8)' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 cursor-pointer"
            >
              <span className="text-sm text-slate-200">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(state[item.key])}
                onChange={(e) => setState({ ...state, [item.key]: e.target.checked })}
                className="h-4 w-4 accent-blue-500"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => applyChaos(state, 'Chaos flags saved to MongoDB Atlas')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-sm cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Applying...' : 'Apply Chaos Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
