import ChaosScenario from '../models/ChaosScenario.js';

const liveTrainCache = new Map();
const searchCache = new Map();
const stationSearchCache = new Map();
const betweenCache = new Map();
const scheduleCache = new Map();
const boardCache = new Map();

let lastKnownRateLimit = null;

function getRailRadarBaseUrl() {
  return (process.env.RAILRADAR_BASE_URL || 'https://api.railradar.in/v1').replace(/\/+$/, '');
}

function getRailRadarCacheTtlMs() {
  const raw = Number(process.env.RAILRADAR_CACHE_TTL_MS);
  // Default 10 minutes to protect RailRadar free tier quota (500 requests/month)
  return Number.isFinite(raw) && raw > 0 ? raw : 10 * 60 * 1000;
}

export function clearLiveTrainCache() {
  liveTrainCache.clear();
  searchCache.clear();
  stationSearchCache.clear();
  betweenCache.clear();
  scheduleCache.clear();
  boardCache.clear();
  lastKnownRateLimit = null;
}

export function getRailwayProviderStatus() {
  const mode = String(process.env.RAILWAY_DATA_MODE || 'SIMULATED').toUpperCase();
  const keyConfigured = Boolean(process.env.RAILRADAR_API_KEY?.trim());
  return {
    provider: 'railradar',
    dataMode: mode,
    railradarConfigured: keyConfigured,
    liveActive: mode === 'LIVE' && keyConfigured,
    cacheTtlMs: getRailRadarCacheTtlMs(),
    cachedTrains: liveTrainCache.size,
    rateLimit: lastKnownRateLimit,
  };
}

function parseRateLimitHeaders(headers) {
  if (!headers?.get) return null;
  const limitMonth = headers.get('x-ratelimit-limit-month');
  const remainingMonth = headers.get('x-ratelimit-remaining-month');
  const limitMin = headers.get('x-ratelimit-limit-min');
  const remainingMin = headers.get('x-ratelimit-remaining-min');

  if (!limitMonth && !remainingMonth && !limitMin && !remainingMin) {
    return null;
  }

  const parsed = {
    limitMonth: limitMonth !== null ? Number(limitMonth) : null,
    remainingMonth: remainingMonth !== null ? Number(remainingMonth) : null,
    limitMin: limitMin !== null ? Number(limitMin) : null,
    remainingMin: remainingMin !== null ? Number(remainingMin) : null,
  };
  lastKnownRateLimit = parsed;
  return parsed;
}

async function callRailRadar(path, { query = {}, apiKey, baseUrl, fetchImpl } = {}) {
  const resolvedKey = (apiKey ?? process.env.RAILRADAR_API_KEY ?? '').trim();
  if (!resolvedKey) {
    return {
      ok: false,
      configured: false,
      source: 'UNCONFIGURED',
      error: 'RAILRADAR_API_KEY is not set in server/.env',
    };
  }

  const resolvedBase = (baseUrl ?? getRailRadarBaseUrl()).replace(/\/+$/, '');
  const url = new URL(`${resolvedBase}${path.startsWith('/') ? path : `/${path}`}`);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const doFetch = fetchImpl || globalThis.fetch;
  const response = await doFetch(url.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${resolvedKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });

  const rateLimit = parseRateLimitHeaders(response.headers);

  if (!response.ok) {
    let message = `RailRadar HTTP ${response.status}`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message || errBody?.message) {
        message = `${message}: ${errBody.error?.message || errBody.message}`;
      }
    } catch {
      // Ignore non-JSON error body
    }
    return {
      ok: false,
      configured: true,
      source: 'RAILRADAR_ERROR',
      status: response.status,
      rateLimit,
      error: message,
    };
  }

  const body = await response.json();
  if (body?.success === false) {
    return {
      ok: false,
      configured: true,
      source: 'RAILRADAR_ERROR',
      rateLimit,
      error: body?.error?.message || body?.message || 'RailRadar returned success=false',
    };
  }

  return {
    ok: true,
    configured: true,
    body,
    headers: response.headers,
    rateLimit,
  };
}

