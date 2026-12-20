import Train from '../models/Train.js';
import TrainStatusEvent from '../models/TrainStatusEvent.js';
import {
  fetchLiveTrainStatus,
  fetchStationLiveBoard,
  fetchTrainsBetweenStations,
  getRailwayProviderStatus,
  getTrainUpdateWithFallback,
  mapLiveStatusToIngestPayload,
  searchLiveStations,
  searchLiveTrains,
} from '../adapters/railwayProviderAdapter.js';
import { importTrainFromRailRadar } from '../services/trainImportService.js';
import {
  getTrainTrustSnapshot,
  validateAndIngestTrainUpdate,
} from '../services/feedValidationService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const ingestTrainUpdate = asyncHandler(async (req, res) => {
  const result = await validateAndIngestTrainUpdate(req.body);
  res.status(201).json({
    ok: true,
    ...result,
  });
});

export const searchTrainsLive = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = req.query.limit ? Number(req.query.limit) : 15;
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';

  const result = await searchLiveTrains(q, { limit, forceRefresh });
  const statusCode = result.ok ? 200 : result.source === 'UNCONFIGURED' ? 503 : 502;
  res.status(statusCode).json({
    provider: getRailwayProviderStatus(),
    ...result,
  });
});

export const searchStationsLive = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const limit = req.query.limit ? Number(req.query.limit) : 10;
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';

  const result = await searchLiveStations(q, { limit, forceRefresh });
  const statusCode = result.ok ? 200 : result.source === 'UNCONFIGURED' ? 503 : 502;
  res.status(statusCode).json({
    provider: getRailwayProviderStatus(),
    ...result,
  });
});

export const getTrainsBetweenLive = asyncHandler(async (req, res) => {
  const from = String(req.query.from || '').toUpperCase().trim();
  const to = String(req.query.to || '').toUpperCase().trim();
  const date = req.query.date ? String(req.query.date).trim() : undefined;
  const live = String(req.query.live || 'true').toLowerCase() !== 'false';
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';

  if (!from || !to) {
    throw new ApiError(400, 'Both "from" and "to" station codes are required');
  }

  const result = await fetchTrainsBetweenStations(from, to, { date, live, forceRefresh });
  const statusCode = result.ok ? 200 : result.source === 'UNCONFIGURED' ? 503 : 502;
  res.status(statusCode).json({
    provider: getRailwayProviderStatus(),
    ...result,
  });
});

export const getStationLiveBoardController = asyncHandler(async (req, res) => {
  const stationCode = req.params.stationCode.toUpperCase().trim();
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';

  const result = await fetchStationLiveBoard(stationCode, { forceRefresh });
  const statusCode = result.ok ? 200 : result.source === 'UNCONFIGURED' ? 503 : 502;
  res.status(statusCode).json({
    provider: getRailwayProviderStatus(),
    ...result,
  });
});

export const importLiveTrain = asyncHandler(async (req, res) => {
  const trainNumber = req.params.trainNumber.trim();
  const forceRefresh = String(req.query.refresh || req.body?.refresh || '').toLowerCase() === 'true';

  const result = await importTrainFromRailRadar(trainNumber, { forceRefresh });
  if (!result.ok) {
    return res.status(result.status || 502).json({
      ok: false,
      provider: getRailwayProviderStatus(),
      error: result.error,
      source: result.source,
    });
  }

  res.status(result.cachedInDb ? 200 : 201).json({
    provider: getRailwayProviderStatus(),
    ...result,
  });
});

export const getLiveTrainStatus = asyncHandler(async (req, res) => {
  const trainNumber = req.params.trainNumber.trim();
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';

  const live = await fetchLiveTrainStatus(trainNumber, { forceRefresh });
  const statusCode = live.ok ? 200 : live.source === 'UNCONFIGURED' ? 503 : 502;

  res.status(statusCode).json({
    provider: getRailwayProviderStatus(),
    ...live,
  });
});

export const syncLiveTrainUpdate = asyncHandler(async (req, res) => {
  const trainNumber = req.params.trainNumber.trim();
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';

  const train = await Train.findOne({ trainNumber }).lean();
  if (!train) {
    throw new ApiError(404, `Train not found: ${trainNumber}`);
  }

  const live = await fetchLiveTrainStatus(trainNumber, { forceRefresh });
  if (!live.ok) {
    const statusCode = live.source === 'UNCONFIGURED' ? 503 : 502;
    return res.status(statusCode).json({
      ok: false,
      ingested: false,
      provider: getRailwayProviderStatus(),
      liveStatus: live,
      error: live.error,
    });
  }

  const mapped = mapLiveStatusToIngestPayload(train, live);
  if (!mapped.matchedLocalStop) {
    const snapshot = await getTrainTrustSnapshot(trainNumber);
    return res.status(200).json({
      ok: true,
      ingested: false,
      reason: mapped.reason,
      provider: getRailwayProviderStatus(),
      liveStatus: live,
      ...snapshot,
    });
  }

  const result = await validateAndIngestTrainUpdate(mapped.payload);
  res.status(201).json({
    ok: true,
    ingested: true,
    provider: getRailwayProviderStatus(),
    liveStatus: live,
    ...result,
  });
});

export const simulateTrainTick = asyncHandler(async (req, res) => {
  const trainNumber = req.params.trainNumber.trim();
  const mode = req.body?.mode || 'NORMAL';

  const train = await Train.findOne({ trainNumber }).lean();
  if (!train) {
    throw new ApiError(404, `Train not found: ${trainNumber}`);
  }

  const latestTrusted = await TrainStatusEvent.findOne({
    trainNumber,
    trustStatus: 'TRUSTED',
  })
    .sort({ eventTimestamp: -1, createdAt: -1 })
    .lean();

  let simulatedPayload;
  let usedFallback = false;
  let fallbackReason = null;

  if (mode === 'GHOST_JUMP') {
    const lastStop = train.stops[train.stops.length - 1];
    simulatedPayload = {
      trainNumber,
      stationCode: lastStop.stationCode,
      stationSequence: lastStop.sequence,
      distanceKm: lastStop.distanceKm + 300,
      reportedDelayMins: (latestTrusted?.reportedDelayMins || 5) + 12,
      reportedPlatform: lastStop.defaultPlatform,
      eventTimestamp: new Date().toISOString(),
      source: 'CHAOS_INJECTOR',
    };
  } else if (mode === 'OUT_OF_ORDER') {
    simulatedPayload = {
      trainNumber,
      stationCode: train.stops[0].stationCode,
      stationSequence: 1,
      distanceKm: 0,
      reportedDelayMins: 2,
      reportedPlatform: train.stops[0].defaultPlatform,
      eventTimestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      source: 'CHAOS_INJECTOR',
    };
  } else {
    const updateResult = await getTrainUpdateWithFallback(train, latestTrusted);
    simulatedPayload = updateResult.payload;
    usedFallback = updateResult.usedFallback;
    fallbackReason = updateResult.fallbackReason;
  }

  const result = await validateAndIngestTrainUpdate(simulatedPayload);

  res.status(201).json({
    ok: true,
    simulatedMode: mode,
    usedFallback,
    ...(fallbackReason ? { fallbackReason } : {}),
    ...result,
  });
});

export const getTrainStatus = asyncHandler(async (req, res) => {
  const trainNumber = req.params.trainNumber.trim();
  const train = await Train.findOne({ trainNumber }).lean();
  if (!train) {
    throw new ApiError(404, `Train not found: ${trainNumber}`);
  }

  const snapshot = await getTrainTrustSnapshot(trainNumber);
  res.json({
    ok: true,
    ...snapshot,
  });
});
