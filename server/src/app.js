import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import healthRoutes from './routes/healthRoutes.js';
import referenceRoutes from './routes/referenceRoutes.js';
import journeyRoutes from './routes/journeyRoutes.js';
import groupRoutes from './routes/groupRoutes.js';
import chaosRoutes from './routes/chaosRoutes.js';
import feedRoutes from './routes/feedRoutes.js';
import intelligenceRoutes from './routes/intelligenceRoutes.js';
import awsRoutes from './routes/awsRoutes.js';
import weatherRoutes from './routes/weatherRoutes.js';

const app = express();

function getAllowedOrigins() {
  return (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

// Enable CORS for local React dev/preview servers and configured production origins
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (getAllowedOrigins().includes(origin)) return callback(null, true);
      if (
        process.env.NODE_ENV !== 'production' &&
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);

app.use(express.json());
app.use(morgan('dev'));

// Root API banner
app.get('/', (req, res) => {
  const dataMode = process.env.RAILWAY_DATA_MODE || 'SIMULATED';
  res.json({
    name: 'Fog Mode 2.0 API',
    status: 'running',
    dataMode,
    notice:
      dataMode === 'LIVE'
        ? 'Live railway provider (RailRadar) enabled with simulated fallback; Open-Meteo weather enabled.'
        : 'Simulated railway data mode enabled for hackathon prototype; Open-Meteo weather available.',
  });
});

app.use('/api', healthRoutes);
app.use('/api', referenceRoutes);
app.use('/api', journeyRoutes);
app.use('/api', groupRoutes);
app.use('/api', chaosRoutes);
app.use('/api', feedRoutes);
app.use('/api', intelligenceRoutes);
app.use('/api', awsRoutes);
app.use('/api', weatherRoutes);

// 404 fallback
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error('[API Error]', err.message);

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ ok: false, error: 'Validation failed', details: messages });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ ok: false, error: `Invalid identifier: ${err.value}` });
  }

  if (err.code === 11000) {
    return res.status(409).json({ ok: false, error: 'Duplicate resource already exists' });
  }

  res.status(err.status || 500).json({
    ok: false,
    error: err.message || 'Internal server error',
    ...(err.details ? { details: err.details } : {}),
  });
});

export default app;
