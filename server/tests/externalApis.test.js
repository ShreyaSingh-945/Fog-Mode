import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyFogLevel,
  clearWeatherCache,
  fetchStationWeather,
} from '../src/services/weatherService.js';
import {
  clearLiveTrainCache,
  fetchLiveTrainStatus,
  mapLiveStatusToIngestPayload,
} from '../src/adapters/railwayProviderAdapter.js';

test('classifyFogLevel maps visibility and WMO fog codes accurately', () => {
  assert.equal(classifyFogLevel({ visibilityMeters: 300, weatherCode: 3 }), 'DENSE');
  assert.equal(classifyFogLevel({ visibilityMeters: 5000, weatherCode: 48 }), 'DENSE');
  assert.equal(classifyFogLevel({ visibilityMeters: 1200, weatherCode: 1 }), 'MODERATE');
  assert.equal(classifyFogLevel({ visibilityMeters: 8000, weatherCode: 45 }), 'MODERATE');
  assert.equal(classifyFogLevel({ visibilityMeters: 9000, weatherCode: 0 }), 'NONE');
});

test('fetchStationWeather parses Open-Meteo response and caches subsequent calls', async () => {
  clearWeatherCache();
  let calls = 0;

  const mockFetch = async () => {
    calls += 1;
    return {
      ok: true,
      json: async () => ({
        current: {
          time: '2026-12-20T06:00',
          temperature_2m: 9.4,
          relative_humidity_2m: 94,
          visibility: 420,
          weather_code: 45,
          wind_speed_10m: 6.2,
        },
      }),
    };
  };

  const first = await fetchStationWeather('CNB', { fetchImpl: mockFetch, forceRefresh: true });
  assert.equal(first.ok, true);
  assert.equal(first.source, 'OPEN_METEO_LIVE');
  assert.equal(first.fogLevel, 'DENSE');
  assert.equal(first.cached, false);

  const second = await fetchStationWeather('CNB', { fetchImpl: mockFetch });
  assert.equal(second.cached, true);
  assert.equal(calls, 1);
});

test('fetchStationWeather falls back gracefully on upstream errors', async () => {
  clearWeatherCache();
  const failingFetch = async () => ({ ok: false, status: 503 });

  const result = await fetchStationWeather('NDLS', { fetchImpl: failingFetch, forceRefresh: true });
  assert.equal(result.ok, false);
  assert.equal(result.source, 'FALLBACK');
  assert.equal(result.fogLevel, 'NONE');
});

test('fetchLiveTrainStatus reports UNCONFIGURED when API key is missing', async () => {
  clearLiveTrainCache();
  const result = await fetchLiveTrainStatus('12302', { apiKey: '' });
  assert.equal(result.ok, false);
  assert.equal(result.source, 'UNCONFIGURED');
  assert.equal(result.configured, false);
});

test('fetchLiveTrainStatus normalizes RailRadar payload, reads rate limits, and caches', async () => {
  clearLiveTrainCache();
  let calls = 0;

  const headers = new Headers({
    'x-ratelimit-limit-month': '500',
    'x-ratelimit-remaining-month': '498',
    'x-ratelimit-limit-min': '30',
    'x-ratelimit-remaining-min': '29',
  });

  const mockFetch = async (url, init) => {
    calls += 1;
    assert.equal(url, 'https://api.railradar.in/v1/trains/12302/live');
    assert.equal(init.headers.Authorization, 'Bearer rg_test_key');
    return {
      ok: true,
      headers,
      json: async () => ({
        success: true,
        data: {
          trainNumber: '12302',
          trainName: 'Howrah Rajdhani Express',
          status: 'running',
          delayMinutes: 18,
          currentLocation: {
            stationCode: 'CNB',
            stationName: 'Kanpur Central',
            sequence: 4,
            distanceFromOriginKm: 440,
            platform: '1',
          },
        },
        meta: {
          traceId: 'trace-123',
          timestamp: '2026-12-20T14:00:00Z',
          source: 'hybrid',
        },
      }),
    };
  };

  const first = await fetchLiveTrainStatus('12302', {
    apiKey: 'rg_test_key',
    fetchImpl: mockFetch,
    forceRefresh: true,
  });
  assert.equal(first.ok, true);
  assert.equal(first.source, 'RAILRADAR_LIVE');
  assert.equal(first.stationCode, 'CNB');
  assert.equal(first.reportedDelayMins, 18);
  assert.equal(first.meta.rateLimit.remainingMonth, 498);
  assert.equal(first.cached, false);

  const second = await fetchLiveTrainStatus('12302', {
    apiKey: 'rg_test_key',
    fetchImpl: mockFetch,
  });
  assert.equal(second.cached, true);
  assert.equal(calls, 1);

  const trainFixture = {
    trainNumber: '12302',
    stops: [
      { stationCode: 'NDLS', sequence: 1, distanceKm: 0, defaultPlatform: '16' },
      { stationCode: 'CNB', sequence: 4, distanceKm: 440, defaultPlatform: '1' },
    ],
  };

  const mapped = mapLiveStatusToIngestPayload(trainFixture, first);
  assert.equal(mapped.matchedLocalStop, true);
  assert.equal(mapped.payload.source, 'RAILRADAR_LIVE');
  assert.equal(mapped.payload.stationCode, 'CNB');

  const mismatched = mapLiveStatusToIngestPayload(trainFixture, {
    ...first,
    stationCode: 'HWH',
    distanceKm: 1450,
  });
  assert.equal(mismatched.matchedLocalStop, false);
  assert.equal(mismatched.payload, null);
});

