import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudFog,
  Flame,
  Footprints,
  MapPin,
  PlusCircle,
  Radio,
  RefreshCw,
  Route,
  SlidersHorizontal,
  Thermometer,
  Ticket,
  Train,
  TrainFront,
  Trash2,
  UserCheck,
  Users,
  Wind,
} from 'lucide-react';
import { api } from '../services/api';
import {
  loadDashboardSnapshot,
  loadOfflineBundle,
  saveDashboardSnapshot,
  saveOfflineBundle,
} from '../services/offlineStore';
import FeedTrustPanel from '../components/FeedTrustPanel';
import IntelligencePanel from '../components/IntelligencePanel';
import AlternativeOptionsList from '../components/AlternativeOptionsList';
import EscapeHatchDrawer from '../components/EscapeHatchDrawer';
import RegretUrgencyMeter from '../components/RegretUrgencyMeter';
import CommitmentCountdownTimer from '../components/CommitmentCountdownTimer';
import AlertBanner from '../components/AlertBanner';
import AlertHistoryDrawer from '../components/AlertHistoryDrawer';
import AdaptiveJourneyShell from '../components/AdaptiveJourneyShell';
import OfflinePlanView from '../components/OfflinePlanView';

export default function DashboardPage({
  health,
  healthReady = true,
  selectedJourneyId,
  onSelectJourney,
  isOnline = true,
  onOfflineMetaChange,
}) {
  const [journeys, setJourneys] = useState([]);
  const [trainsMap, setTrainsMap] = useState({});
  const [chaos, setChaos] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [offlineBundle, setOfflineBundle] = useState(null);
  const [alertDrawerOpen, setAlertDrawerOpen] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [syncingBundle, setSyncingBundle] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [liveSyncNotice, setLiveSyncNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function syncBundleForJourney(journeyId) {
    if (!journeyId || !navigator.onLine) return;
    setSyncingBundle(true);
    try {
      const res = await api.getOfflineBundle(journeyId);
      if (res.bundle) {
        setOfflineBundle(res.bundle);
        await saveOfflineBundle(journeyId, res.bundle);
        if (onOfflineMetaChange) {
          onOfflineMetaChange({
            syncedAt: res.bundle.syncedAt,
            deadZoneActive: Boolean(res.bundle.deadZonePreAlert?.simulatedBlackoutOn),
          });
        }
      }
    } catch {
      // Fallback safely to existing IndexedDB cache
    } finally {
      setSyncingBundle(false);
    }
  }

  async function runEvaluation(journeyId) {
    if (!journeyId) return;
    if (!navigator.onLine) {
      const cached = await loadOfflineBundle(journeyId);
      if (cached) {
        setOfflineBundle(cached);
        setEvaluation(cached.evaluation);
      }
      return;
    }

    setEvaluating(true);
    try {
      const res = await api.evaluateJourney(journeyId);
      setEvaluation(res.evaluation);
      await syncBundleForJourney(journeyId);
    } catch (err) {
      const cached = await loadOfflineBundle(journeyId);
      if (cached?.evaluation) {
        setOfflineBundle(cached);
        setEvaluation(cached.evaluation);
      } else {
        setError(err.message);
      }
    } finally {
      setEvaluating(false);
    }
  }

  async function loadFromIndexedDbFallback(preferredId = '') {
    const [snapshot, cachedBundle] = await Promise.all([
      loadDashboardSnapshot(),
      loadOfflineBundle(preferredId),
    ]);

    if (snapshot?.journeys?.length) {
      setJourneys(snapshot.journeys);
      setTrainsMap(snapshot.trainsMap || {});
      setChaos(snapshot.chaos || null);
      const targetId =
        preferredId && snapshot.journeys.some((j) => j._id === preferredId)
          ? preferredId
          : snapshot.journeys[0]._id;
      onSelectJourney(targetId);
    } else if (cachedBundle?.journey) {
      setJourneys([cachedBundle.journey]);
      onSelectJourney(cachedBundle.journey._id);
    }

    if (cachedBundle) {
      setOfflineBundle(cachedBundle);
      setEvaluation(cachedBundle.evaluation || null);
      if (onOfflineMetaChange) {
        onOfflineMetaChange({
          syncedAt: cachedBundle.syncedAt,
          deadZoneActive: Boolean(cachedBundle.deadZonePreAlert?.simulatedBlackoutOn),
        });
      }
      return true;
    }
    return false;
  }

  async function loadDashboardData() {
    setLoading(true);
    setError('');

    if (!navigator.onLine) {
      const restored = await loadFromIndexedDbFallback(selectedJourneyId);
      if (!restored) {
        setError('Offline and no cached contingency bundle found yet in IndexedDB.');
      }
      setLoading(false);
      return;
    }

    try {
      const liveOnly = health?.dataMode === 'LIVE';
      const [jRes, tRes, cRes] = await Promise.all([
        api.getJourneys({ liveOnly }),
        api.getTrains({ liveOnly }),
        api.getChaosState(),
      ]);

      const list = jRes.journeys || [];
      setJourneys(list);

      const map = {};
      for (const tr of tRes.trains || []) {
        map[tr.trainNumber] = tr;
      }
      setTrainsMap(map);
      setChaos(cRes.chaosState || null);

      await saveDashboardSnapshot({
        journeys: list,
        trainsMap: map,
        chaos: cRes.chaosState || null,
      });

      const targetId =
        selectedJourneyId && list.some((j) => j._id === selectedJourneyId)
          ? selectedJourneyId
          : list[0]?._id || '';

      if (targetId) {
        onSelectJourney(targetId);
        await runEvaluation(targetId);
      } else {
        onSelectJourney('');
        setEvaluation(null);
      }
    } catch (err) {
      const restored = await loadFromIndexedDbFallback(selectedJourneyId);
      if (!restored) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isOnline && !healthReady) return;
    loadDashboardData();
  }, [isOnline, healthReady, health?.dataMode]);

  useEffect(() => {
    if (!isOnline || chaos?.deadZoneActive) return undefined;
    const interval = setInterval(() => {
      if (selectedJourneyId && navigator.onLine) {
        api
          .getChaosState()
          .then((cRes) => setChaos(cRes.chaosState || null))
          .catch(() => {});
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [isOnline, chaos?.deadZoneActive, selectedJourneyId]);

  async function handleUiModeOverride(nextMode) {
    const activeJourney = journeys.find((j) => j._id === selectedJourneyId) || journeys[0];
    if (!activeJourney || !isOnline) return;
    try {
      const res = await api.updateJourney(activeJourney._id, { uiModeOverride: nextMode });
      setJourneys((prev) =>
        prev.map((j) => (j._id === activeJourney._id ? { ...j, ...res.journey } : j))
      );
      await runEvaluation(activeJourney._id);
    } catch (err) {
      setError(err.message);
    }
  }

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
    Boolean(evaluation?.chaosApplied ?? true) &&
    chaos &&
    (chaos.fogLevel !== 'NONE' ||
      chaos.leg1ExtraDelayMins > 0 ||
      chaos.corridorDisruption ||
      chaos.injectGhostUpdate ||
      chaos.forcePlatformSwitch ||
      chaos.crowdMultiplier > 1 ||
      chaos.deadZoneActive);

  async function handleDeleteActiveJourney() {
    const active = journeys.find((j) => j._id === selectedJourneyId) || journeys[0];
    if (!active || !navigator.onLine) return;
    if (!window.confirm(`Delete journey "${active.title}"?`)) return;
    try {
      await api.deleteJourney(active._id);
      const remaining = journeys.filter((j) => j._id !== active._id);
      setJourneys(remaining);
      const nextId = remaining[0]?._id || '';
      onSelectJourney(nextId);
      if (nextId) {
        await runEvaluation(nextId);
      } else {
        setEvaluation(null);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSyncLiveTrains() {
    const active = journeys.find((j) => j._id === selectedJourneyId) || journeys[0];
    if (!active || !navigator.onLine) return;
    setSyncingLive(true);
    setLiveSyncNotice('');
    try {
      const results = await Promise.allSettled([
        api.syncLiveTrain(active.leg1.trainNumber),
        active.leg2.trainNumber !== active.leg1.trainNumber
          ? api.syncLiveTrain(active.leg2.trainNumber)
          : Promise.resolve(null),
      ]);
      const notes = results
        .map((r, idx) => {
          const num = idx === 0 ? active.leg1.trainNumber : active.leg2.trainNumber;
          if (r.status === 'rejected') return `${num}: ${r.reason?.message || 'sync failed'}`;
          if (!r.value) return null;
          if (r.value.ingested) {
            const live = r.value.liveStatus;
            return `${num}: ${live?.stationCode || 'synced'} (${live?.reportedDelayMins ?? 0}m delay)`;
          }
          return `${num}: ${r.value.reason || 'live fetched (stop not on local route)'}`;
        })
        .filter(Boolean);
      setLiveSyncNotice(notes.join(' · '));
      await runEvaluation(active._id);
    } catch (err) {
      setLiveSyncNotice(`Live sync failed: ${err.message}`);
    } finally {
      setSyncingLive(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        Loading journeys, live weather, and Intelligence Engine...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 space-y-3 shadow-sm">
        <p className="font-bold flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          Unable to load Dashboard
        </p>
        <p className="text-sm">{error}</p>
        <button
          onClick={loadDashboardData}
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!activeJourney) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-4 shadow-sm">
        <Train className="h-10 w-10 text-[#0B2C5F] mx-auto" />
        <h2 className="text-xl font-bold text-[#0B2C5F]">
          {health?.dataMode === 'LIVE' ? 'No Live Journeys Planned Yet' : 'No Saved Journeys Yet'}
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          {health?.dataMode === 'LIVE'
            ? 'Search any two stations in India via RailRadar and plan your real 2-leg connection with live delays and Open-Meteo fog tracking.'
            : 'Plan a 2-leg train trip to monitor transfer slack, platform volatility, and fallback survival options.'}
        </p>
        <Link
          to="/trip/new"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F37021] hover:bg-[#DF6116] text-white text-sm font-bold"
        >
          <PlusCircle className="h-4 w-4" />
          {health?.dataMode === 'LIVE' ? 'Plan First Live Trip' : 'Plan First Trip'}
        </Link>
      </div>
    );
  }

  const f4Alerts = evaluation?.modules?.f4Alerts;
  const f10Regret = evaluation?.modules?.f10Regret;
  const f12Commitment = evaluation?.modules?.f12Commitment;
  const f9Alternatives = evaluation?.modules?.f9Alternatives || [];
  const f13MultiModal = evaluation?.modules?.f13MultiModal || [];
  const fogContext = evaluation?.fogContext;
  const liveWeather = fogContext?.weather;
  const rateLimit = health?.integrations?.railway?.rateLimit;
  const deadZoneActive = Boolean(
    chaos?.deadZoneActive || evaluation?.modules?.f8DeadZone?.deadZoneActive
  );

  return (
    <div className="space-y-5">
      {/* IRCTC NextGen Navy Hero Command Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0B2C5F] via-[#123C7D] to-[#1A4B96] text-white p-5 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <Route className="h-6 w-6 text-[#F37021]" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#FFB380]">
                Passenger Connection Command Center
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5">
                {activeJourney.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <select
              value={activeJourney._id}
              onChange={(e) => {
                onSelectJourney(e.target.value);
                runEvaluation(e.target.value);
              }}
              className="rounded-lg border border-white/25 bg-white text-[#0B2C5F] font-semibold px-3 py-2 text-sm focus:outline-none shadow-xs"
            >
              {journeys.map((j) => (
                <option key={j._id} value={j._id}>
                  {j.title}
                </option>
              ))}
            </select>

            <button
              onClick={loadDashboardData}
              disabled={!isOnline}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>

            <button
              onClick={handleDeleteActiveJourney}
              disabled={!isOnline}
              title="Delete this journey"
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/40 bg-red-500/20 hover:bg-red-500/35 px-3 py-2 text-sm font-semibold text-red-100 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>

            <Link
              to="/trip/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F37021] hover:bg-[#DF6116] px-4 py-2 text-sm font-bold text-white shadow-xs"
            >
              <PlusCircle className="h-4 w-4" />
              New Trip
            </Link>
          </div>
        </div>

        {/* Route Quick-Bar inside Hero */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-white/15 text-xs text-blue-100">
          <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-md font-rail">
            <TrainFront className="h-3.5 w-3.5 text-[#FFB380]" />
            {activeJourney.leg1.trainNumber} ({activeJourney.leg1.boardingStation} →{' '}
            {activeJourney.leg1.alightingStation})
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-[#FFB380]" />
          <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-md font-rail">
            <MapPin className="h-3.5 w-3.5 text-emerald-300" />
            Hub: {activeJourney.leg1.alightingStation}
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-emerald-300" />
          <span className="inline-flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-md font-rail">
            <Train className="h-3.5 w-3.5 text-emerald-300" />
            {activeJourney.leg2.trainNumber} ({activeJourney.leg2.boardingStation} →{' '}
            {activeJourney.leg2.destinationStation})
          </span>
          <span className="inline-flex items-center gap-1.5 ml-auto bg-white/10 px-2.5 py-1 rounded-md">
            <Ticket className="h-3.5 w-3.5 text-[#FFB380]" />
            Incoming train: Coach {activeJourney.leg1.coach} · Class {activeJourney.leg1.ticketClass}
          </span>
        </div>
      </div>

      {/* Live Open-Meteo Weather & RailRadar Sync Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
            <CloudFog className="h-5 w-5 text-sky-700" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B2C5F]">
                Live Fog &amp; Weather · {liveWeather?.stationCode || activeJourney.leg1.alightingStation}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  fogContext?.effectiveFogLevel === 'DENSE'
                    ? 'bg-red-100 text-red-700'
                    : fogContext?.effectiveFogLevel === 'MODERATE'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                Fog: {fogContext?.effectiveFogLevel || 'NONE'} ({fogContext?.source === 'OPEN_METEO_LIVE' ? 'Open-Meteo Live' : fogContext?.source === 'CHAOS_OVERRIDE' ? 'Chaos Override' : 'Default'})
              </span>
            </div>
            <p className="text-xs text-slate-600 flex flex-wrap items-center gap-3 mt-0.5">
              {liveWeather?.ok ? (
                <>
                  <span className="inline-flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-slate-400" />
                    {liveWeather.temperatureC ?? '—'}°C · {liveWeather.condition}
                  </span>
                  <span>
                    Visibility:{' '}
                    {liveWeather.visibilityMeters !== null && liveWeather.visibilityMeters !== undefined
                      ? liveWeather.visibilityMeters >= 1000
                        ? `${(liveWeather.visibilityMeters / 1000).toFixed(1)} km`
                        : `${liveWeather.visibilityMeters} m`
                      : '—'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Wind className="h-3.5 w-3.5 text-slate-400" />
                    {liveWeather.windSpeedKmh ?? '—'} km/h
                  </span>
                </>
              ) : (
                <span>Weather reading unavailable (using default fog assumption).</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {rateLimit?.remainingMonth !== undefined && rateLimit?.remainingMonth !== null && (
            <span className="text-[11px] font-semibold text-slate-500">
              RailRadar quota: {rateLimit.remainingMonth}/{rateLimit.limitMonth}
            </span>
          )}
          <button
            type="button"
            onClick={handleSyncLiveTrains}
            disabled={!isOnline || syncingLive}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2C5F] hover:bg-[#163F7A] disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Radio className={`h-3.5 w-3.5 ${syncingLive ? 'animate-pulse' : ''}`} />
            {syncingLive ? 'Syncing Live...' : 'Sync Live Trains'}
          </button>
        </div>

        {liveSyncNotice && (
          <div className="w-full text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
            {liveSyncNotice}
          </div>
        )}
      </div>

      {/* Active Chaos Banner */}
      {chaosActive && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 text-amber-900 text-sm">
            <div className="h-8 w-8 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4 text-[#F37021]" />
            </div>
            <div>
              <span className="font-bold">Chaos Simulation Active:</span> Fog={chaos.fogLevel},
              Incoming train delay: +{chaos.leg1ExtraDelayMins}m · Station crowd: {chaos.crowdMultiplier}x
              {chaos.injectGhostUpdate ? ', Ghost Update ON' : ''}
              {chaos.forcePlatformSwitch ? ', Platform Flip ON' : ''}
              {chaos.corridorDisruption ? ', Corridor Disruption ON' : ''}
              {chaos.deadZoneActive ? ', Dead-Zone ON' : ''}
            </div>
          </div>
          <Link
            to="/chaos"
            className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#F37021] hover:bg-[#DF6116] text-white"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Manage Chaos Panel
          </Link>
        </div>
      )}

      {/* Phase 7: F4 Hysteresis Alert Banner + Drawer */}
      <AlertBanner
        alertState={f4Alerts}
        drawerOpen={alertDrawerOpen}
        onToggleDrawer={() => setAlertDrawerOpen((v) => !v)}
      />
      {alertDrawerOpen && (
        <AlertHistoryDrawer
          journeyId={activeJourney._id}
          alertState={f4Alerts}
          isOffline={!isOnline}
          onAlertUpdated={(updatedAlertState) =>
            setEvaluation((prev) =>
              prev
                ? {
                    ...prev,
                    modules: { ...prev.modules, f4Alerts: updatedAlertState },
                  }
                : prev
            )
          }
        />
      )}

      {/* Phase 8: F8 Dead-Zone & Offline Contingency Bundle */}
      <OfflinePlanView
        bundle={offlineBundle}
        isOnline={isOnline}
        deadZoneActive={deadZoneActive}
        syncing={syncingBundle}
        onSyncNow={() => syncBundleForJourney(activeJourney._id)}
      />

      {/* Phase 7: F11 Panic-Adaptive UI Shell */}
      <AdaptiveJourneyShell
        evaluation={evaluation}
        journey={activeJourney}
        isOffline={!isOnline}
        onChangeModeOverride={handleUiModeOverride}
      >
        {({ activeMode }) => (
          <div className="space-y-5">
            {/* IRCTC Ticket-Style 2-Leg Journey Strip */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Incoming train details */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                <div className="bg-[#EFF4FB] border-b border-slate-200 px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B2C5F] flex items-center gap-1.5">
                    <TrainFront className="h-3.5 w-3.5 text-[#F37021]" />
                    Incoming train · Incoming Train
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-[#0B2C5F]">
                    <Ticket className="h-3 w-3 text-[#F37021]" />
                    {activeJourney.leg1.coach} · {activeJourney.leg1.ticketClass}
                  </span>
                </div>
                <div className="p-4 space-y-2.5">
                  <h3 className="text-base font-extrabold text-slate-900">
                    <span className="font-rail text-[#0B2C5F]">{activeJourney.leg1.trainNumber}</span> ·{' '}
                    {train1?.name || 'Train'}
                  </h3>
                  <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                    <span className="text-lg font-bold font-rail text-[#0B2C5F]">
                      {activeJourney.leg1.boardingStation}
                    </span>
                    <div className="flex-1 mx-3 border-t-2 border-dashed border-slate-300 relative flex justify-center">
                      <ArrowRight className="h-4 w-4 text-[#F37021] bg-slate-50 -mt-2.5 px-0.5" />
                    </div>
                    <span className="text-lg font-bold font-rail text-[#F37021]">
                      {activeJourney.leg1.alightingStation}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 flex items-center gap-1.5 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-[#0B2C5F]" />
                    Sched Arr ({activeJourney.leg1.alightingStation}):{' '}
                    <strong className="text-slate-900 font-rail">{leg1AlightStop?.scheduledArr || '—'}</strong>
                    <span className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 font-bold text-[#0B2C5F]">
                      <MapPin className="h-3 w-3 text-[#F37021]" />
                      PF {leg1AlightStop?.defaultPlatform || '—'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Connecting train details */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                <div className="bg-[#EFF4FB] border-b border-slate-200 px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                    <Train className="h-3.5 w-3.5 text-emerald-700" />
                    Connecting train · Connecting Train
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 capitalize">
                    {activeJourney.consequenceType.replace('_', ' ')}
                  </span>
                </div>
                <div className="p-4 space-y-2.5">
                  <h3 className="text-base font-extrabold text-slate-900">
                    <span className="font-rail text-emerald-800">{activeJourney.leg2.trainNumber}</span> ·{' '}
                    {train2?.name || 'Train'}
                  </h3>
                  <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
                    <span className="text-lg font-bold font-rail text-emerald-700">
                      {activeJourney.leg2.boardingStation}
                    </span>
                    <div className="flex-1 mx-3 border-t-2 border-dashed border-slate-300 relative flex justify-center">
                      <ArrowRight className="h-4 w-4 text-emerald-600 bg-slate-50 -mt-2.5 px-0.5" />
                    </div>
                    <span className="text-lg font-bold font-rail text-[#0B2C5F]">
                      {activeJourney.leg2.destinationStation}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 flex items-center gap-1.5 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-emerald-700" />
                    Sched Dep ({activeJourney.leg2.boardingStation}):{' '}
                    <strong className="text-slate-900 font-rail">{leg2BoardStop?.scheduledDep || '—'}</strong>
                    <span className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 font-bold text-emerald-800">
                      <MapPin className="h-3 w-3 text-emerald-700" />
                      PF {leg2BoardStop?.defaultPlatform || '—'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Group & Quick Actions Card */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                <div className="bg-[#EFF4FB] border-b border-slate-200 px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-purple-700" />
                    Group &amp; Simulation
                  </span>
                  <Footprints className="h-4 w-4 text-purple-700" />
                </div>
                <div className="p-4 space-y-3">
                  {activeJourney.groupProfileId ? (
                    <>
                      <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                        <UserCheck className="h-4 w-4 text-purple-700" />
                        {activeJourney.groupProfileId.groupName}
                      </h3>
                      <p className="text-xs text-slate-700">
                        Members: <strong>{activeJourney.groupProfileId.members?.length || 1}</strong> ·
                        Slowest Walk:{' '}
                        <strong className="text-purple-800 font-rail">
                          {activeJourney.groupProfileId.computedSlowestWalkMins}m
                        </strong>{' '}
                        (+{activeJourney.groupProfileId.regroupOverheadMins}m regroup)
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="text-base font-extrabold text-slate-900">Solo Traveller</h3>
                      <p className="text-xs text-slate-500">
                        No companion group attached. Configure group speeds if travelling with family.
                      </p>
                    </>
                  )}
                  <div className="flex gap-2 pt-1">
                    <Link
                      to="/group"
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#0B2C5F] hover:bg-[#123C7D] text-white"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Configure Group
                    </Link>
                    <Link
                      to="/chaos"
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800"
                    >
                      <Flame className="h-3.5 w-3.5 text-[#F37021]" />
                      Chaos Panel
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Phase 5: Core Slack + Intelligence Engine */}
            <IntelligencePanel
              evaluation={evaluation}
              evaluating={evaluating}
              onReEvaluate={() => runEvaluation(activeJourney._id)}
            />

            {/* Phase 6: F12 Commitment Countdown + F10 Asymmetric Regret */}
            <CommitmentCountdownTimer commitment={f12Commitment} />

            {activeMode !== 'PREPARE' && (
              <RegretUrgencyMeter regret={f10Regret} isOffline={!isOnline} />
            )}

            {/* Phase 6: F9 Boarding Feasibility + F15 Crowd-Load Balance */}
            <AlternativeOptionsList
              journey={activeJourney}
              alternatives={f9Alternatives}
              isOffline={!isOnline}
              onUpdated={() => runEvaluation(activeJourney._id)}
            />

            {/* Phase 6: F13 Multi-Modal Escape Hatch Optimizer */}
            <EscapeHatchDrawer
              options={f13MultiModal}
              interchangeCode={activeJourney.leg1.alightingStation}
              destinationCode={activeJourney.leg2.destinationStation}
            />

            {/* Phase 4: Feed Trust & Ghost-Update Detector */}
            {activeMode === 'PLAN' && (
              <FeedTrustPanel
                trainNumber={activeJourney.leg1.trainNumber}
                label="Incoming train"
                onUpdated={() => runEvaluation(activeJourney._id)}
              />
            )}
          </div>
        )}
      </AdaptiveJourneyShell>
    </div>
  );
}
