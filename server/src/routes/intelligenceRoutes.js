import { Router } from 'express';
import {
  evaluateAlternativesEndpoint,
  evaluateCoachRoutingEndpoint,
  evaluateCommitmentEndpoint,
  evaluateJourney,
  evaluateMultiModalEndpoint,
  evaluateRecoveryEndpoint,
  evaluateRegretEndpoint,
  getJourneyAlertsEndpoint,
  getOfflineBundleEndpoint,
  getStationCongestion,
  getStationVolatility,
  getTrainCorridorImpact,
  resetAlternativesLoadEndpoint,
  testSnsAlertEndpoint,
} from '../controllers/intelligenceController.js';
import { validateObjectIdParam } from '../middleware/validateRequest.js';

const router = Router();

router.post('/journeys/:id/evaluate', validateObjectIdParam('id'), evaluateJourney);
router.get('/journeys/:id/alerts', validateObjectIdParam('id'), getJourneyAlertsEndpoint);
router.get('/journeys/:id/offline-bundle', validateObjectIdParam('id'), getOfflineBundleEndpoint);

router.get('/trains/:trainNumber/corridor-impact', getTrainCorridorImpact);
router.get('/stations/:code/volatility', getStationVolatility);
router.get('/stations/:code/congestion', getStationCongestion);

router.post('/evaluate/coach-routing', evaluateCoachRoutingEndpoint);
router.post('/evaluate/recovery', evaluateRecoveryEndpoint);
router.post('/evaluate/alternatives', evaluateAlternativesEndpoint);
router.post('/evaluate/alternatives/reset-load', resetAlternativesLoadEndpoint);
router.post('/evaluate/multimodal', evaluateMultiModalEndpoint);
router.post('/evaluate/regret', evaluateRegretEndpoint);
router.post('/evaluate/commitment', evaluateCommitmentEndpoint);

router.post('/alerts/test-sns', testSnsAlertEndpoint);

export default router;
