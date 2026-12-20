import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Compass,
  Download,
  Flame,
  Loader2,
  MapPin,
  Radio,
  Search,
  Ticket,
  Train,
  TrainFront,
} from 'lucide-react';
import { api } from '../services/api';

const COACH_OPTIONS = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A1', 'A2', 'H1', 'C1', 'C2', 'S1', 'S2', 'S3', 'S6', 'GN1'];
const CLASS_OPTIONS = ['1A', '2A', '3A', 'EC', 'CC', 'SL', '2S', 'GN'];
const CONSEQUENCE_OPTIONS = [
  { value: 'routine', label: 'Routine Travel (Moderate urgency)' },
  { value: 'work_critical', label: 'Work / Exam Critical (High urgency)' },
  { value: 'flight_link', label: 'Connecting Flight Link (Very high urgency)' },
  { value: 'late_night', label: 'Late-Night Arrival (Critical wait-time regret)' },
];

export default function TripEntryPage({ health, onCreated }) {
  const navigate = useNavigate();

  // Only real RailRadar-imported trains (no demo trains)
  const [importedTrains, setImportedTrains] = useState([]);
  const [loadingTrains, setLoadingTrains] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [rateLimit, setRateLimit] = useState(health?.integrations?.railway?.rateLimit || null);

  // Live search state
  const [searchMode, setSearchMode] = useState('between'); // 'query' | 'between'
  const [searchQuery, setSearchQuery] = useState('');
  const [fromStation, setFromStation] = useState('NDLS');
  const [toStation, setToStation] = useState('CNB');
  const [stationPickTarget, setStationPickTarget] = useState(null); // 'from' | 'to' | null
  const [stationSuggestions, setStationSuggestions] = useState([]);
  const [searchingStations, setSearchingStations] = useState(false);
  const [travelDate, setTravelDate] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [importingTrainNo, setImportingTrainNo] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [leg1Train, setLeg1Train] = useState('');
  const [boarding1, setBoarding1] = useState('');
  const [alighting1, setAlighting1] = useState('');
  const [coach, setCoach] = useState('B4');
  const [ticketClass, setTicketClass] = useState('3A');

  const [leg2Train, setLeg2Train] = useState('');
  const [destination2, setDestination2] = useState('');
  const [consequenceType, setConsequenceType] = useState('work_critical');

  useEffect(() => {
    if (health?.integrations?.railway?.rateLimit) {
      setRateLimit(health.integrations.railway.rateLimit);
    }
  }, [health]);

  useEffect(() => {
    api
      .getTrains({ liveOnly: true })
      .then((res) => {
        const list = res.trains || [];
        setImportedTrains(list);
        if (list.length >= 1) {
          applyTrainToLeg1(list[0], list);
        }
        if (list.length >= 2) {
          applyTrainToLeg2(list[1], list[0]?.stops?.[Math.min(1, list[0].stops.length - 1)]?.stationCode || '');
        } else if (list.length === 1) {
          applyTrainToLeg2(list[0], list[0]?.stops?.[0]?.stationCode || '');
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingTrains(false));
  }, []);

  const train1Obj = importedTrains.find((t) => t.trainNumber === leg1Train);
  const train2Obj = importedTrains.find((t) => t.trainNumber === leg2Train);

  const leg1Stops = train1Obj?.stops || [];
  const leg2Stops = train2Obj?.stops || [];

  function applyTrainToLeg1(trainDoc) {
    if (!trainDoc) return;
    setLeg1Train(trainDoc.trainNumber);
    const stops = trainDoc.stops || [];
    if (stops.length >= 2) {
      setBoarding1(stops[0].stationCode);
      const cnbStop = stops.find((s) => s.stationCode === 'CNB');
      const nextAlight = cnbStop ? cnbStop.stationCode : stops[Math.min(1, stops.length - 1)].stationCode;
      setAlighting1(nextAlight);
    } else if (stops.length === 1) {
      setBoarding1(stops[0].stationCode);
      setAlighting1(stops[0].stationCode);
    }
  }

  function applyTrainToLeg2(trainDoc, preferredInterchange) {
    if (!trainDoc) return;
    setLeg2Train(trainDoc.trainNumber);
    const stops = trainDoc.stops || [];
    if (stops.length >= 2) {
      const interchangeIdx = preferredInterchange
        ? stops.findIndex((s) => s.stationCode === preferredInterchange)
        : -1;
      const destStop =
        interchangeIdx >= 0 && interchangeIdx < stops.length - 1
          ? stops[stops.length - 1]
          : stops[stops.length - 1];
      setDestination2(destStop.stationCode);
      if (interchangeIdx >= 0) {
        setAlighting1(preferredInterchange);
      }
    } else if (stops.length === 1) {
      setDestination2(stops[0].stationCode);
    }
  }

  function upsertLocalTrain(trainDoc) {
    setImportedTrains((prev) => {
      const filtered = prev.filter((t) => t.trainNumber !== trainDoc.trainNumber);
      return [...filtered, trainDoc].sort((a, b) =>
        a.trainNumber.localeCompare(b.trainNumber)
      );
    });
  }

  async function handleSearch(e) {
    e.preventDefault();
    setSearching(true);
    setError('');
    setInfoMsg('');
    setSearchResults([]);

    try {
      if (searchMode === 'query') {
        const q = searchQuery.trim();
        if (!q) {
          setError('Enter a train number or name (e.g., 12302 or Rajdhani).');
          return;
        }
        const res = await api.searchLiveTrains(q, 15);
        if (res.rateLimit) setRateLimit(res.rateLimit);
        setSearchResults(res.trains || []);
        if ((res.trains || []).length === 0) {
          setInfoMsg(`No live trains found matching "${q}".`);
        }
      } else {
        const from = fromStation.trim().toUpperCase();
        const to = toStation.trim().toUpperCase();
        if (!from || !to) {
          setError('Enter both From and To station codes (e.g., NDLS and CNB).');
          return;
        }
        const res = await api.getTrainsBetween({ from, to, date: travelDate || undefined, live: true });
        if (res.rateLimit) setRateLimit(res.rateLimit);
        setSearchResults(res.trains || []);
        if ((res.trains || []).length === 0) {
          setInfoMsg(`No trains found between ${from} and ${to}.`);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  }

  async function handleLookupStation(target, queryText) {
    const q = String(queryText || '').trim();
    if (!q || q.length < 2) {
      setError('Type at least 2 letters of a city or station name to look up its code.');
      return;
    }
    setStationPickTarget(target);
    setSearchingStations(true);
    setError('');
    try {
      const res = await api.searchLiveStations(q, 8);
      if (res.rateLimit) setRateLimit(res.rateLimit);
      setStationSuggestions(res.stations || []);
      if ((res.stations || []).length === 0) {
        setInfoMsg(`No stations found matching "${q}".`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSearchingStations(false);
    }
  }

  function handleSelectStationSuggestion(st) {
    if (stationPickTarget === 'from') {
      setFromStation(st.code);
    } else if (stationPickTarget === 'to') {
      setToStation(st.code);
    }
    setStationSuggestions([]);
    setStationPickTarget(null);
  }

  async function handleImportAndAssign(trainNumber, targetLeg, metaFromSearch = null) {
    setImportingTrainNo(`${trainNumber}-${targetLeg}`);
    setError('');
    setInfoMsg('');
    try {
      const res = await api.importLiveTrain(trainNumber);
      if (res.rateLimit) setRateLimit(res.rateLimit);
      const doc = res.train;
      if (!doc) throw new Error('Imported train document missing');

      upsertLocalTrain(doc);
      if (targetLeg === 1) {
        applyTrainToLeg1(doc);
        if (metaFromSearch?.from && doc.stops?.some((s) => s.stationCode === metaFromSearch.from)) {
          setBoarding1(metaFromSearch.from);
        }
        if (metaFromSearch?.to && doc.stops?.some((s) => s.stationCode === metaFromSearch.to)) {
          setAlighting1(metaFromSearch.to);
        }
      } else {
        applyTrainToLeg2(doc, metaFromSearch?.from || alighting1);
        if (metaFromSearch?.to && doc.stops?.some((s) => s.stationCode === metaFromSearch.to)) {
          setDestination2(metaFromSearch.to);
        }
      }

      const stopCount = doc.stops?.length || 0;
      setInfoMsg(
        res.cachedInDb
          ? `Loaded ${doc.trainNumber} · ${doc.name} (${stopCount} stops) from saved cache (0 API calls used).`
          : `Imported live schedule for ${doc.trainNumber} · ${doc.name} (${stopCount} real stops saved to MongoDB).`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setImportingTrainNo('');
    }
  }

  function handleLeg1TrainChange(trainNo) {
    const found = importedTrains.find((t) => t.trainNumber === trainNo);
    applyTrainToLeg1(found);
  }

  function handleLeg2TrainChange(trainNo) {
    const found = importedTrains.find((t) => t.trainNumber === trainNo);
    applyTrainToLeg2(found, alighting1);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!leg1Train || !leg2Train) {
      setError('Search and select real trains for both Incoming (Leg 1) and Connecting (Leg 2).');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await api.createJourney({
        title: title.trim() || `${boarding1} → ${alighting1} → ${destination2} Live Trip`,
        leg1: {
          trainNumber: leg1Train,
          boardingStation: boarding1,
          alightingStation: alighting1,
          coach,
          ticketClass,
        },
        leg2: {
          trainNumber: leg2Train,
          boardingStation: alighting1,
          destinationStation: destination2,
        },
        consequenceType,
      });

      // Best-effort live telemetry sync (never blocks journey creation)
      await Promise.allSettled([
        api.syncLiveTrain(leg1Train),
        leg2Train !== leg1Train ? api.syncLiveTrain(leg2Train) : Promise.resolve(),
      ]);

      if (onCreated && res.journey?._id) {
        onCreated(res.journey._id);
      }
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingTrains) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        Loading saved live railway schedules...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-[#0B2C5F] to-[#17468F] text-white p-5 shadow-md flex flex-wrap items-start justify-between gap-3.5">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
            <TrainFront className="h-6 w-6 text-[#F37021]" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold">
              Plan a Live 2-Leg Connection Journey
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-1">
              Search real Indian Railways trains from RailRadar. Schedules are cached in MongoDB once
              imported so you don&apos;t burn your free API quota.
            </p>
          </div>
        </div>
        {rateLimit?.remainingMonth !== undefined && rateLimit?.remainingMonth !== null && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-emerald-200">
            <Radio className="h-3.5 w-3.5" />
            Quota: {rateLimit.remainingMonth}/{rateLimit.limitMonth} left
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

      {infoMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 font-medium">
          {infoMsg}
        </div>
      )}

      {/* RailRadar Live Train Search */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-extrabold text-[#0B2C5F] uppercase tracking-wider">
              Live Indian Railways Search (RailRadar)
            </h2>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSearchMode('query')}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition ${
                searchMode === 'query'
                  ? 'bg-[#0B2C5F] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0B2C5F]'
              }`}
            >
              Train Name / Number
            </button>
            <button
              type="button"
              onClick={() => setSearchMode('between')}
              className={`px-3 py-1.5 rounded-md cursor-pointer transition flex items-center gap-1 ${
                searchMode === 'between'
                  ? 'bg-[#0B2C5F] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0B2C5F]'
              }`}
            >
              <ArrowLeftRight className="h-3 w-3" />
              Between Stations
            </button>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2.5">
          {searchMode === 'query' ? (
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search train number or name (e.g., 12302, Rajdhani, Shatabdi, Vande Bharat)"
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#0B2C5F] focus:bg-white"
            />
          ) : (
            <>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={fromStation}
                  onChange={(e) => setFromStation(e.target.value.toUpperCase())}
                  placeholder="From (city or code)"
                  className="w-36 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-rail font-bold uppercase text-slate-900 focus:outline-none focus:border-[#0B2C5F] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => handleLookupStation('from', fromStation)}
                  disabled={searchingStations}
                  title="Lookup station code by city/name"
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-2.5 text-xs font-bold text-[#0B2C5F] cursor-pointer"
                >
                  Find
                </button>
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={toStation}
                  onChange={(e) => setToStation(e.target.value.toUpperCase())}
                  placeholder="To (city or code)"
                  className="w-36 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-rail font-bold uppercase text-slate-900 focus:outline-none focus:border-[#0B2C5F] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => handleLookupStation('to', toStation)}
                  disabled={searchingStations}
                  title="Lookup station code by city/name"
                  className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-2.5 text-xs font-bold text-[#0B2C5F] cursor-pointer"
                >
                  Find
                </button>
              </div>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#0B2C5F] focus:bg-white"
              />
            </>
          )}

          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B2C5F] hover:bg-[#163F7A] disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {searching ? 'Searching...' : 'Search Live Trains'}
          </button>
        </form>

        {stationSuggestions.length > 0 && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#0B2C5F]">
              <span>Pick {stationPickTarget === 'from' ? 'From' : 'To'} station:</span>
              <button
                type="button"
                onClick={() => {
                  setStationSuggestions([]);
                  setStationPickTarget(null);
                }}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {stationSuggestions.map((st) => (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => handleSelectStationSuggestion(st)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white hover:bg-[#0B2C5F] hover:text-white px-3 py-1.5 text-xs font-semibold text-[#0B2C5F] cursor-pointer transition"
                >
                  <span className="font-rail font-extrabold">{st.code}</span>
                  <span>{st.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {searchResults.length > 0 && (
          <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200 max-h-80 overflow-y-auto">
            {searchResults.map((item) => {
              const alreadyImported = importedTrains.some((t) => t.trainNumber === item.trainNumber);
              return (
                <div
                  key={item.trainNumber}
                  className="p-3.5 bg-white hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-rail font-extrabold text-[#0B2C5F] text-sm">
                        {item.trainNumber}
                      </span>
                      <span className="font-semibold text-slate-900 text-sm truncate">
                        {item.name}
                      </span>
                      {alreadyImported && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Cached
                        </span>
                      )}
                      {item.liveDelayMins !== null && item.liveDelayMins !== undefined && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.liveDelayMins > 10
                              ? 'bg-red-100 text-red-700'
                              : item.liveDelayMins > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {item.liveDelayMins > 0 ? `+${item.liveDelayMins}m late` : 'On time'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {item.departureTime && item.arrivalTime
                        ? `${item.from} ${item.departureTime} → ${item.to} ${item.arrivalTime}${item.duration ? ` (${item.duration})` : ''}`
                        : item.source && item.dest
                          ? `${item.sourceName || item.source} (${item.source}) → ${item.destName || item.dest} (${item.dest})`
                          : item.category || item.type || 'Indian Railways'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={Boolean(importingTrainNo)}
                      onClick={() => handleImportAndAssign(item.trainNumber, 1, item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#0B2C5F] bg-[#EFF4FB] hover:bg-[#0B2C5F] hover:text-white px-2.5 py-1.5 text-xs font-bold text-[#0B2C5F] cursor-pointer disabled:opacity-50 transition"
                    >
                      {importingTrainNo === `${item.trainNumber}-1` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      Set Leg 1
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(importingTrainNo)}
                      onClick={() => handleImportAndAssign(item.trainNumber, 2, item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-50 hover:bg-emerald-700 hover:text-white px-2.5 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer disabled:opacity-50 transition"
                    >
                      {importingTrainNo === `${item.trainNumber}-2` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3" />
                      )}
                      Set Leg 2
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Trip Builder Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-6"
      >
        <div>
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 mb-1.5">
            <Compass className="h-3.5 w-3.5 text-[#0B2C5F]" />
            Journey Name (Optional)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Delhi to Prayagraj Live Connection"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#0B2C5F] focus:bg-white"
          />
        </div>

        {/* Incoming train */}
        <div className="rounded-xl border border-slate-200 bg-[#F9FBFE] overflow-hidden">
          <div className="bg-[#EFF4FB] border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrainFront className="h-4 w-4 text-[#F37021]" />
              <h2 className="text-xs font-extrabold text-[#0B2C5F] uppercase tracking-wider">
                Incoming Train Details (Leg 1)
              </h2>
            </div>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
              {importedTrains.length} Real Trains Imported
            </span>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                <Train className="h-3.5 w-3.5 text-[#0B2C5F]" /> Train
              </label>
              <select
                value={leg1Train}
                onChange={(e) => handleLeg1TrainChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-medium"
              >
                {importedTrains.length === 0 && (
                  <option value="">Search &amp; import a live train above</option>
                )}
                {importedTrains.map((t) => (
                  <option key={t.trainNumber} value={t.trainNumber}>
                    {t.trainNumber} · {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                  <MapPin className="h-3.5 w-3.5 text-[#0B2C5F]" /> Boarding
                </label>
                <select
                  value={boarding1}
                  onChange={(e) => setBoarding1(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-medium"
                >
                  {leg1Stops.map((s) => (
                    <option key={s.stationCode} value={s.stationCode}>
                      {s.stationCode} ({s.scheduledDep})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                  <MapPin className="h-3.5 w-3.5 text-[#F37021]" /> Interchange
                </label>
                <select
                  value={alighting1}
                  onChange={(e) => setAlighting1(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-medium"
                >
                  {leg1Stops.map((s) => (
                    <option key={s.stationCode} value={s.stationCode}>
                      {s.stationCode} ({s.scheduledArr})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                <Compass className="h-3.5 w-3.5 text-emerald-700" /> Your Coach
              </label>
              <select
                value={coach}
                onChange={(e) => setCoach(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-medium"
              >
                {COACH_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                <Ticket className="h-3.5 w-3.5 text-[#F37021]" /> Ticket Class
              </label>
              <select
                value={ticketClass}
                onChange={(e) => setTicketClass(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-medium"
              >
                {CLASS_OPTIONS.map((cl) => (
                  <option key={cl} value={cl}>
                    {cl}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Connecting train */}
        <div className="rounded-xl border border-slate-200 bg-[#F9FBFE] overflow-hidden">
          <div className="bg-[#EFF4FB] border-b border-slate-200 px-4 py-2.5 flex items-center gap-2">
            <Train className="h-4 w-4 text-emerald-700" />
            <h2 className="text-xs font-extrabold text-emerald-800 uppercase tracking-wider">
              Connecting Train from {alighting1 || 'Interchange'} (Leg 2)
            </h2>
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                <Train className="h-3.5 w-3.5 text-emerald-700" /> Connecting Train
              </label>
              <select
                value={leg2Train}
                onChange={(e) => handleLeg2TrainChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-medium"
              >
                {importedTrains.length === 0 && (
                  <option value="">Search &amp; import a live train above</option>
                )}
                {importedTrains.map((t) => (
                  <option key={t.trainNumber} value={t.trainNumber}>
                    {t.trainNumber} · {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-600 mb-1">
                <MapPin className="h-3.5 w-3.5 text-[#0B2C5F]" /> Final Destination
              </label>
              <select
                value={destination2}
                onChange={(e) => setDestination2(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 font-medium"
              >
                {leg2Stops.map((s) => (
                  <option key={s.stationCode} value={s.stationCode}>
                    {s.stationCode} ({s.scheduledArr})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Consequence Profile */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-600 mb-1.5">
            <Flame className="h-3.5 w-3.5 text-[#F37021]" />
            Missed Connection Consequence
          </label>
          <select
            value={consequenceType}
            onChange={(e) => setConsequenceType(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 font-medium"
          >
            {CONSEQUENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <span className="text-xs font-bold font-rail text-[#0B2C5F] flex items-center gap-1.5">
            {boarding1 || '---'} <ArrowRight className="h-3.5 w-3.5 text-[#F37021]" />{' '}
            {alighting1 || '---'} <ArrowRight className="h-3.5 w-3.5 text-[#F37021]" />{' '}
            {destination2 || '---'}
          </span>
          <button
            type="submit"
            disabled={submitting || !leg1Train || !leg2Train}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F37021] hover:bg-[#DF6116] disabled:opacity-50 text-white font-bold text-sm cursor-pointer shadow-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'Saving & Syncing Live...' : 'Save & Evaluate Live Journey'}
          </button>
        </div>
      </form>
    </div>
  );
}
