import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Flame,
  MapPin,
  Ticket,
  Train,
  TrainFront,
} from 'lucide-react';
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
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        Loading railway timetables...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-[#0B2C5F] to-[#17468F] text-white p-5 shadow-md flex items-start gap-3.5">
        <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
          <TrainFront className="h-6 w-6 text-[#F37021]" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold">
            Plan a 2-Leg Connection Journey
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-1">
            Enter both legs of your journey. Fog Mode computes transfer slack, coach micro-routing,
            FOB crowd congestion, and eligible backup alternatives.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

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
            placeholder="e.g., Delhi to Prayagraj Winter Fog Commute"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#0B2C5F] focus:bg-white"
          />
        </div>

        {/* Leg 1 */}
        <div className="rounded-xl border border-slate-200 bg-[#F9FBFE] overflow-hidden">
          <div className="bg-[#EFF4FB] border-b border-slate-200 px-4 py-2.5 flex items-center gap-2">
            <TrainFront className="h-4 w-4 text-[#F37021]" />
            <h2 className="text-xs font-extrabold text-[#0B2C5F] uppercase tracking-wider">
              Leg 1 · Incoming Train Details
            </h2>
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
                {trains.map((t) => (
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
                <Compass className="h-3.5 w-3.5 text-emerald-700" /> Your Coach (For F2 Routing)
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
                <Ticket className="h-3.5 w-3.5 text-[#F37021]" /> Ticket Class (For F9 Filter)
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

        {/* Leg 2 */}
        <div className="rounded-xl border border-slate-200 bg-[#F9FBFE] overflow-hidden">
          <div className="bg-[#EFF4FB] border-b border-slate-200 px-4 py-2.5 flex items-center gap-2">
            <Train className="h-4 w-4 text-emerald-700" />
            <h2 className="text-xs font-extrabold text-emerald-800 uppercase tracking-wider">
              Leg 2 · Connecting Train from {alighting1}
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
                {trains.map((t) => (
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
            Missed Connection Consequence (F10 Asymmetric Regret)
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
            {boarding1} <ArrowRight className="h-3.5 w-3.5 text-[#F37021]" /> {alighting1}{' '}
            <ArrowRight className="h-3.5 w-3.5 text-[#F37021]" /> {destination2}
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#F37021] hover:bg-[#DF6116] disabled:opacity-50 text-white font-bold text-sm cursor-pointer shadow-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? 'Saving Journey...' : 'Save & Evaluate Journey'}
          </button>
        </div>
      </form>
    </div>
  );
}
