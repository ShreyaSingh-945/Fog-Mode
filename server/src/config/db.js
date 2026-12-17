import mongoose from 'mongoose';

/**
 * Connects to MongoDB Atlas using MONGODB_URI from environment variables.
 * Never crashes silently; logs clear connection status for local debugging.
 */
export async function connectDatabase() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri || mongoUri.includes('<db_username>')) {
    console.warn(
      '[DB] MONGODB_URI is not configured yet in server/.env. Running without active DB connection.'
    );
    return { connected: false, reason: 'MONGODB_URI missing or still has placeholders' };
  }

  try {
    const dbName = process.env.MONGODB_DB_NAME || 'fogmode';
    const conn = await mongoose.connect(mongoUri, {
      dbName,
      serverSelectionTimeoutMS: 12000,
    });
    console.log(`[DB] MongoDB Atlas connected: ${conn.connection.host}/${conn.connection.name}`);
    return { connected: true, host: conn.connection.host, name: conn.connection.name };
  } catch (error) {
    console.error(`[DB] MongoDB connection failed: ${error.message}. Retrying in 5s...`);
    setTimeout(() => {
      connectDatabase();
    }, 5000);
    return { connected: false, reason: error.message };
  }
}

export function getDatabaseStatus() {
  const stateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    state: stateMap[readyState] || 'unknown',
    readyState,
    dbName: readyState === 1 ? mongoose.connection.name : null,
  };
}
