import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { DEMO_CORRIDORS, DEMO_STATIONS, DEMO_TRAINS } from '../seed/demoData.js';
import { buildStaticDatasets, isS3Active, syncStaticDatasetsToS3 } from '../services/s3Service.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXPORT_DIR = path.resolve(__dirname, '../seed/s3-export');

async function main() {
  const dryRun = process.argv.includes('--dry-run');

  const datasets = buildStaticDatasets({
    stations: DEMO_STATIONS,
    corridors: DEMO_CORRIDORS,
    trains: DEMO_TRAINS,
  });

  if (dryRun || !isS3Active()) {
    await fs.mkdir(EXPORT_DIR, { recursive: true });
    for (const [filename, content] of Object.entries(datasets)) {
      await fs.writeFile(
        path.join(EXPORT_DIR, filename),
        JSON.stringify(content, null, 2),
        'utf8'
      );
    }
    console.log(
      `[S3-Export] Wrote ${Object.keys(datasets).length} static JSON bundles to ${EXPORT_DIR}`
    );
    if (!isS3Active() && !dryRun) {
      console.log(
        '[S3-Export] AWS_INTEGRATION_ENABLED=true and AWS_S3_BUCKET are not set yet — skipped live S3 upload.'
      );
    }
    return;
  }

  const result = await syncStaticDatasetsToS3({
    stations: DEMO_STATIONS,
    corridors: DEMO_CORRIDORS,
    trains: DEMO_TRAINS,
  });
  console.log('[S3-Sync] Complete:', JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('[S3-Sync] Failed:', err.message);
  process.exit(1);
});
