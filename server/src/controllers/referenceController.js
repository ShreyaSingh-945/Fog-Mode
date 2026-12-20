import Station from '../models/Station.js';
import Train from '../models/Train.js';
import Corridor from '../models/Corridor.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listStations = asyncHandler(async (req, res) => {
  const stations = await Station.find().sort({ code: 1 }).lean();
  res.json({
    ok: true,
    count: stations.length,
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    stations,
  });
});

export const getStationByCode = asyncHandler(async (req, res) => {
  const code = req.params.code.toUpperCase();
  const station = await Station.findOne({ code }).lean();
  if (!station) {
    throw new ApiError(404, `Station not found: ${code}`);
  }
  res.json({ ok: true, station });
});

export const listTrains = asyncHandler(async (req, res) => {
  const { corridorId, liveOnly } = req.query;
  const filter = {};
  if (corridorId) filter.corridorId = corridorId.toUpperCase();
  if (String(liveOnly || '').toLowerCase() === 'true') {
    filter.dataSourceLabel = 'RAILRADAR_LIVE';
  }
  const trains = await Train.find(filter).sort({ trainNumber: 1 }).lean();
  res.json({
    ok: true,
    count: trains.length,
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    trains,
  });
});

export const getTrainByNumber = asyncHandler(async (req, res) => {
  const trainNumber = req.params.trainNumber.trim();
  const train = await Train.findOne({ trainNumber }).lean();
  if (!train) {
    throw new ApiError(404, `Train not found: ${trainNumber}`);
  }
  res.json({ ok: true, train });
});

export const listCorridors = asyncHandler(async (req, res) => {
  const corridors = await Corridor.find().sort({ corridorId: 1 }).lean();
  res.json({ ok: true, count: corridors.length, corridors });
});
