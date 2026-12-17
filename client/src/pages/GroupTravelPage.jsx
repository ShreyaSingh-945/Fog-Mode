import { useEffect, useState } from 'react';
import { Footprints, Gauge, Luggage, Plus, Save, Trash2, User, Users } from 'lucide-react';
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
      setStatusMsg('Group transfer profile saved & synchronized.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        Loading group travel profiles...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-[#0B2C5F] to-[#17468F] text-white p-5 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            <Users className="h-6 w-6 text-[#F37021]" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold">
              Companion &amp; Group-Transfer Synchronizer (F14)
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-1">
              Transfer time is governed by your slowest companion + luggage + regrouping overhead.
            </p>
          </div>
        </div>

        <select
          value={activeId}
          onChange={(e) => setActiveId(e.target.value)}
          className="rounded-lg border border-white/25 bg-white text-[#0B2C5F] font-semibold px-3 py-2 text-sm"
        >
          {journeys.map((j) => (
            <option key={j._id} value={j._id}>
              {j.title}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 font-medium">
          {statusMsg}
        </div>
      )}

      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm border-t-4 border-t-[#0B2C5F] flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 uppercase font-bold">Group Size</span>
              <p className="text-2xl font-extrabold text-[#0B2C5F] mt-1">{members.length} Travellers</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 flex items-center justify-center text-[#0B2C5F]">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm border-t-4 border-t-[#F37021] flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 uppercase font-bold">Slowest-Member Walk</span>
              <p className="text-2xl font-extrabold text-[#F37021] mt-1 font-rail">{metrics.slowest} mins</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-orange-50 flex items-center justify-center text-[#F37021]">
              <Footprints className="h-5 w-5" />
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm border-t-4 border-t-purple-600 flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 uppercase font-bold">Regroup Overhead</span>
              <p className="text-2xl font-extrabold text-purple-800 mt-1 font-rail">+{metrics.regroup} mins</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-700">
              <Gauge className="h-5 w-5" />
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex-1 min-w-[220px]">
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 mb-1.5">
              <Users className="h-3.5 w-3.5 text-[#0B2C5F]" />
              Group Name
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={addMember}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Companion
          </button>
        </div>

        <div className="space-y-3">
          {members.map((m, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end rounded-xl border border-slate-200 bg-[#F9FBFE] p-3.5"
            >
              <div className="md:col-span-3">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                  <User className="h-3 w-3 text-[#0B2C5F]" /> Name
                </label>
                <input
                  type="text"
                  value={m.name}
                  onChange={(e) => updateMember(idx, { name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                />
              </div>

              <div className="md:col-span-4">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                  <Footprints className="h-3 w-3 text-[#F37021]" /> Mobility Profile
                </label>
                <select
                  value={m.mobilityFlag}
                  onChange={(e) => {
                    const preset = MOBILITY_PRESETS.find((p) => p.flag === e.target.value);
                    updateMember(idx, {
                      mobilityFlag: e.target.value,
                      walkSpeedFactor: preset ? preset.speed : m.walkSpeedFactor,
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
                >
                  {MOBILITY_PRESETS.map((p) => (
                    <option key={p.flag} value={p.flag}>
                      {p.label} ({p.speed}x)
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                  <Gauge className="h-3 w-3 text-[#0B2C5F]" /> Speed
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.4"
                  max="1.4"
                  value={m.walkSpeedFactor}
                  onChange={(e) =>
                    updateMember(idx, { walkSpeedFactor: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 font-rail"
                />
              </div>

              <div className="md:col-span-2">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                  <Luggage className="h-3 w-3 text-purple-700" /> Bags
                </label>
                <input
                  type="number"
                  min="0"
                  max="5"
                  value={m.luggageCount}
                  onChange={(e) => updateMember(idx, { luggageCount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 font-rail"
                />
              </div>

              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  disabled={members.length <= 1}
                  onClick={() => removeMember(idx)}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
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
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F37021] hover:bg-[#DF6116] disabled:opacity-50 text-white font-bold text-sm cursor-pointer shadow-sm"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Calculating & Saving...' : 'Save Group Transfer Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
