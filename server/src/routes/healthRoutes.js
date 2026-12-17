import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';
import User from '../models/User.js';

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
    awsIntegrationEnabled: process.env.AWS_INTEGRATION_ENABLED === 'true',
    database: db,
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /api/auth/me
 * Local dev-safe user profile endpoint (supports Cognito bypass locally so offline/demo never blocks).
 */
router.get('/auth/me', async (req, res, next) => {
  try {
    const demoUser = await User.findOne().lean();
    res.json({
      ok: true,
      authMode: process.env.AWS_INTEGRATION_ENABLED === 'true' ? 'COGNITO' : 'LOCAL_DEMO_BYPASS',
      user: demoUser || {
        name: 'Demo Passenger',
        email: 'demo@fogmode.local',
        ticketClassPref: '3A',
        regretProfile: 'work_critical',
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