function getCached(cache, key, ttlMs, forceRefresh) {
  if (forceRefresh) return null;
  const entry = cache.get(key);
  if (entry && Date.now() - entry.cachedAtMs < ttlMs) {
    return entry.data;
  }
  return null;
}

function setCached(cache, key, data) {
  cache.set(key, { cachedAtMs: Date.now(), data });
}

function parseTimeToMins(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return null;
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function normalizeHhmm(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function mapTrainType(rawType, trainName = '') {
  const combined = `${rawType || ''} ${trainName || ''}`.toUpperCase();
  if (combined.includes('RAJDHANI')) return 'RAJDHANI';
  if (combined.includes('SHATABDI') || combined.includes('VANDE BHARAT')) return 'SHATABDI';
  if (combined.includes('INTERCITY')) return 'INTERCITY';
  if (combined.includes('SUPERFAST') || combined.includes(' SF ') || combined.endsWith(' SF')) {
    return 'SUPERFAST';
  }
  if (combined.includes('PASSENGER') || combined.includes('MEMU') || combined.includes('DEMU')) {
    return 'PASSENGER';
  }
  return 'EXPRESS';
}

function defaultClassesForType(type) {
  if (type === 'RAJDHANI') return ['1A', '2A', '3A'];
  if (type === 'SHATABDI') return ['EC', 'CC'];
  if (type === 'INTERCITY') return ['CC', '2S', 'SL', 'GN'];
  if (type === 'PASSENGER') return ['2S', 'GN'];
  return ['1A', '2A', '3A', 'SL', 'GN'];
}

function normalizeRailRadarPayload(trainNumber, rawResponse, headers) {
  const data = rawResponse?.data && typeof rawResponse.data === 'object' ? rawResponse.data : rawResponse;
  const meta = rawResponse?.meta || {};
  const loc = data?.currentLocation || data?.currentStation || data?.location || {};

  const stationCode = String(
    loc.stationCode || loc.code || data?.currentStationCode || data?.stationCode || ''
  )
    .toUpperCase()
    .trim();

  const reportedDelayMins = Number(
    data?.delayMinutes ?? data?.delayMins ?? loc.delayMinutes ?? 0
  );

  const rawTimestamp = data?.lastUpdatedAt || data?.updatedAt || meta?.timestamp;
  const parsedTimestamp = rawTimestamp ? new Date(rawTimestamp) : new Date();
  const eventTimestamp = Number.isNaN(parsedTimestamp.getTime())
    ? new Date().toISOString()
    : parsedTimestamp.toISOString();

  return {
    trainNumber: String(data?.trainNumber || trainNumber).trim(),
    trainName: data?.trainName || null,
    status: data?.status || 'unknown',
    stationCode: stationCode || null,
    stationName: loc.stationName || loc.name || null,
    stationSequence: loc.sequence !== undefined ? Number(loc.sequence) : null,
    distanceKm:
      loc.distanceFromOriginKm !== undefined
        ? Number(loc.distanceFromOriginKm)
        : data?.distanceFromOriginKm !== undefined
          ? Number(data.distanceFromOriginKm)
          : null,
    reportedDelayMins: Number.isFinite(reportedDelayMins) ? reportedDelayMins : 0,
    reportedPlatform:
      loc.platform !== undefined && loc.platform !== null && String(loc.platform).trim() !== ''
        ? String(loc.platform).trim()
        : data?.platform !== undefined && data?.platform !== null && String(data.platform).trim() !== ''
          ? String(data.platform).trim()
          : null,
    nextHalt: data?.nextHalt || null,
    eventTimestamp,
    source: 'RAILRADAR_LIVE',
    dataMode: 'LIVE',
    meta: {
      traceId: meta.traceId || null,
      upstreamSource: meta.source || null,
      rateLimit: parseRateLimitHeaders(headers),
    },
  };
}

/**
 * Normalizes RailRadar GET /v1/trains/{number} response into our Train model shape.
 */
export function normalizeRailRadarSchedule(rawResponse, fallbackTrainNumber) {
  const data = rawResponse?.data && typeof rawResponse.data === 'object' ? rawResponse.data : rawResponse;
  const trainObj = data?.train && typeof data.train === 'object' ? data.train : data;

  const trainNumber = String(
    trainObj?.number || trainObj?.trainNumber || data?.trainNumber || data?.number || fallbackTrainNumber || ''
  ).trim();
  const name = String(
    trainObj?.name || trainObj?.trainName || data?.trainName || data?.name || `Train ${trainNumber}`
  ).trim();
  const type = mapTrainType(
    trainObj?.type || trainObj?.category || data?.type || data?.category,
    name
  );

  const rawRoute = Array.isArray(data?.route)
    ? data.route
    : Array.isArray(data?.stops)
      ? data.stops
      : Array.isArray(data?.schedule)
        ? data.schedule
        : [];

  // Keep only actual halting stops (supporting both isHalt and isHalting)
  const haltingStops = rawRoute.filter(
    (s, idx) =>
      (s?.isHalt !== false && s?.isHalting !== false) || idx === 0 || idx === rawRoute.length - 1
  );

  const stopsToUse = haltingStops.length >= 2 ? haltingStops : rawRoute;
  const stationMetaMap = {};
  let prevDepMins = null;
  let dayOffset = 0;

  const stops = stopsToUse
    .map((stop, idx) => {
      const nestedStation = stop?.station && typeof stop.station === 'object' ? stop.station : null;
      const stationCode = String(
        nestedStation?.code || nestedStation?.stationCode || stop?.stationCode || stop?.code || ''
      )
        .toUpperCase()
        .trim();
      if (!stationCode) return null;

      const arr = normalizeHhmm(
        stop.scheduledArrival || stop.arrivalTime || stop.arrival || stop.arr
      );
      const dep = normalizeHhmm(
        stop.scheduledDeparture || stop.departureTime || stop.departure || stop.dep
      );
      const scheduledArr = arr || dep || '00:00';
      const scheduledDep = dep || arr || '00:00';

      const arrMins = parseTimeToMins(scheduledArr);
      const explicitDay =
        stop.arrivalDay ?? stop.departureDay ?? stop.day;
      if (explicitDay !== undefined && Number.isFinite(Number(explicitDay))) {
        dayOffset = Math.max(0, Number(explicitDay) - 1);
      } else if (prevDepMins !== null && arrMins !== null && arrMins < prevDepMins) {
        dayOffset += 1;
      }

      const depMins = parseTimeToMins(scheduledDep);
      const dwell =
        arrMins !== null && depMins !== null && depMins >= arrMins
          ? depMins - arrMins
          : Number(stop.haltMinutes ?? (idx === 0 || idx === stopsToUse.length - 1 ? 0 : 2));
      prevDepMins = depMins ?? arrMins ?? prevDepMins;

      stationMetaMap[stationCode] = {
        code: stationCode,
        name: String(
          nestedStation?.name || stop.stationName || stop.name || stationCode
        ).trim(),
        lat: Number.isFinite(Number(nestedStation?.lat)) ? Number(nestedStation.lat) : null,
        lng: Number.isFinite(Number(nestedStation?.lng)) ? Number(nestedStation.lng) : null,
      };

      const distanceRaw =
        stop.distanceFromOriginKm ?? stop.distanceKm ?? stop.distance ?? idx * 50;
      const distanceKm = Number.isFinite(Number(distanceRaw)) ? Number(distanceRaw) : idx * 50;

      return {
        stationCode,
        sequence: Number.isFinite(Number(stop.sequence)) ? Number(stop.sequence) : idx + 1,
        distanceKm,
        scheduledArr,
        scheduledDep,
        dayOffset,
        standardDwellMins: Math.max(0, Math.min(30, dwell)),
        minDwellMins: dwell > 0 ? Math.min(2, dwell) : 0,
        slackMins: idx === 0 ? 0 : 3,
        defaultPlatform:
          stop.platform !== undefined && stop.platform !== null && String(stop.platform).trim() !== ''
            ? String(stop.platform).trim()
            : '1',
      };
    })
    .filter(Boolean);

  // Deduplicate stops by stationCode (preserving first occurrence)
  const seen = new Set();
  const dedupedStops = stops.filter((s) => {
    if (seen.has(s.stationCode)) return false;
    seen.add(s.stationCode);
    return true;
  });

  // Normalize sequential ordering if needed while keeping RailRadar distances intact
  const finalStops = dedupedStops.map((s, idx) => ({
    ...s,
    sequence: s.sequence || idx + 1,
  }));

  const coachPosString =
    (typeof trainObj?.coachPosition === 'string' && trainObj.coachPosition) ||
    stopsToUse.find((s) => typeof s?.coachPosition === 'string' && s.coachPosition)?.coachPosition ||
    '';

  const rawCoaches = Array.isArray(trainObj?.coaches)
    ? trainObj.coaches
        .map((c) => (typeof c === 'string' ? c : c?.code || c?.name || ''))
        .filter(Boolean)
    : Array.isArray(data?.coaches)
      ? data.coaches
          .map((c) => (typeof c === 'string' ? c : c?.code || c?.name || ''))
          .filter(Boolean)
      : coachPosString
        ? coachPosString
            .split('-')
            .map((c) => c.trim())
            .filter(Boolean)
        : [];

  const coaches =
    rawCoaches.length > 0
      ? rawCoaches
      : [
          'ENG', 'EOG', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'A1', 'A2', 'H1',
          'PC', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'GN1',
        ];

  const sourceClasses = Array.isArray(trainObj?.classes) && trainObj.classes.length > 0
    ? trainObj.classes
    : Array.isArray(trainObj?.availableClasses) && trainObj.availableClasses.length > 0
      ? trainObj.availableClasses
      : Array.isArray(data?.classes) && data.classes.length > 0
        ? data.classes
        : [];

  const rawClasses =
    sourceClasses.length > 0
      ? sourceClasses.map((c) => String(c).toUpperCase())
      : defaultClassesForType(type);

  const numericTrain = Number(trainNumber);
  const direction = Number.isFinite(numericTrain) && numericTrain % 2 === 1 ? 'UP' : 'DOWN';

  return {
    train: {
      trainNumber,
      name,
      type,
      corridorId: 'RAILRADAR-LIVE',
      direction,
      stops: finalStops,
      coaches,
      eligibleClasses: rawClasses,
      requiresAdvanceReservation: type !== 'PASSENGER',
      capacityEstimate: type === 'RAJDHANI' ? 1050 : type === 'SHATABDI' ? 780 : 1250,
      dataSourceLabel: 'RAILRADAR_LIVE',
    },
    stationMetaMap,
    rawMeta: rawResponse?.meta || null,
  };
}

/**
 * Search any real Indian Railways train by number or name.
 */
export async function searchLiveTrains(query, options = {}) {
  const q = String(query || '').trim();
  const limit = Math.min(25, Math.max(1, Number(options.limit || 15)));
  if (!q) {
    return { ok: true, trains: [], count: 0, cached: false };
  }

  const cacheKey = `${q.toLowerCase()}:${limit}`;
  const cached = getCached(searchCache, cacheKey, 10 * 60 * 1000, Boolean(options.forceRefresh));
  if (cached) return { ...cached, cached: true };

  try {
    const res = await callRailRadar('/lookup/search/trains', {
      query: { q, limit },
      ...options,
    });
    if (!res.ok) return res;

    const list = Array.isArray(res.body?.data) ? res.body.data : [];
    const trains = list.map((item) => ({
      trainNumber: String(item.number || item.trainNumber || '').trim(),
      name: String(item.name || item.trainName || '').trim(),
      source: item.source || item.from || null,
      sourceName: item.sourceName || null,
      dest: item.dest || item.to || null,
      destName: item.destName || item.destination || null,
      type: item.type || item.category || null,
      runDays: Array.isArray(item.runDays) ? item.runDays : [],
    }));

    const result = {
      ok: true,
      source: 'RAILRADAR_LIVE',
      cached: false,
      count: trains.length,
      trains,
      rateLimit: res.rateLimit,
    };
    setCached(searchCache, cacheKey, result);
    return result;
  } catch (err) {
    return { ok: false, source: 'RAILRADAR_ERROR', error: err.message };
  }
}

/**
 * Search Indian Railways stations by name or code.
 */
export async function searchLiveStations(query, options = {}) {
  const q = String(query || '').trim();
  const limit = Math.min(20, Math.max(1, Number(options.limit || 10)));
  if (!q) {
    return { ok: true, stations: [], count: 0, cached: false };
  }

  const cacheKey = `${q.toLowerCase()}:${limit}`;
  const cached = getCached(stationSearchCache, cacheKey, 60 * 60 * 1000, Boolean(options.forceRefresh));
  if (cached) return { ...cached, cached: true };

  try {
    const res = await callRailRadar('/lookup/search/stations', {
      query: { q, limit },
      ...options,
    });
    if (!res.ok) return res;

    const list = Array.isArray(res.body?.data) ? res.body.data : [];
    const stations = list.map((item) => ({
      code: String(item.code || item.stationCode || '').toUpperCase().trim(),
      name: String(item.name || item.stationName || '').trim(),
      state: item.state || null,
      city: item.city || null,
    }));

    const result = {
      ok: true,
      source: 'RAILRADAR_LIVE',
      cached: false,
      count: stations.length,
      stations,
      rateLimit: res.rateLimit,
    };
    setCached(stationSearchCache, cacheKey, result);
    return result;
  } catch (err) {
    return { ok: false, source: 'RAILRADAR_ERROR', error: err.message };
  }
}

/**
 * Lists real trains running between two station codes, optionally enriched with live delay status.
 */
export async function fetchTrainsBetweenStations(fromCode, toCode, options = {}) {
  const from = String(fromCode || '').toUpperCase().trim();
  const to = String(toCode || '').toUpperCase().trim();
  const date = options.date ? String(options.date).trim() : undefined;
  const live = options.live !== false;

  if (!from || !to) {
    return { ok: false, source: 'VALIDATION_ERROR', error: 'Both from and to station codes are required' };
  }

  const cacheKey = `${from}:${to}:${date || 'any'}:${live}`;
  const cached = getCached(betweenCache, cacheKey, 5 * 60 * 1000, Boolean(options.forceRefresh));
  if (cached) return { ...cached, cached: true };

  try {
    const res = await callRailRadar(`/trains/between/${encodeURIComponent(from)}/${encodeURIComponent(to)}`, {
      query: { date, live: live ? 'true' : 'false' },
      ...options,
    });
    if (!res.ok) return res;

    const data = res.body?.data || {};
    const list = Array.isArray(data?.trains)
      ? data.trains
      : Array.isArray(data)
        ? data
        : [];

    const trains = list.map((item) => ({
      trainNumber: String(item.number || item.trainNumber || '').trim(),
      name: String(item.name || item.trainName || '').trim(),
      category: item.category || item.type || null,
      departureTime: item.departureTime || item.scheduledDeparture || null,
      arrivalTime: item.arrivalTime || item.scheduledArrival || null,
      duration: item.duration || null,
      runningDays: Array.isArray(item.runningDays)
        ? item.runningDays
        : Array.isArray(item.runDays)
          ? item.runDays
          : [],
      liveDelayMins:
        item.live?.delayMinutes !== undefined
          ? Number(item.live.delayMinutes)
          : item.delayMinutes !== undefined
            ? Number(item.delayMinutes)
            : null,
      liveStatus: item.live?.status || item.status || null,
      from: item.from || data?.from?.code || from,
      to: item.to || data?.to?.code || to,
    }));

    const result = {
      ok: true,
      source: 'RAILRADAR_LIVE',
      cached: false,
      from: data?.from || { code: from, name: from },
      to: data?.to || { code: to, name: to },
      date: data?.date || date || null,
      count: trains.length,
      trains,
      rateLimit: res.rateLimit,
    };
    setCached(betweenCache, cacheKey, result);
    return result;
  } catch (err) {
    return { ok: false, source: 'RAILRADAR_ERROR', error: err.message };
  }
}

/**
 * Fetches full schedule/timetable for a real Indian Railways train (cached 6h in memory).
 */
export async function fetchLiveTrainSchedule(trainNumber, options = {}) {
  const normalized = String(trainNumber || '').trim();
  if (!normalized) {
    return { ok: false, source: 'VALIDATION_ERROR', error: 'trainNumber is required' };
  }

  const cached = getCached(scheduleCache, normalized, 6 * 60 * 60 * 1000, Boolean(options.forceRefresh));
  if (cached) return { ...cached, cached: true };

  try {
    const res = await callRailRadar(`/trains/${encodeURIComponent(normalized)}`, {
      ...options,
      query: { haltsOnly: 'true', ...(options.query || {}) },
    });
    if (!res.ok) return res;

    const normalizedSchedule = normalizeRailRadarSchedule(res.body, normalized);
    if (!normalizedSchedule.train.stops || normalizedSchedule.train.stops.length < 2) {
      return {
        ok: false,
        source: 'RAILRADAR_ERROR',
        error: `Schedule for train ${normalized} had fewer than 2 valid stops`,
        rateLimit: res.rateLimit,
      };
    }

    const result = {
      ok: true,
      source: 'RAILRADAR_LIVE',
      cached: false,
      ...normalizedSchedule,
      rateLimit: res.rateLimit,
    };
    setCached(scheduleCache, normalized, result);
    return result;
  } catch (err) {
    return { ok: false, source: 'RAILRADAR_ERROR', error: err.message };
  }
}

/**
 * Fetches live arrivals/departures board for a station code.
 */
export async function fetchStationLiveBoard(stationCode, options = {}) {
  const code = String(stationCode || '').toUpperCase().trim();
  if (!code) {
    return { ok: false, source: 'VALIDATION_ERROR', error: 'stationCode is required' };
  }

  const cached = getCached(boardCache, code, 5 * 60 * 1000, Boolean(options.forceRefresh));
  if (cached) return { ...cached, cached: true };

  try {
    const res = await callRailRadar(`/stations/${encodeURIComponent(code)}/live`, options);
    if (!res.ok) return res;

    const data = res.body?.data || {};
    const rawTrains = Array.isArray(data?.trains) ? data.trains : Array.isArray(data) ? data : [];
    const result = {
      ok: true,
      source: 'RAILRADAR_LIVE',
      cached: false,
      stationCode: code,
      count: rawTrains.length,
      trains: rawTrains,
      rateLimit: res.rateLimit,
    };
    setCached(boardCache, code, result);
    return result;
  } catch (err) {
    return { ok: false, source: 'RAILRADAR_ERROR', error: err.message };
  }
}

/**
 * Fetches live train status from RailRadar API with in-memory TTL caching.
 * Endpoint: GET {RAILRADAR_BASE_URL}/trains/{trainNumber}/live
 */
export async function fetchLiveTrainStatus(trainNumber, options = {}) {
  const normalizedTrainNo = String(trainNumber || '').trim();
  const forceRefresh = Boolean(options.forceRefresh);

  if (!normalizedTrainNo) {
    return {
      ok: false,
      source: 'RAILRADAR_LIVE',
      error: 'trainNumber is required',
    };
  }

  const apiKey = (options.apiKey ?? process.env.RAILRADAR_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      trainNumber: normalizedTrainNo,
      source: 'UNCONFIGURED',
      error: 'RAILRADAR_API_KEY is not set in server/.env',
    };
  }

  const ttlMs = getRailRadarCacheTtlMs();
  const cached = getCached(liveTrainCache, normalizedTrainNo, ttlMs, forceRefresh);
  if (cached) {
    return {
      ...cached,
      cached: true,
    };
  }

  try {
    const res = await callRailRadar(`/trains/${encodeURIComponent(normalizedTrainNo)}/live`, options);
    if (!res.ok) {
      const staleEntry = liveTrainCache.get(normalizedTrainNo);
      if (staleEntry) {
        return {
          ...staleEntry.data,
          cached: true,
          stale: true,
          warning: `RailRadar refresh failed (${res.error}); serving cached live snapshot`,
        };
      }
      return {
        ...res,
        trainNumber: normalizedTrainNo,
        fetchedAt: new Date().toISOString(),
      };
    }

    const normalized = normalizeRailRadarPayload(normalizedTrainNo, res.body, res.headers);
    const result = {
      ok: true,
      configured: true,
      cached: false,
      fetchedAt: new Date().toISOString(),
      ...normalized,
    };

    setCached(liveTrainCache, normalizedTrainNo, result);
    return result;
  } catch (err) {
    const staleEntry = liveTrainCache.get(normalizedTrainNo);
    if (staleEntry) {
      return {
        ...staleEntry.data,
        cached: true,
        stale: true,
        warning: `RailRadar refresh failed (${err.message}); serving cached live snapshot`,
      };
    }

    return {
      ok: false,
      configured: true,
      trainNumber: normalizedTrainNo,
      source: 'RAILRADAR_ERROR',
      error: err.message,
      fetchedAt: new Date().toISOString(),
    };
  }
}

/**
 * Maps a normalized RailRadar response to our internal feed ingestion payload.
 * Accepts both scheduled halting stops AND live passing stations within the train's route distance.
 */
export function mapLiveStatusToIngestPayload(train, liveStatus) {
  if (!liveStatus?.ok || !liveStatus.stationCode) {
    return {
      matchedLocalStop: false,
      isPassingStation: false,
      reason: 'Live response missing stationCode',
      payload: null,
    };
  }

  const stops = [...(train?.stops || [])].sort((a, b) => a.distanceKm - b.distanceKm);
  const stop = stops.find(
    (s) => String(s.stationCode).toUpperCase() === String(liveStatus.stationCode).toUpperCase()
  );

  if (stop) {
    return {
      matchedLocalStop: true,
      isPassingStation: false,
      reason: null,
      payload: {
        trainNumber: train.trainNumber,
        stationCode: stop.stationCode,
        stationSequence: stop.sequence,
        distanceKm: stop.distanceKm,
        reportedDelayMins: liveStatus.reportedDelayMins,
        reportedPlatform: liveStatus.reportedPlatform || stop.defaultPlatform || '1',
        eventTimestamp: liveStatus.eventTimestamp,
        source: 'RAILRADAR_LIVE',
        dataMode: 'LIVE',
      },
    };
  }

  // Handle real-time passing (non-halt) stations using distance along the route
  const maxRouteKm = stops.length > 0 ? Number(stops[stops.length - 1].distanceKm || 0) : 0;
  const liveKm = Number(liveStatus.distanceKm);
  if (Number.isFinite(liveKm) && liveKm >= 0 && (maxRouteKm <= 0 || liveKm <= maxRouteKm + 25)) {
    const inferredStopIdx = stops.findIndex((s) => Number(s.distanceKm) > liveKm);
    const prevStop = inferredStopIdx > 0 ? stops[inferredStopIdx - 1] : stops[0];
    const mappedSequence = prevStop ? Number(prevStop.sequence) : Number(liveStatus.stationSequence || 1);

    return {
      matchedLocalStop: true,
      isPassingStation: true,
      reason: null,
      payload: {
        trainNumber: train.trainNumber,
        stationCode: liveStatus.stationCode,
        stationSequence: mappedSequence,
        distanceKm: liveKm,
        reportedDelayMins: liveStatus.reportedDelayMins,
        reportedPlatform: liveStatus.reportedPlatform || prevStop?.defaultPlatform || 'TBD',
        eventTimestamp: liveStatus.eventTimestamp,
        source: 'RAILRADAR_LIVE',
        dataMode: 'LIVE',
        isPassingStation: true,
      },
    };
  }

  return {
    matchedLocalStop: false,
    isPassingStation: false,
    reason: `Live station ${liveStatus.stationCode} (${liveStatus.distanceKm ?? '?'} km) is outside train ${train?.trainNumber}'s route range (0-${maxRouteKm} km)`,
    payload: null,
  };
}

/**
 * Pluggable Railway Data Provider Adapter.
 * Generates deterministic simulated telemetry for local/demo mode and fallback.
 */
export async function generateSimulatedTrainUpdate(train, latestTrustedEvent) {
  const chaos = (await ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean()) || {};
  const dataMode = process.env.RAILWAY_DATA_MODE || 'SIMULATED';

  const stops = [...train.stops].sort((a, b) => a.sequence - b.sequence);
  const currentSeq = latestTrustedEvent?.stationSequence || 1;
  const currentStop = stops.find((s) => s.sequence === currentSeq) || stops[0];
  const nextStop = stops.find((s) => s.sequence === currentSeq + 1) || currentStop;

  const fogBaseDelay =
    chaos.fogLevel === 'DENSE' ? 14 : chaos.fogLevel === 'MODERATE' ? 6 : 0;
  const extraDelay = Number(chaos.leg1ExtraDelayMins || 0);
  const baseDelay = Number(latestTrustedEvent?.reportedDelayMins || 0);

  if (chaos.injectGhostUpdate) {
    const farStop = stops[stops.length - 1];
    return {
      trainNumber: train.trainNumber,
      stationCode: farStop.stationCode,
      stationSequence: farStop.sequence,
      distanceKm: farStop.distanceKm + 260,
      reportedDelayMins: baseDelay + extraDelay + 10,
      reportedPlatform: chaos.forcePlatformSwitch ? '9' : farStop.defaultPlatform,
      eventTimestamp: new Date().toISOString(),
      source: 'CHAOS_INJECTOR',
      dataMode,
    };
  }

  const prevKm = Number(latestTrustedEvent?.distanceKm || 0);
  const prevTimeMs = latestTrustedEvent?.eventTimestamp
    ? new Date(latestTrustedEvent.eventTimestamp).getTime()
    : Date.now() - 2 * 3600 * 1000;
  const elapsedHours = Math.max(0.01, (Date.now() - prevTimeMs) / 3600000);
  const deltaKmToNext = Math.max(0, nextStop.distanceKm - prevKm);
  const canPhysicallyReachNext =
    nextStop.sequence !== currentStop.sequence && deltaKmToNext / elapsedHours <= 130;

  const targetStop = canPhysicallyReachNext ? nextStop : currentStop;
  const chaosTargetDelay = fogBaseDelay + extraDelay;
  const computedDelay =
    chaosTargetDelay > 0 ? chaosTargetDelay : Math.max(baseDelay, 6) + (canPhysicallyReachNext ? 0 : 1);

  const platform =
    chaos.forcePlatformSwitch && targetStop.defaultPlatform
      ? String((Number(targetStop.defaultPlatform) % 8) + 1)
      : targetStop.defaultPlatform;

  return {
    trainNumber: train.trainNumber,
    stationCode: targetStop.stationCode,
    stationSequence: targetStop.sequence,
    distanceKm: targetStop.distanceKm,
    reportedDelayMins: computedDelay,
    reportedPlatform: platform,
    eventTimestamp: new Date().toISOString(),
    source: 'SIMULATED_PROVIDER',
    dataMode,
  };
}

/**
 * Uses RailRadar LIVE telemetry when RAILWAY_DATA_MODE=LIVE and RAILRADAR_API_KEY is configured.
 * Falls back cleanly to SIMULATED mode whenever live data is unavailable or does not match
 * the train's configured local timetable.
 */
export async function getTrainUpdateWithFallback(train, latestTrustedEvent, options = {}) {
  const mode = String(process.env.RAILWAY_DATA_MODE || 'SIMULATED').toUpperCase();
  if (mode !== 'LIVE') {
    const simulated = await generateSimulatedTrainUpdate(train, latestTrustedEvent);
    return {
      payload: simulated,
      usedFallback: false,
      fallbackReason: null,
      liveStatus: null,
    };
  }

  const liveStatus = await fetchLiveTrainStatus(train.trainNumber, options);
  if (!liveStatus.ok) {
    const simulated = await generateSimulatedTrainUpdate(train, latestTrustedEvent);
    return {
      payload: simulated,
      usedFallback: true,
      fallbackReason: liveStatus.error || 'RailRadar live feed unavailable',
      liveStatus,
    };
  }

  const mapped = mapLiveStatusToIngestPayload(train, liveStatus);
  if (!mapped.matchedLocalStop) {
    const simulated = await generateSimulatedTrainUpdate(train, latestTrustedEvent);
    return {
      payload: simulated,
      usedFallback: true,
      fallbackReason: mapped.reason,
      liveStatus,
    };
  }

  return {
    payload: mapped.payload,
    usedFallback: false,
    fallbackReason: null,
    liveStatus,
  };
}
