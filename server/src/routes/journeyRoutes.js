import { Router } from 'express';
import {
  createJourney,
  deleteJourney,
  getJourneyById,
  listJourneys,
  updateJourney,
} from '../controllers/journeyController.js';
import {
  validateJourneyPayload,
  validateObjectIdParam,
} from '../middleware/validateRequest.js';

const router = Router();

router.get('/journeys', listJourneys);
router.post('/journeys', validateJourneyPayload, createJourney);
router.get('/journeys/:id', validateObjectIdParam('id'), getJourneyById);
router.patch('/journeys/:id', validateObjectIdParam('id'), updateJourney);
router.delete('/journeys/:id', validateObjectIdParam('id'), deleteJourney);

export default router;
