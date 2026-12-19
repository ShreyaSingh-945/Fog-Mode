import { getAwsRegion, isAwsIntegrationEnabled } from '../config/aws.js';

let cachedClient = null;
let cachedRegion = null;

async function getS3Client() {
  const region = getAwsRegion();
  if (cachedClient && cachedRegion === region) {
    return cachedClient;
  }
  const { S3Client } = await import('@aws-sdk/client-s3');
  cachedClient = new S3Client({ region });
  cachedRegion = region;
  return cachedClient;
}

export function isS3Active() {
  return isAwsIntegrationEnabled() && Boolean(process.env.AWS_S3_BUCKET);
}

/**
 * Uploads a JSON object to Amazon S3 using AWS SDK v3.
 * Falls back transparently to LOCAL_SIMULATED when AWS flags/bucket are unset.
 */
export async function uploadJsonToS3({ key, data, cacheControl = 'no-store' }) {
  const bucket = process.env.AWS_S3_BUCKET;

  if (!isS3Active()) {
    return {
      uploaded: false,
      mode: 'LOCAL_SIMULATED',
      bucket: bucket || null,
      key,
      note: 'AWS_INTEGRATION_ENABLED=false or AWS_S3_BUCKET unset; skipped live S3 upload.',
    };
  }

  try {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await getS3Client();
    const body = typeof data === 'string' ? data : JSON.stringify(data, null, 2);

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: 'application/json',
        CacheControl: cacheControl,
      })
    );

    return {
      uploaded: true,
      mode: 'AWS_S3',
      bucket,
      key,
      sizeBytes: Buffer.byteLength(body, 'utf8'),
      note: `Uploaded to s3://${bucket}/${key}`,
    };
  } catch (err) {
    console.warn(`[S3] Upload skipped/failed for ${key}: ${err.message}`);
    return {
      uploaded: false,
      mode: 'S3_FALLBACK',
      bucket,
      key,
      error: err.message,
      note: `S3 fallback (${err.message})`,
    };
  }
}

/**
 * Reads and parses a JSON object from Amazon S3.
 */
export async function getJsonFromS3(key) {
  const bucket = process.env.AWS_S3_BUCKET;
  if (!isS3Active()) {
    return {
      ok: false,
      mode: 'LOCAL_SIMULATED',
      key,
      data: null,
      note: 'S3 inactive locally',
    };
  }

  try {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await getS3Client();
    const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const raw = await response.Body.transformToString('utf8');
    return {
      ok: true,
      mode: 'AWS_S3',
      bucket,
      key,
      data: JSON.parse(raw),
    };
  } catch (err) {
    return {
      ok: false,
      mode: 'S3_ERROR',
      bucket,
      key,
      data: null,
      error: err.message,
    };
  }
}

/**
 * Checks S3 bucket connectivity (used by Phase 9 verification script).
 */
export async function verifyS3BucketAccess() {
  const bucket = process.env.AWS_S3_BUCKET;
  if (!isS3Active()) {
    return {
      ok: false,
      skipped: true,
      reason: 'AWS_INTEGRATION_ENABLED=true and AWS_S3_BUCKET are required',
    };
  }
  const { HeadBucketCommand } = await import('@aws-sdk/client-s3');
  const client = await getS3Client();
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
  return { ok: true, skipped: false, bucket, region: getAwsRegion() };
}

/**
 * Builds the 5 static S3 datasets defined in the Fog Mode 2.0 plan.
 */
export function buildStaticDatasets({ stations = [], corridors = [], trains = [] }) {
  const stationLayouts = {
    schemaVersion: '2.0',
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    generatedAt: new Date().toISOString(),
    stations: stations.map((s) => ({
      code: s.code,
      name: s.name,
      platforms: s.platforms || [],
      footbridges: s.footbridges || [],
      fobCapacityPerMin: s.fobCapacityPerMin,
    })),
  };

  const historicalPlatforms = {
    schemaVersion: '2.0',
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    generatedAt: new Date().toISOString(),
    records: stations.map((s) => ({
      code: s.code,
      name: s.name,
      historicalSwitchRate: s.historicalSwitchRate,
      platformCount: (s.platforms || []).length,
    })),
  };

  const multimodalMatrix = {
    schemaVersion: '2.0',
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    generatedAt: new Date().toISOString(),
    hubs: stations.map((s) => ({
      code: s.code,
      name: s.name,
      modalLinks: s.modalLinks || [],
    })),
  };

  const corridorsGraph = {
    schemaVersion: '2.0',
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    generatedAt: new Date().toISOString(),
    corridors,
  };

  const demoTimetables = {
    schemaVersion: '2.0',
    dataMode: process.env.RAILWAY_DATA_MODE || 'SIMULATED',
    generatedAt: new Date().toISOString(),
    trains,
  };

  return {
    'station-layouts.json': stationLayouts,
    'historical-platforms.json': historicalPlatforms,
    'multimodal-matrix.json': multimodalMatrix,
    'corridors-graph.json': corridorsGraph,
    'demo-timetables.json': demoTimetables,
  };
}

/**
 * Syncs static datasets (station layouts, corridors, timetables, volatility, modal matrix) to S3.
 */
export async function syncStaticDatasetsToS3({ stations, corridors, trains }) {
  const datasets = buildStaticDatasets({ stations, corridors, trains });
  const results = [];
  for (const [key, data] of Object.entries(datasets)) {
    const res = await uploadJsonToS3({
      key,
      data,
      cacheControl: 'public, max-age=300',
    });
    results.push(res);
  }
  return {
    count: results.length,
    uploadedCount: results.filter((r) => r.uploaded).length,
    mode: isS3Active() ? 'AWS_S3' : 'LOCAL_SIMULATED',
    results,
  };
}

/**
 * Uploads a journey's offline contingency bundle (Feature 8) to S3: offline-bundles/{id}.json
 */
export async function uploadOfflineBundleToS3(journeyId, bundle) {
  return uploadJsonToS3({
    key: `offline-bundles/${journeyId}.json`,
    data: bundle,
    cacheControl: 'private, max-age=60',
  });
}

/**
 * Archives raw train telemetry payload to S3: raw-feed-archive/{trainNumber}/{ts}.json
 */
export async function archiveRawFeedEventToS3(eventPayload, trustStatus) {
  if (!isS3Active()) {
    return { uploaded: false, mode: 'LOCAL_SIMULATED' };
  }
  const safeTrain = String(eventPayload.trainNumber || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeTs = new Date().toISOString().replace(/[:.]/g, '-');
  return uploadJsonToS3({
    key: `raw-feed-archive/${safeTrain}/${safeTs}-${trustStatus}.json`,
    data: {
      archivedAt: new Date().toISOString(),
      trustStatus,
      payload: eventPayload,
    },
    cacheControl: 'private, max-age=86400',
  });
}
