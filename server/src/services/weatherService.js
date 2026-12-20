/**
 * Open-Meteo Weather & Fog Service (free, no API key required).
 * Fetches current visibility, WMO weather code, temperature, humidity, and wind
 * for Fog Mode corridor stations with in-memory TTL caching and graceful fallback.
 */

export const STATION_COORDINATES = {
  NDLS: { name: 'New Delhi', latitude: 28.6429, longitude: 77.2191 },
  ALJN: { name: 'Aligarh Junction', latitude: 27.8974, longitude: 78.088 },
  TDL: { name: 'Tundla Junction', latitude: 27.2063, longitude: 78.2345 },
  CNB: { name: 'Kanpur Central', latitude: 26.4539, longitude: 80.3506 },
  ON: { name: 'Unnao Junction', latitude: 26.5393, longitude: 80.4878 },
  FTP: { name: 'Fatehpur', latitude: 25.9287, longitude: 80.813 },
  PRYJ: { name: 'Prayagraj Junction', latitude: 25.4448, longitude: 81.8432 },
  LKO: { name: 'Lucknow Charbagh', latitude: 26.8318, longitude: 80.9191 },
};

const WMO_DESCRIPTIONS = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  80: 'Slight rain showers',
  95: 'Thunderstorm',
};

const weatherCache = new Map();
const geocodedCoordsCache = new Map();

