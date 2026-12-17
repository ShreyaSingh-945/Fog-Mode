import Train from '../models/Train.js';
import TrainStatusEvent from '../models/TrainStatusEvent.js';
import { generateSimulatedTrainUpdate } from '../adapters/railwayProviderAdapter.js';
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
    simulatedPayload = await generateSimulatedTrainUpdate(train, latestTrusted);
  }

  const result = await validateAndIngestTrainUpdate(simulatedPayload);

  res.status(201).json({
    ok: true,
    simulatedMode: mode,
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
