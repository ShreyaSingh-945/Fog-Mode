import { Router } from 'express';
import {
  evaluateCoachRoutingEndpoint,
  evaluateJourney,
  evaluateRecoveryEndpoint,
  getStationCongestion,
  getStationVolatility,
  getTrainCorridorImpact,
} from '../controllers/intelligenceController.js';
import { validateObjectIdParam } from '../middleware/validateRequest.js';

const router = Router();

router.post('/journeys/:id/evaluate', validateObjectIdParam('id'), evaluateJourney);
router.get('/trains/:trainNumber/corridor-impact', getTrainCorridorImpact);
router.get('/stations/:code/volatility', getStationVolatility);
router.get('/stations/:code/congestion', getStationCongestion);
router.post('/evaluate/coach-routing', evaluateCoachRoutingEndpoint);
router.post('/evaluate/recovery', evaluateRecoveryEndpoint);

export default router;
