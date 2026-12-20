import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';
import { getAwsServiceStatus } from '../config/aws.js';
import { optionalCognitoAuth } from '../middleware/cognitoAuth.js';
import { getRailwayProviderStatus } from '../adapters/railwayProviderAdapter.js';
import { getWeatherProviderStatus } from '../services/weatherService.js';
import User from '../models/User.js';

const router = Router();

/**
 * GET /api/health
 * Reports backend availability, database connectivity, data mode, and Phase 9 AWS readiness.
 */
router.get('/health', (req, res) => {
  const db = getDatabaseStatus();
  const aws = getAwsServiceStatus();

  res.status(200).json({
    ok: true,
    service: 'fogmode-2.0-api',
    environment: process.env.NODE_ENV || 'development',
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    integrations: {
      railway: getRailwayProviderStatus(),
      weather: getWeatherProviderStatus(),
    },
    awsIntegrationEnabled: aws.enabled,
    aws,
    database: db,
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /api/auth/me
 * Returns authenticated Amazon Cognito user (when valid Bearer JWT is supplied & enabled),
 * or falls back cleanly to local demo bypass so offline/local testing never blocks.
 */
router.get('/auth/me', optionalCognitoAuth, async (req, res, next) => {
  try {
    if (req.user) {
      return res.json({
        ok: true,
        authMode: req.auth.mode,
        authenticated: true,
        user: req.user,
      });
    }

    const demoUser = await User.findOne().lean();
    res.json({
      ok: true,
      authMode: req.auth?.mode || 'LOCAL_DEMO_BYPASS',
      authenticated: false,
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
