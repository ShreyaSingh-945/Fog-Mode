import Station from '../models/Station.js';
import Corridor from '../models/Corridor.js';
import Train from '../models/Train.js';
import { getAwsServiceStatus } from '../config/aws.js';
import { syncStaticDatasetsToS3 } from '../services/s3Service.js';
import { invokeFeedIngestLambda } from '../services/lambdaService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAwsStatusEndpoint = asyncHandler(async (req, res) => {
  res.json({
    ok: true,
    aws: getAwsServiceStatus(),
    timestamp: new Date().toISOString(),
  });
});

export const syncStaticS3Endpoint = asyncHandler(async (req, res) => {
  const [stations, corridors, trains] = await Promise.all([
    Station.find().sort({ code: 1 }).lean(),
    Corridor.find().sort({ corridorId: 1 }).lean(),
    Train.find().sort({ trainNumber: 1 }).lean(),
  ]);

  const result = await syncStaticDatasetsToS3({ stations, corridors, trains });
  res.json({
    ok: true,
    ...result,
  });
});

export const testLambdaIngestEndpoint = asyncHandler(async (req, res) => {
  const payload = req.body || {
    trainNumber: '12302',
    stationCode: 'CNB',
    stationSequence: 3,
    distanceKm: 440,
    reportedDelayMins: 12,
    reportedPlatform: '4',
    eventTimestamp: new Date().toISOString(),
    source: 'PHASE9_LAMBDA_TEST',
  };

  const train = await Train.findOne({ trainNumber: String(payload.trainNumber || '12302') }).lean();
  const result = await invokeFeedIngestLambda({
    rawPayload: payload,
    trainStops: train?.stops || [],
    latestTrusted: null,
    duplicateHashExists: false,
  });

  res.json({
    ok: true,
    ...result,
  });
});
