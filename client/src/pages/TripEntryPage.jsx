import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, TrainFront } from 'lucide-react';
import { api } from '../services/api';

const COACH_OPTIONS = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A1', 'A2', 'S1', 'S3', 'S6', 'GN1'];
const CLASS_OPTIONS = ['1A', '2A', '3A', 'CC', 'SL', '2S', 'GN'];
const CONSEQUENCE_OPTIONS = [
  { value: 'routine', label: 'Routine Travel (Moderate urgency)' },
  { value: 'work_critical', label: 'Work / Exam Critical (High urgency)' },
  { value: 'flight_link', label: 'Connecting Flight Link (Very high urgency)' },
  { value: 'late_night', label: 'Late-Night Arrival (Critical wait-time regret)' },
];

export default function TripEntryPage({ onCreated }) {
  const navigate = useNavigate();
  const [trains, setTrains] = useState([]);
  const [loadingTrains, setLoadingTrains] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [leg1Train, setLeg1Train] = useState('12302');
  const [boarding1, setBoarding1] = useState('NDLS');
  const [alighting1, setAlighting1] = useState('CNB');
  const [coach, setCoach] = useState('B4');
  const [ticketClass, setTicketClass] = useState('3A');

  const [leg2Train, setLeg2Train] = useState('12418');
  const [destination2, setDestination2] = useState('PRYJ');
  const [consequenceType, setConsequenceType] = useState('work_critical');

  useEffect(() => {
    api
      .getTrains()
      .then((res) => setTrains(res.trains || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoadingTrains(false));
  }, []);

  const train1Obj = trains.find((t) => t.trainNumber === leg1Train);
  const train2Obj = trains.find((t) => t.trainNumber === leg2Train);

  const leg1Stops = train1Obj?.stops || [];
  const leg2Stops = train2Obj?.stops || [];

  function handleLeg1TrainChange(trainNo) {
    setLeg1Train(trainNo);
    const found = trains.find((t) => t.trainNumber === trainNo);
    if (found && found.stops.length >= 2) {
      setBoarding1(found.stops[0].stationCode);
      const cnbStop = found.stops.find((s) => s.stationCode === 'CNB');
      setAlighting1(cnbStop ? 'CNB' : found.stops[found.stops.length - 1].stationCode);
    }
  }

  function handleLeg2TrainChange(trainNo) {
    setLeg2Train(trainNo);
    const found = trains.find((t) => t.trainNumber === trainNo);
    if (found && found.stops.length >= 2) {
      setDestination2(found.stops[found.stops.length - 1].stationCode);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.createJourney({
        title: title.trim() || `${boarding1} → ${alighting1} → ${destination2} Trip`,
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
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">
        Loading demo railway timetables...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <TrainFront className="h-6 w-6 text-blue-400" />
          Plan a 2-Leg Connection Journey
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Enter both legs of your journey. Fog Mode evaluates transfer slack, coach position,
          crowd bottlenecks, and backup survival options.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-6"
      >
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
            Journey Name (Optional)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Delhi to Prayagraj Winter Fog Commute"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Leg 1 */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-4">
          <h2 className="text-sm font-bold text-blue-400 uppercase tracking-wider">
            Leg 1 · Incoming Train
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Train</label>
              <select
                value={leg1Train}
                onChange={(e) => handleLeg1TrainChange(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                {trains.map((t) => (
                  <option key={t.trainNumber} value={t.trainNumber}>
                    {t.trainNumber} · {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Boarding</label>
                <select
                  value={boarding1}
                  onChange={(e) => setBoarding1(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                >
                  {leg1Stops.map((s) => (
                    <option key={s.stationCode} value={s.stationCode}>
                      {s.stationCode} ({s.scheduledDep})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Interchange (Alight)</label>
                <select
                  value={alighting1}
                  onChange={(e) => setAlighting1(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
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
              <label className="block text-xs text-slate-400 mb-1">Your Coach (For F2 Routing)</label>
              <select
                value={coach}
                onChange={(e) => setCoach(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                {COACH_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Ticket Class (For F9 Filter)</label>
              <select
                value={ticketClass}
                onChange={(e) => setTicketClass(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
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

        {/* Leg 2 */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-4">
          <h2 className="text-sm font-bold text-emerald-400 uppercase tracking-wider">
            Leg 2 · Connecting Train from {alighting1}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Connecting Train</label>
              <select
                value={leg2Train}
                onChange={(e) => handleLeg2TrainChange(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                {trains.map((t) => (
                  <option key={t.trainNumber} value={t.trainNumber}>
                    {t.trainNumber} · {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Final Destination</label>
              <select
                value={destination2}
                onChange={(e) => setDestination2(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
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
          <label className="block text-xs font-semibold uppercase text-slate-400 mb-1.5">
            Missed Connection Consequence (F10 Asymmetric Regret)
          </label>
          <select
            value={consequenceType}
            onChange={(e) => setConsequenceType(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
          >
            {CONSEQUENCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-400 flex items-center gap-1.5">
            {boarding1} <ArrowRight className="h-3.5 w-3.5" /> {alighting1}{' '}
            <ArrowRight className="h-3.5 w-3.5" /> {destination2}
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-sm cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'Saving Journey...' : 'Save Journey'}
          </button>
        </div>
      </form>
    </div>
  );
}