function getCacheTtlMs() {
  const raw = Number(process.env.WEATHER_CACHE_TTL_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 15 * 60 * 1000;
}

export function isWeatherEnabled() {
  return String(process.env.WEATHER_PROVIDER_ENABLED || 'true').toLowerCase() !== 'false';
}

export function clearWeatherCache() {
  weatherCache.clear();
}

export function describeWeatherCode(code) {
  return WMO_DESCRIPTIONS[Number(code)] || `Weather code ${code ?? 'unknown'}`;
}

/**
 * Maps visibility (meters) and WMO weather code into Fog Mode fog severity:
 * - DENSE: visibility <= 500 m or rime fog (WMO 48)
 * - MODERATE: visibility <= 2000 m or fog (WMO 45)
 * - NONE: otherwise
 */
export function classifyFogLevel({ visibilityMeters, weatherCode } = {}) {
  const visibility = visibilityMeters === null || visibilityMeters === undefined
    ? null
    : Number(visibilityMeters);
  const code = weatherCode === null || weatherCode === undefined ? null : Number(weatherCode);

  if (code === 48 || (Number.isFinite(visibility) && visibility <= 500)) {
    return 'DENSE';
  }
  if (code === 45 || (Number.isFinite(visibility) && visibility <= 2000)) {
    return 'MODERATE';
  }
  return 'NONE';
}

export function getWeatherProviderStatus() {
  return {
    provider: 'open-meteo',
    enabled: isWeatherEnabled(),
    requiresApiKey: false,
    cacheTtlMs: getCacheTtlMs(),
    cachedStations: weatherCache.size,
  };
}

/**
 * Fetches live weather & fog severity for a single corridor station.
 * Never throws for upstream network failures; returns source: 'FALLBACK' instead.
 */
async function resolveStationCoordinates(stationCode, { stationName, latitude, longitude, fetchImpl }) {
  if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) {
    return {
      name: stationName || STATION_COORDINATES[stationCode]?.name || stationCode,
      latitude: Number(latitude),
      longitude: Number(longitude),
    };
  }

  if (STATION_COORDINATES[stationCode]) {
    return STATION_COORDINATES[stationCode];
  }

  const cached = geocodedCoordsCache.get(stationCode);
  if (cached) return cached;

  const queryName = String(stationName || stationCode).replace(/\b(Jn|Junction|Central|Cantt)\b/gi, '').trim();
  if (!queryName) return null;

  try {
    const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
    geoUrl.searchParams.set('name', queryName);
    geoUrl.searchParams.set('count', '1');
    geoUrl.searchParams.set('country', 'IN');
    const res = await fetchImpl(geoUrl.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const body = await res.json();
    const match = body?.results?.[0];
    if (!match || !Number.isFinite(match.latitude) || !Number.isFinite(match.longitude)) {
      return null;
    }
    const resolved = {
      name: stationName || match.name || stationCode,
      latitude: match.latitude,
      longitude: match.longitude,
    };
    geocodedCoordsCache.set(stationCode, resolved);
    return resolved;
  } catch {
    return null;
  }
}

export async function fetchStationWeather(stationCode, options = {}) {
  const code = String(stationCode || '').toUpperCase().trim();
  const { forceRefresh = false, fetchImpl = globalThis.fetch, stationName, latitude, longitude } = options;
  const coords = await resolveStationCoordinates(code, { stationName, latitude, longitude, fetchImpl });

  if (!coords) {
    return {
      ok: false,
      stationCode: code,
      source: 'UNKNOWN_STATION',
      fogLevel: 'NONE',
      error: `No coordinates found for station: ${code}`,
    };
  }

  const enabled = isWeatherEnabled();

  if (!enabled) {
    return {
      ok: true,
      stationCode: code,
      stationName: coords.name,
      source: 'DISABLED',
      cached: false,
      fogLevel: 'NONE',
      condition: 'Weather provider disabled',
      fetchedAt: new Date().toISOString(),
    };
  }

  const ttlMs = getCacheTtlMs();
  const cached = weatherCache.get(code);
  if (!forceRefresh && cached && Date.now() - cached.cachedAtMs < ttlMs) {
    return {
      ...cached.data,
      cached: true,
    };
  }

  const baseUrl = process.env.OPEN_METEO_BASE_URL || 'https://api.open-meteo.com/v1/forecast';
  const url = new URL(baseUrl);
  url.searchParams.set('latitude', String(coords.latitude));
  url.searchParams.set('longitude', String(coords.longitude));
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,visibility,weather_code,wind_speed_10m'
  );
  url.searchParams.set('timezone', 'Asia/Kolkata');

  try {
    const response = await fetchImpl(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const payload = await response.json();
    const current = payload?.current || {};
    const visibilityMeters = current.visibility ?? null;
    const weatherCode = current.weather_code ?? null;

    const data = {
      ok: true,
      stationCode: code,
      stationName: coords.name,
      coordinates: {
        latitude: coords.latitude,
        longitude: coords.longitude,
      },
      source: 'OPEN_METEO_LIVE',
      cached: false,
      temperatureC: current.temperature_2m ?? null,
      humidityPct: current.relative_humidity_2m ?? null,
      windSpeedKmh: current.wind_speed_10m ?? null,
      visibilityMeters,
      weatherCode,
      condition: describeWeatherCode(weatherCode),
      fogLevel: classifyFogLevel({ visibilityMeters, weatherCode }),
      observedAt: current.time || null,
      fetchedAt: new Date().toISOString(),
    };

    weatherCache.set(code, { cachedAtMs: Date.now(), data });
    return data;
  } catch (err) {
    if (cached) {
      return {
        ...cached.data,
        cached: true,
        stale: true,
        warning: `Open-Meteo refresh failed (${err.message}); serving last cached reading`,
      };
    }

    return {
      ok: false,
      stationCode: code,
      stationName: coords.name,
      coordinates: {
        latitude: coords.latitude,
        longitude: coords.longitude,
      },
      source: 'FALLBACK',
      cached: false,
      fogLevel: 'NONE',
      condition: 'Unavailable (fallback)',
      error: err.message,
      fetchedAt: new Date().toISOString(),
    };
  }
}

export async function fetchAllStationsWeather(options = {}) {
  const codes = Object.keys(STATION_COORDINATES);
  const results = await Promise.all(codes.map((code) => fetchStationWeather(code, options)));
  return results;
}
