import { Router } from 'express';
import {
  getTrainStatus,
  ingestTrainUpdate,
  simulateTrainTick,
} from '../controllers/feedController.js';

const router = Router();

router.post('/trains/ingest', ingestTrainUpdate);
router.post('/trains/:trainNumber/simulate-tick', simulateTrainTick);
router.get('/trains/:trainNumber/status', getTrainStatus);
router.get('/trains/:trainNumber/trust', getTrainStatus);

export default router;
