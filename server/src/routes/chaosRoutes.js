import { Router } from 'express';
import {
  getChaosState,
  resetChaos,
  triggerChaos,
} from '../controllers/chaosController.js';

const router = Router();

router.get('/chaos/state', getChaosState);
router.post('/chaos/trigger', triggerChaos);
router.post('/chaos/reset', resetChaos);

export default router;
