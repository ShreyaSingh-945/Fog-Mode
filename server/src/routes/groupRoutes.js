import { Router } from 'express';
import {
  getGroupByJourneyId,
  upsertGroupProfile,
} from '../controllers/groupController.js';
import {
  validateGroupPayload,
  validateObjectIdParam,
} from '../middleware/validateRequest.js';

const router = Router();

router.post('/groups', validateGroupPayload, upsertGroupProfile);
router.get('/groups/:journeyId', validateObjectIdParam('journeyId'), getGroupByJourneyId);
router.put(
  '/groups/:journeyId',
  validateObjectIdParam('journeyId'),
  validateGroupPayload,
  upsertGroupProfile
);

export default router;