import {
  fetchTrainsBetweenStations,
  normalizeRailRadarSchedule,
  searchLiveTrains,
} from '../src/adapters/railwayProviderAdapter.js';

test('searchLiveTrains and fetchTrainsBetweenStations parse RailRadar lists and cache', async () => {
  clearLiveTrainCache();
  let calls = 0;

  const mockFetch = async (url) => {
    calls += 1;
    if (url.includes('/lookup/search/trains')) {
      return {
        ok: true,
        headers: new Headers({ 'x-ratelimit-limit-month': '500', 'x-ratelimit-remaining-month': '497' }),
        json: async () => ({
          success: true,
          data: [
            {
              number: '12302',
              name: 'New Delhi - Howrah Rajdhani Express',
              source: 'NDLS',
              sourceName: 'New Delhi',
              dest: 'HWH',
              destName: 'Howrah Jn',
            },
          ],
        }),
      };
    }

    return {
      ok: true,
      headers: new Headers({ 'x-ratelimit-limit-month': '500', 'x-ratelimit-remaining-month': '496' }),
      json: async () => ({
        success: true,
        data: {
          from: { code: 'NDLS', name: 'New Delhi' },
          to: { code: 'CNB', name: 'Kanpur Central' },
          trains: [
            {
              number: '12302',
              name: 'New Delhi - Howrah Rajdhani Express',
              category: 'Rajdhani',
              departureTime: '16:50',
              arrivalTime: '21:35',
              duration: '4h 45m',
              live: { delayMinutes: 14, status: 'running' },
            },
          ],
        },
      }),
    };
  };

  const searchRes = await searchLiveTrains('12302', {
    apiKey: 'rg_test_key',
    fetchImpl: mockFetch,
  });
  assert.equal(searchRes.ok, true);
  assert.equal(searchRes.trains[0].trainNumber, '12302');
  assert.equal(searchRes.rateLimit.remainingMonth, 497);

  const searchCached = await searchLiveTrains('12302', {
    apiKey: 'rg_test_key',
    fetchImpl: mockFetch,
  });
  assert.equal(searchCached.cached, true);

  const betweenRes = await fetchTrainsBetweenStations('NDLS', 'CNB', {
    apiKey: 'rg_test_key',
    fetchImpl: mockFetch,
  });
  assert.equal(betweenRes.ok, true);
  assert.equal(betweenRes.trains[0].liveDelayMins, 14);
  assert.equal(calls, 2);
});

test('normalizeRailRadarSchedule converts RailRadar route stops to Train model format', () => {
  const { train, stationMetaMap } = normalizeRailRadarSchedule(
    {
      data: {
        trainNumber: '12302',
        trainName: 'New Delhi - Howrah Rajdhani Express',
        route: [
          {
            sequence: 1,
            stationCode: 'NDLS',
            stationName: 'New Delhi',
            scheduledArrival: null,
            scheduledDeparture: '16:50',
            distanceFromOriginKm: 0,
            isHalt: true,
          },
          {
            sequence: 47,
            stationCode: 'ETW',
            stationName: 'Etawah Jn',
            scheduledArrival: '20:00',
            scheduledDeparture: '20:02',
            distanceFromOriginKm: 302.21,
            isHalt: false,
          },
          {
            sequence: 67,
            stationCode: 'CNB',
            stationName: 'Kanpur Central',
            scheduledArrival: '21:35',
            scheduledDeparture: '21:40',
            distanceFromOriginKm: 440.4,
            isHalt: true,
          },
        ],
      },
    },
    '12302'
  );

  assert.equal(train.trainNumber, '12302');
  assert.equal(train.type, 'RAJDHANI');
  assert.equal(train.dataSourceLabel, 'RAILRADAR_LIVE');
  assert.equal(train.stops.length, 2);
  assert.equal(train.stops[0].stationCode, 'NDLS');
  assert.equal(train.stops[1].stationCode, 'CNB');
  assert.equal(train.stops[1].distanceKm, 440.4);
  assert.equal(stationMetaMap.CNB.name, 'Kanpur Central');
});

