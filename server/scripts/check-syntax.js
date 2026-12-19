import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const roots = ['src'];
let checked = 0;
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (entry.isFile() && (path.endsWith('.js') || path.endsWith('.mjs'))) {
      const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
      if (result.status !== 0) {
        process.stderr.write(result.stderr || result.stdout);
        process.exitCode = 1;
      } else checked += 1;
    }
  }
}
for (const dir of roots) await walk(dir);
if (!process.exitCode) console.log(`Syntax check passed: ${checked} backend JavaScript files.`);
