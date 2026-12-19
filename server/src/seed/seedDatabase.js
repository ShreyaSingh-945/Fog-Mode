import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import User from '../models/User.js';
import Station from '../models/Station.js';
import Corridor from '../models/Corridor.js';
import Train from '../models/Train.js';
import TrainStatusEvent from '../models/TrainStatusEvent.js';
import Journey from '../models/Journey.js';
import GroupProfile from '../models/GroupProfile.js';
import AlertState from '../models/AlertState.js';
import AlternativeLoadTracker from '../models/AlternativeLoadTracker.js';
import ChaosScenario from '../models/ChaosScenario.js';
import {
  DEMO_CORRIDORS,
  DEMO_STATIONS,
  DEMO_TRAINS,
  DEMO_USERS,
  INITIAL_LOAD_TRACKER,
  INITIAL_TRUSTED_EVENTS,
} from './demoData.js';

dotenv.config();

export async function runSeed({ forceReset = true } = {}) {
  if (mongoose.connection.readyState !== 1) {
    const res = await connectDatabase();
    if (!res.connected) {
      throw new Error(`Cannot seed without database connection: ${res.reason}`);
    }
  }

  if (forceReset) {
    await Promise.all([
      User.deleteMany({}),
      Station.deleteMany({}),
      Corridor.deleteMany({}),
      Train.deleteMany({}),
      TrainStatusEvent.deleteMany({}),
      Journey.deleteMany({}),
      GroupProfile.deleteMany({}),
      AlertState.deleteMany({}),
      AlternativeLoadTracker.deleteMany({}),
      ChaosScenario.deleteMany({}),
    ]);
  }

  const [users, stations, corridors, trains] = await Promise.all([
    User.insertMany(DEMO_USERS),
    Station.insertMany(DEMO_STATIONS),
    Corridor.insertMany(DEMO_CORRIDORS),
    Train.insertMany(DEMO_TRAINS),
  ]);

  await TrainStatusEvent.insertMany(INITIAL_TRUSTED_EVENTS);
  await AlternativeLoadTracker.insertMany(INITIAL_LOAD_TRACKER);
  await ChaosScenario.create({ scenarioKey: 'ACTIVE_DEMO' });

  const defaultJourney = await Journey.create({
    userId: users[0]._id,
    title: 'New Delhi → Kanpur → Prayagraj (Winter Fog Demo)',
    leg1: {
      trainNumber: '12302',
      boardingStation: 'NDLS',
      alightingStation: 'CNB',
      coach: 'B4',
      ticketClass: '3A',
    },
    leg2: {
      trainNumber: '12418',
      boardingStation: 'CNB',
      destinationStation: 'PRYJ',
    },
    consequenceType: 'work_critical',
  });

  const defaultGroup = await GroupProfile.create({
    journeyId: defaultJourney._id,
    groupName: 'Family Group (Default)',
    members: [
      { name: 'Aarav', walkSpeedFactor: 1.0, luggageCount: 1, mobilityFlag: 'NONE' },
      { name: 'Dadi Ji', walkSpeedFactor: 0.6, luggageCount: 1, mobilityFlag: 'ELDERLY' },
    ],
    computedSlowestWalkMins: 8,
    regroupOverheadMins: 2,
  });

  defaultJourney.groupProfileId = defaultGroup._id;
  await defaultJourney.save();

  await AlertState.create({
    journeyId: defaultJourney._id,
    currentState: 'SAFE',
    history: [
      {
        fromState: 'SAFE',
        toState: 'SAFE',
        reason: 'Initial baseline journey created',
        snsPublished: false,
      },
    ],
  });

  // Demo Journey 2: Lucknow branch solo commuter (fast walk, no elderly bottleneck)
  const lucknowJourney = await Journey.create({
    userId: users[0]._id,
    title: 'New Delhi → Kanpur → Lucknow (Fast Solo Demo)',
    leg1: {
      trainNumber: '12560',
      boardingStation: 'NDLS',
      alightingStation: 'CNB',
      coach: 'B2',
      ticketClass: '3A',
    },
    leg2: {
      trainNumber: '12180',
      boardingStation: 'CNB',
      destinationStation: 'LKO',
    },
    consequenceType: 'routine',
  });

  const soloGroup = await GroupProfile.create({
    journeyId: lucknowJourney._id,
    groupName: 'Solo Commuter',
    members: [
      { name: 'Riya Verma', walkSpeedFactor: 1.15, luggageCount: 0, mobilityFlag: 'NONE' },
    ],
    computedSlowestWalkMins: 4,
    regroupOverheadMins: 0,
  });
  lucknowJourney.groupProfileId = soloGroup._id;
  await lucknowJourney.save();

  await AlertState.create({
    journeyId: lucknowJourney._id,
    currentState: 'SAFE',
    history: [
      {
        fromState: 'SAFE',
        toState: 'SAFE',
        reason: 'Solo Lucknow corridor baseline created',
        snsPublished: false,
      },
    ],
  });

  // Demo Journey 3: Rear coach + Unreserved (GN) ticket + Flight-link urgency (showcases F2, F9, F10)
  const unreservedJourney = await Journey.create({
    userId: users[0]._id,
    title: 'New Delhi → Kanpur → Prayagraj (Rear Coach / GN Filter Demo)',
    leg1: {
      trainNumber: '12302',
      boardingStation: 'NDLS',
      alightingStation: 'CNB',
      coach: 'S7',
      ticketClass: 'GN',
    },
    leg2: {
      trainNumber: '12418',
      boardingStation: 'CNB',
      destinationStation: 'PRYJ',
    },
    consequenceType: 'flight_link',
  });

  const familyGroupLarge = await GroupProfile.create({
    journeyId: unreservedJourney._id,
    groupName: 'Group of 4 with Heavy Luggage',
    members: [
      { name: 'Vikram', walkSpeedFactor: 1.0, luggageCount: 2, mobilityFlag: 'HEAVY_BAGS' },
      { name: 'Meera', walkSpeedFactor: 0.9, luggageCount: 1, mobilityFlag: 'NONE' },
      { name: 'Nana Ji', walkSpeedFactor: 0.55, luggageCount: 0, mobilityFlag: 'ELDERLY' },
      { name: 'Kabir', walkSpeedFactor: 0.85, luggageCount: 1, mobilityFlag: 'CHILD' },
    ],
    computedSlowestWalkMins: 11,
    regroupOverheadMins: 4,
  });
  unreservedJourney.groupProfileId = familyGroupLarge._id;
  await unreservedJourney.save();

  await AlertState.create({
    journeyId: unreservedJourney._id,
    currentState: 'SAFE',
    history: [
      {
        fromState: 'SAFE',
        toState: 'SAFE',
        reason: 'Unreserved / high-urgency flight-link demo journey created',
        snsPublished: false,
      },
    ],
  });

  return {
    users: users.length,
    stations: stations.length,
    corridors: corridors.length,
    trains: trains.length,
    journeys: 3,
  };
}

// Allow running directly via `npm run seed`
const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('seedDatabase.js');
if (isDirectRun) {
  runSeed({ forceReset: true })
    .then((summary) => {
      console.log('[Seed] Fog Mode 2.0 demo dataset seeded successfully:', summary);
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed] Failed:', err.message);
      process.exit(1);
    });
}
