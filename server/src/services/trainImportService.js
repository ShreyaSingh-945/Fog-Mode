import Train from '../models/Train.js';
import Station from '../models/Station.js';
import { fetchLiveTrainSchedule } from '../adapters/railwayProviderAdapter.js';

/**
 * Imports a real Indian Railways train schedule from RailRadar into MongoDB.
 * Reuses already-imported live records to protect the RailRadar free-tier quota
 * unless forceRefresh is explicitly requested.
 */
export async function importTrainFromRailRadar(trainNumber, options = {}) {
  const normalized = String(trainNumber || '').trim();
  const forceRefresh = Boolean(options.forceRefresh);

  if (!normalized) {
    return { ok: false, status: 400, error: 'trainNumber is required' };
  }

  if (!forceRefresh) {
    const existing = await Train.findOne({
      trainNumber: normalized,
      dataSourceLabel: 'RAILRADAR_LIVE',
    }).lean();

    if (existing) {
      return {
        ok: true,
        cachedInDb: true,
        train: existing,
        createdStations: 0,
        rateLimit: null,
      };
    }
  }

  const scheduleRes = await fetchLiveTrainSchedule(normalized, { forceRefresh });
  if (!scheduleRes.ok) {
    return {
      ok: false,
      status: scheduleRes.source === 'UNCONFIGURED' ? 503 : 502,
      error: scheduleRes.error,
      source: scheduleRes.source,
      rateLimit: scheduleRes.rateLimit || null,
    };
  }

  const { train: normalizedTrain, stationMetaMap } = scheduleRes;

  // Upsert the real train schedule into MongoDB
  const savedTrain = await Train.findOneAndUpdate(
    { trainNumber: normalizedTrain.trainNumber },
    { $set: normalizedTrain },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  // Ensure every stop's station exists in MongoDB with real RailRadar lat/lng
  // (never overwriting curated FOB/crowd/modal geometry on existing stations)
  const stopCodes = Object.keys(stationMetaMap);
  const existingStations = await Station.find(
    { code: { $in: stopCodes } },
    { code: 1, latitude: 1, longitude: 1 }
  ).lean();
  const existingMap = new Map(existingStations.map((s) => [s.code, s]));

  const coordUpdates = [];
  const newStationDocs = [];

  for (const code of stopCodes) {
    const meta = stationMetaMap[code];
    const existing = existingMap.get(code);

    if (existing) {
      if (
        meta.lat !== null &&
        meta.lng !== null &&
        (existing.latitude === null || existing.latitude === undefined || existing.longitude === null || existing.longitude === undefined)
      ) {
        coordUpdates.push({
          updateOne: {
            filter: { code },
            update: { $set: { latitude: meta.lat, longitude: meta.lng } },
          },
        });
      }
      continue;
    }

    newStationDocs.push({
      code,
      name: meta.name || code,
      totalPlatforms: 6,
      platformLengthMeters: 550,
      footbridges: [
        {
          name: 'Central FOB',
          coachIndexPosition: 9,
          capacityPerMin: 45,
          exitGateName: 'Main Exit',
        },
      ],
      historicalSwitchRate: 0.2,
      platformVolatilityScore: 30,
      fobCapacityPerMin: 45,
      crowdBaseline: 1.0,
      latitude: meta.lat ?? null,
      longitude: meta.lng ?? null,
      modalLinks: [],
      dataDisclaimer:
        'Station created from live RailRadar coordinates with default platform/FOB estimates (not official IR survey data)',
    });
  }

  if (coordUpdates.length > 0) {
    await Station.bulkWrite(coordUpdates).catch(() => {});
  }

  if (newStationDocs.length > 0) {
    await Station.insertMany(newStationDocs, { ordered: false }).catch(() => {
      // Ignore concurrent duplicate key inserts
    });
  }

  return {
    ok: true,
    cachedInDb: false,
    train: savedTrain,
    createdStations: newStationDocs.length,
    rateLimit: scheduleRes.rateLimit || null,
  };
}
