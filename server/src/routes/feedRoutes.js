import { Router } from 'express';
import {
  getLiveTrainStatus,
  getStationLiveBoardController,
  getTrainsBetweenLive,
  getTrainStatus,
  importLiveTrain,
  ingestTrainUpdate,
  searchStationsLive,
  searchTrainsLive,
  simulateTrainTick,
  syncLiveTrainUpdate,
} from '../controllers/feedController.js';

const router = Router();

// RailRadar live discovery & schedule import
router.get('/live/trains/search', searchTrainsLive);
router.get('/live/stations/search', searchStationsLive);
router.get('/live/trains/between', getTrainsBetweenLive);
router.get('/live/stations/:stationCode/board', getStationLiveBoardController);
router.post('/live/trains/:trainNumber/import', importLiveTrain);

// Feed validation & status
router.post('/trains/ingest', ingestTrainUpdate);
router.post('/trains/:trainNumber/simulate-tick', simulateTrainTick);
router.get('/trains/:trainNumber/live', getLiveTrainStatus);
router.post('/trains/:trainNumber/sync-live', syncLiveTrainUpdate);
router.get('/trains/:trainNumber/status', getTrainStatus);
router.get('/trains/:trainNumber/trust', getTrainStatus);

export default router;