test('normalizeRailRadarSchedule handles real RailRadar nested train and station objects', () => {
  const { train, stationMetaMap } = normalizeRailRadarSchedule(
    {
      success: true,
      data: {
        train: {
          number: '12559',
          name: 'Shiv Ganga Express',
          type: 'SUPERFAST',
          classes: ['1A', '2A', '3A', 'SL'],
          coachPosition: 'ENG-H1-A1-B1-S1-GEN',
        },
        route: [
          {
            sequence: 1,
            station: { code: 'BNRS', name: 'Banaras', lat: 25.29926, lng: 82.97177 },
            isHalt: true,
            platform: '8',
            departure: '22:15',
            departureDay: 1,
            distance: 0,
          },
          {
            sequence: 2,
            station: { code: 'PRYJ', name: 'Prayagraj Jn', lat: 25.4448, lng: 81.8432 },
            isHalt: true,
            platform: '1',
            arrival: '00:10',
            departure: '00:15',
            arrivalDay: 2,
            departureDay: 2,
            distance: 124,
          },
          {
            sequence: 3,
            station: { code: 'NDLS', name: 'New Delhi', lat: 28.6429, lng: 77.2191 },
            isHalt: true,
            platform: '12',
            arrival: '08:25',
            arrivalDay: 2,
            distance: 758,
          },
        ],
      },
    },
    '12559'
  );

  assert.equal(train.trainNumber, '12559');
  assert.equal(train.name, 'Shiv Ganga Express');
  assert.equal(train.type, 'SUPERFAST');
  assert.deepEqual(train.coaches, ['ENG', 'H1', 'A1', 'B1', 'S1', 'GEN']);
  assert.equal(train.stops.length, 3);
  assert.equal(train.stops[0].stationCode, 'BNRS');
  assert.equal(train.stops[0].scheduledDep, '22:15');
  assert.equal(train.stops[0].defaultPlatform, '8');
  assert.equal(train.stops[1].stationCode, 'PRYJ');
  assert.equal(train.stops[1].dayOffset, 1);
  assert.equal(train.stops[2].stationCode, 'NDLS');
  assert.equal(train.stops[2].distanceKm, 758);
  assert.equal(stationMetaMap.BNRS.name, 'Banaras');
  assert.equal(stationMetaMap.BNRS.lat, 25.29926);
});

test('mapLiveStatusToIngestPayload accepts real-time passing stations within route distance', () => {
  const trainFixture = {
    trainNumber: '12302',
    stops: [
      { stationCode: 'NDLS', sequence: 1, distanceKm: 0, defaultPlatform: '16' },
      { stationCode: 'CNB', sequence: 2, distanceKm: 440.4, defaultPlatform: '1' },
    ],
  };

  const passing = mapLiveStatusToIngestPayload(trainFixture, {
    ok: true,
    stationCode: 'ETW',
    stationSequence: 47,
    distanceKm: 302.21,
    reportedDelayMins: 14,
    reportedPlatform: null,
    eventTimestamp: '2026-12-20T14:46:10.000Z',
  });

  assert.equal(passing.matchedLocalStop, true);
  assert.equal(passing.isPassingStation, true);
  assert.equal(passing.payload.stationCode, 'ETW');
  assert.equal(passing.payload.distanceKm, 302.21);
  assert.equal(passing.payload.isPassingStation, true);

  const outOfRange = mapLiveStatusToIngestPayload(trainFixture, {
    ok: true,
    stationCode: 'ZZZ',
    stationSequence: 99,
    distanceKm: 900,
    reportedDelayMins: 5,
    eventTimestamp: '2026-12-20T14:46:10.000Z',
  });

  assert.equal(outOfRange.matchedLocalStop, false);
});

test('fetchStationWeather accepts direct RailRadar lat/lng without geocoding', async () => {
  clearWeatherCache();
  let capturedUrl = '';
  const mockFetch = async (url) => {
    capturedUrl = String(url);
    return {
      ok: true,
      json: async () => ({
        current: {
          time: '2026-12-20T21:00',
          temperature_2m: 15.2,
          relative_humidity_2m: 78,
          visibility: 6500,
          weather_code: 1,
          wind_speed_10m: 8.1,
        },
      }),
    };
  };

  const weather = await fetchStationWeather('BNRS', {
    stationName: 'Banaras',
    latitude: 25.29926,
    longitude: 82.97177,
    fetchImpl: mockFetch,
    forceRefresh: true,
  });

  assert.equal(weather.ok, true);
  assert.equal(weather.fogLevel, 'NONE');
  assert.ok(capturedUrl.includes('latitude=25.29926'));
  assert.ok(capturedUrl.includes('longitude=82.97177'));
});
