import { Router } from 'express';
import {
  getStationByCode,
  getTrainByNumber,
  listCorridors,
  listStations,
  listTrains,
} from '../controllers/referenceController.js';

const router = Router();

router.get('/stations', listStations);
router.get('/stations/:code', getStationByCode);
router.get('/trains', listTrains);
router.get('/trains/:trainNumber', getTrainByNumber);
router.get('/corridors', listCorridors);

export default router;
