import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';

const router = Router();

/**
 * GET /api/health
 * Reports backend availability, database connectivity, and active data mode.
 */
router.get('/health', (req, res) => {
  const db = getDatabaseStatus();

  res.status(200).json({
    ok: true,
    service: 'fogmode-2.0-api',
    environment: process.env.NODE_ENV || 'development',
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    database: db,
    timestamp: new Date().toISOString(),
  });
});

export default router;
