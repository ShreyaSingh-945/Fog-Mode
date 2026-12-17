import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Flame,
  PlusCircle,
  RefreshCw,
  Train,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import FeedTrustPanel from '../components/FeedTrustPanel';
import IntelligencePanel from '../components/IntelligencePanel';

export default function DashboardPage({ selectedJourneyId, onSelectJourney }) {
  const [journeys, setJourneys] = useState([]);
  const [trainsMap, setTrainsMap] = useState({});
  const [chaos, setChaos] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [evaluating, setEvaluating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function runEvaluation(journeyId) {
    if (!journeyId) return;
    setEvaluating(true);
    try {
      const res = await api.evaluateJourney(journeyId);
      setEvaluation(res.evaluation);
    } catch (err) {
      setError(err.message);
    } finally {
      setEvaluating(false);
    }
  }

  async function loadDashboardData() {
    setLoading(true);
    setError('');
    try {
      const [jRes, tRes, cRes] = await Promise.all([
        api.getJourneys(),
        api.getTrains(),
        api.getChaosState(),
      ]);

      const list = jRes.journeys || [];
      setJourneys(list);
      const targetId =
        selectedJourneyId && list.some((j) => j._id === selectedJourneyId)
          ? selectedJourneyId
          : list[0]?._id || '';
      if (targetId) {
        onSelectJourney(targetId);
        await runEvaluation(targetId);
      }

      const map = {};
      for (const tr of tRes.trains || []) {
        map[tr.trainNumber] = tr;
      }
      setTrainsMap(map);
      setChaos(cRes.chaosState || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboardData();
  }, []);

  const activeJourney = journeys.find((j) => j._id === selectedJourneyId) || journeys[0] || null;
  const train1 = activeJourney ? trainsMap[activeJourney.leg1.trainNumber] : null;
  const train2 = activeJourney ? trainsMap[activeJourney.leg2.trainNumber] : null;

  const leg1AlightStop = train1?.stops?.find(
    (s) => s.stationCode === activeJourney?.leg1?.alightingStation
  );
  const leg2BoardStop = train2?.stops?.find(
    (s) => s.stationCode === activeJourney?.leg2?.boardingStation
  );

  const chaosActive =
    chaos &&
    (chaos.fogLevel !== 'NONE' ||
      chaos.leg1ExtraDelayMins > 0 ||
      chaos.corridorDisruption ||
      chaos.injectGhostUpdate ||
      chaos.forcePlatformSwitch ||
      chaos.crowdMultiplier > 1 ||
      chaos.deadZoneActive);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">
        Loading journeys, simulated timetables, and MongoDB Atlas state...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-red-200 space-y-3">
        <p className="font-semibold">Unable to load Dashboard</p>
        <p className="text-sm">{error}</p>
        <button
          onClick={loadDashboardData}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!activeJourney) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center space-y-4">
        <Train className="h-10 w-10 text-blue-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">No Saved Journeys Yet</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Create a 2-leg train trip to start monitoring transfer risk, platform volatility, and
          fallback alternatives.
        </p>
        <Link
          to="/trip/new"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
        >
          <PlusCircle className="h-4 w-4" />
          Create First Trip
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Selector & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Journey Command Center</h1>
          <p className="text-sm text-slate-400">
            Select a 2-leg journey stored in MongoDB Atlas to inspect connection legs &amp;
            simulation conditions.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <select
            value={activeJourney._id}
            onChange={(e) => {
              onSelectJourney(e.target.value);
              runEvaluation(e.target.value);
            }}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
          >
            {journeys.map((j) => (
              <option key={j._id} value={j._id}>
                {j.title}
              </option>
            ))}
          </select>

          <button
            onClick={loadDashboardData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-sm text-slate-200 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>

          <Link
            to="/trip/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-sm font-semibold text-white"
          >
            <PlusCircle className="h-4 w-4" />
            New Trip
          </Link>
        </div>
      </div>

      {/* Active Chaos Banner */}
      {chaosActive && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-amber-200 text-sm">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
            <div>
              <span className="font-semibold">Chaos Simulation Active:</span> Fog={chaos.fogLevel},
              Extra Delay=+{chaos.leg1ExtraDelayMins}m, Crowd={chaos.crowdMultiplier}x
              {chaos.injectGhostUpdate ? ', Ghost Update ON' : ''}
              {chaos.forcePlatformSwitch ? ', Platform Flip ON' : ''}
              {chaos.corridorDisruption ? ', Corridor Disruption ON' : ''}
              {chaos.deadZoneActive ? ', Dead-Zone ON' : ''}
            </div>
          </div>
          <Link
            to="/chaos"
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40"
          >
            Manage Chaos Panel
          </Link>
        </div>
      )}

      {/* 2-Leg Journey Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
              Leg 1 · Incoming Train
            </span>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
              Coach {activeJourney.leg1.coach} · {activeJourney.leg1.ticketClass}
            </span>
          </div>
          <h3 className="text-lg font-bold text-white">
            {activeJourney.leg1.trainNumber} · {train1?.name || 'Train'}
          </h3>
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <span className="font-semibold">{activeJourney.leg1.boardingStation}</span>
            <ArrowRight className="h-4 w-4 text-slate-500" />
            <span className="font-semibold text-blue-300">
              {activeJourney.leg1.alightingStation}
            </span>
          </div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Scheduled Arrival at {activeJourney.leg1.alightingStation}:{' '}
            <strong className="text-slate-200">{leg1AlightStop?.scheduledArr || '—'}</strong> (PF{' '}
            {leg1AlightStop?.defaultPlatform || '—'})
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Leg 2 · Connecting Train
            </span>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 capitalize">
              {activeJourney.consequenceType.replace('_', ' ')}
            </span>
          </div>
          <h3 className="text-lg font-bold text-white">
            {activeJourney.leg2.trainNumber} · {train2?.name || 'Train'}
          </h3>
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <span className="font-semibold text-emerald-300">
              {activeJourney.leg2.boardingStation}
            </span>
            <ArrowRight className="h-4 w-4 text-slate-500" />
            <span className="font-semibold">{activeJourney.leg2.destinationStation}</span>
          </div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            Scheduled Departure from {activeJourney.leg2.boardingStation}:{' '}
            <strong className="text-slate-200">{leg2BoardStop?.scheduledDep || '—'}</strong> (PF{' '}
            {leg2BoardStop?.defaultPlatform || '—'})
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-purple-400">
              Group &amp; Quick Controls
            </span>
            <Users className="h-4 w-4 text-purple-400" />
          </div>
          {activeJourney.groupProfileId ? (
            <>
              <h3 className="text-lg font-bold text-white">
                {activeJourney.groupProfileId.groupName}
              </h3>
              <p className="text-sm text-slate-300">
                Members: <strong>{activeJourney.groupProfileId.members?.length || 1}</strong> ·
                Slowest Walk:{' '}
                <strong className="text-purple-300">
                  {activeJourney.groupProfileId.computedSlowestWalkMins} min
                </strong>{' '}
                (+{activeJourney.groupProfileId.regroupOverheadMins}m regroup)
              </p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-bold text-white">Solo Traveller</h3>
              <p className="text-sm text-slate-400">
                No companion group attached yet. Configure group speeds if travelling with family.
              </p>
            </>
          )}
          <div className="flex gap-2 pt-1">
            <Link
              to="/group"
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-200 border border-purple-500/30"
            >
              Configure Group
            </Link>
            <Link
              to="/chaos"
              className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Chaos Panel
            </Link>
          </div>
        </div>
      </div>

      {/* Phase 5: Journey Intelligence Engine (F1, F2, F3, F6, F7, F14 + Slack & Risk) */}
      <IntelligencePanel
        evaluation={evaluation}
        evaluating={evaluating}
        onReEvaluate={() => runEvaluation(activeJourney._id)}
      />

      {/* Phase 4: Feed Trust & Ghost-Update Detector (F5) */}
      <FeedTrustPanel
        trainNumber={activeJourney.leg1.trainNumber}
        label="Leg 1"
        onUpdated={() => runEvaluation(activeJourney._id)}
      />

      {/* Phase Readiness Note */}
      <div className="rounded-2xl border border-blue-500/25 bg-blue-500/5 p-5 text-sm text-slate-300">
        <p className="font-semibold text-blue-300 mb-1">
          Phase 3 Shell Active — Live Database Connected
        </p>
        <p className="text-slate-400">
          Your trips, group transfer profiles, and chaos flags above are persisted in{' '}
          <strong className="text-slate-200">MongoDB Atlas</strong>. In Phases 4–7, the Feed Trust
          Detector (F5), Journey Intelligence Engine (F1–F3, F6–F7, F9–F15), Hysteresis Alerts (F4 +
          AWS SNS), and Panic-Adaptive UI will plug directly into this Command Center.
        </p>
      </div>
    </div>
  );
}
