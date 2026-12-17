import { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Users } from 'lucide-react';
import { api } from '../services/api';

const MOBILITY_PRESETS = [
  { flag: 'NONE', label: 'Standard Adult', speed: 1.0 },
  { flag: 'HEAVY_BAGS', label: 'Heavy Luggage', speed: 0.8 },
  { flag: 'CHILD', label: 'Child', speed: 0.75 },
  { flag: 'ELDERLY', label: 'Elderly / Senior', speed: 0.6 },
  { flag: 'WHEELCHAIR_ASSIST', label: 'Wheelchair / Assist', speed: 0.45 },
];

export default function GroupTravelPage({ selectedJourneyId }) {
  const [journeys, setJourneys] = useState([]);
  const [activeId, setActiveId] = useState(selectedJourneyId || '');
  const [groupName, setGroupName] = useState('Family / Group Travellers');
  const [members, setMembers] = useState([
    { name: 'Primary Traveller', walkSpeedFactor: 1.0, luggageCount: 1, mobilityFlag: 'NONE' },
  ]);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getJourneys()
      .then((res) => {
        const list = res.journeys || [];
        setJourneys(list);
        if (!activeId && list.length > 0) {
          setActiveId(list[0]._id);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!activeId) return;
    setError('');
    setStatusMsg('');
    api
      .getGroup(activeId)
      .then((res) => {
        setGroupName(res.group.groupName);
        setMembers(res.group.members);
        setMetrics({
          slowest: res.group.computedSlowestWalkMins,
          regroup: res.group.regroupOverheadMins,
        });
      })
      .catch(() => {
        setGroupName('Travel Group');
        setMembers([
          { name: 'Traveller 1', walkSpeedFactor: 1.0, luggageCount: 1, mobilityFlag: 'NONE' },
        ]);
        setMetrics(null);
      });
  }, [activeId]);

  function addMember() {
    setMembers((prev) => [
      ...prev,
      {
        name: `Member ${prev.length + 1}`,
        walkSpeedFactor: 0.85,
        luggageCount: 1,
        mobilityFlag: 'NONE',
      },
    ]);
  }

  function removeMember(index) {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateMember(index, patch) {
    setMembers((prev) => prev.map((m, idx) => (idx === index ? { ...m, ...patch } : m)));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!activeId) return;
    setSaving(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await api.saveGroup(activeId, { groupName, members });
      setMetrics({
        slowest: res.group.computedSlowestWalkMins,
        regroup: res.group.regroupOverheadMins,
      });
      setStatusMsg('Group transfer profile saved & synchronized with MongoDB Atlas.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">
        Loading group travel profiles...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="h-6 w-6 text-purple-400" />
            Companion &amp; Group-Transfer Synchronizer (F14)
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Transfer time is governed by your slowest companion + luggage + regrouping overhead,
            not a single fast walker.
          </p>
        </div>

        <select
          value={activeId}
          onChange={(e) => setActiveId(e.target.value)}
          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
        >
          {journeys.map((j) => (
            <option key={j._id} value={j._id}>
              {j.title}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          {statusMsg}
        </div>
      )}

      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4">
            <span className="text-xs text-purple-300 uppercase font-semibold">Group Size</span>
            <p className="text-2xl font-bold text-white mt-1">{members.length} Travellers</p>
          </div>
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4">
            <span className="text-xs text-purple-300 uppercase font-semibold">
              Slowest-Member Walk
            </span>
            <p className="text-2xl font-bold text-white mt-1">{metrics.slowest} mins</p>
          </div>
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4">
            <span className="text-xs text-purple-300 uppercase font-semibold">
              Regroup Overhead
            </span>
            <p className="text-2xl font-bold text-white mt-1">+{metrics.regroup} mins</p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
              Group Name
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
          </div>
          <button
            type="button"
            onClick={addMember}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-sm text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Companion
          </button>
        </div>

        <div className="space-y-3">
          {members.map((m, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
            >
              <div className="md:col-span-3">
                <label className="block text-xs text-slate-400 mb-1">Name</label>
                <input
                  type="text"
                  value={m.name}
                  onChange={(e) => updateMember(idx, { name: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-xs text-slate-400 mb-1">Mobility Profile</label>
                <select
                  value={m.mobilityFlag}
                  onChange={(e) => {
                    const preset = MOBILITY_PRESETS.find((p) => p.flag === e.target.value);
                    updateMember(idx, {
                      mobilityFlag: e.target.value,
                      walkSpeedFactor: preset ? preset.speed : m.walkSpeedFactor,
                    });
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                >
                  {MOBILITY_PRESETS.map((p) => (
                    <option key={p.flag} value={p.flag}>
                      {p.label} ({p.speed}x)
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Speed Factor</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.4"
                  max="1.4"
                  value={m.walkSpeedFactor}
                  onChange={(e) =>
                    updateMember(idx, { walkSpeedFactor: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">Luggage Bags</label>
                <input
                  type="number"
                  min="0"
                  max="5"
                  value={m.luggageCount}
                  onChange={(e) => updateMember(idx, { luggageCount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  disabled={members.length <= 1}
                  onClick={() => removeMember(idx)}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 cursor-pointer"
                  title="Remove member"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-semibold text-sm cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Calculating & Saving...' : 'Save Group Transfer Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
