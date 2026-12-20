import Journey from '../models/Journey.js';
import Train from '../models/Train.js';
import Station from '../models/Station.js';
import GroupProfile from '../models/GroupProfile.js';
import AlertState from '../models/AlertState.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listJourneys = asyncHandler(async (req, res) => {
  const filter = {};
  if (String(req.query.liveOnly || '').toLowerCase() === 'true') {
    filter.dataSource = 'LIVE';
  }
  const journeys = await Journey.find(filter)
    .populate('groupProfileId')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ ok: true, count: journeys.length, journeys });
});

export const getJourneyById = asyncHandler(async (req, res) => {
  const journey = await Journey.findById(req.params.id).populate('groupProfileId').lean();
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${req.params.id}`);
  }
  const alertState = await AlertState.findOne({ journeyId: journey._id }).lean();
  res.json({ ok: true, journey, alertState });
});

export const createJourney = asyncHandler(async (req, res) => {
  const { title, leg1, leg2, consequenceType, uiModeOverride } = req.body;

  // Verify both trains and interchange station exist in dataset
  const [train1, train2, interchangeStation] = await Promise.all([
    Train.findOne({ trainNumber: leg1.trainNumber.trim() }),
    Train.findOne({ trainNumber: leg2.trainNumber.trim() }),
    Station.findOne({ code: leg1.alightingStation.toUpperCase() }),
  ]);

  if (!train1) {
    throw new ApiError(404, `Leg 1 train not found in timetable: ${leg1.trainNumber}`);
  }
  if (!train2) {
    throw new ApiError(404, `Leg 2 train not found in timetable: ${leg2.trainNumber}`);
  }
  if (!interchangeStation) {
    throw new ApiError(404, `Interchange station not found: ${leg1.alightingStation}`);
  }

  const leg1Boards = train1.stops.some(
    (s) => s.stationCode === leg1.boardingStation.toUpperCase()
  );
  const leg1Alights = train1.stops.some(
    (s) => s.stationCode === leg1.alightingStation.toUpperCase()
  );
  const leg2Boards = train2.stops.some(
    (s) => s.stationCode === leg2.boardingStation.toUpperCase()
  );
  const leg2Dests = train2.stops.some(
    (s) => s.stationCode === leg2.destinationStation.toUpperCase()
  );

  if (!leg1Boards || !leg1Alights) {
    throw new ApiError(
      400,
      `Train ${train1.trainNumber} does not serve ${leg1.boardingStation} → ${leg1.alightingStation}`
    );
  }
  if (!leg2Boards || !leg2Dests) {
    throw new ApiError(
      400,
      `Train ${train2.trainNumber} does not serve ${leg2.boardingStation} → ${leg2.destinationStation}`
    );
  }

  const isLiveJourney =
    train1.dataSourceLabel === 'RAILRADAR_LIVE' &&
    train2.dataSourceLabel === 'RAILRADAR_LIVE';

  const journey = await Journey.create({
    title:
      title ||
      `${leg1.boardingStation.toUpperCase()} → ${leg1.alightingStation.toUpperCase()} → ${leg2.destinationStation.toUpperCase()}`,
    leg1: {
      trainNumber: train1.trainNumber,
      boardingStation: leg1.boardingStation.toUpperCase(),
      alightingStation: leg1.alightingStation.toUpperCase(),
      coach: (leg1.coach || 'B4').toUpperCase(),
      ticketClass: leg1.ticketClass || '3A',
    },
    leg2: {
      trainNumber: train2.trainNumber,
      boardingStation: leg2.boardingStation.toUpperCase(),
      destinationStation: leg2.destinationStation.toUpperCase(),
    },
    consequenceType: consequenceType || 'routine',
    uiModeOverride: uiModeOverride || 'AUTO',
    dataSource: isLiveJourney ? 'LIVE' : 'SIMULATED',
  });

  await AlertState.create({
    journeyId: journey._id,
    currentState: 'SAFE',
    history: [
      {
        fromState: 'SAFE',
        toState: 'SAFE',
        reason: 'Journey created; baseline state SAFE',
        snsPublished: false,
      },
    ],
  });

  res.status(201).json({ ok: true, journey });
});

export const updateJourney = asyncHandler(async (req, res) => {
  const allowedFields = ['title', 'consequenceType', 'uiModeOverride'];
  const updates = {};
  for (const key of allowedFields) {
    if (req.body[key] !== undefined) {
      updates[key] = req.body[key];
    }
  }
  if (req.body.leg1?.coach) {
    updates['leg1.coach'] = req.body.leg1.coach.toUpperCase();
  }
  if (req.body.leg1?.ticketClass) {
    updates['leg1.ticketClass'] = req.body.leg1.ticketClass.toUpperCase();
  }

  const journey = await Journey.findByIdAndUpdate(
    req.params.id,
    { $set: updates },
    { new: true, runValidators: true }
  ).populate('groupProfileId');

  if (!journey) {
    throw new ApiError(404, `Journey not found: ${req.params.id}`);
  }

  res.json({ ok: true, journey });
});

export const deleteJourney = asyncHandler(async (req, res) => {
  const journey = await Journey.findByIdAndDelete(req.params.id);
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${req.params.id}`);
  }
  await Promise.all([
    GroupProfile.deleteOne({ journeyId: journey._id }),
    AlertState.deleteOne({ journeyId: journey._id }),
  ]);

  res.json({ ok: true, deletedId: journey._id });
});
