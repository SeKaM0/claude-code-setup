// Stop: before Claude finishes a turn, runs the checks for the projects it
// touched. A failure sends Claude back to fix it. Unchanged work that already
// passed is not checked twice.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { runChecks } from './lib/checks.mjs';
import { areaOf, printJson, projectDir, readInput, run, tail } from './lib/common.mjs';

const input = readInput();
// Claude is already continuing because of this hook: do not loop.
if (input.stop_hook_active) process.exit(0);

const status = run('git', ['status', '--porcelain', '--untracked-files=all'], projectDir, 15_000);
if (!status.ok || !status.output) process.exit(0);

const files = status.output
  .split('\n')
  // Lines look like ` M path`, `?? path` or `R  old -> new`. The helper trims the
  // output, so the status column is matched instead of cut at a fixed width.
  .map((line) => line.replace(/^\s*[A-Z?!]{1,2}\s+/, '').split(' -> ').pop().replace(/^"|"$/g, ''))
  .filter(Boolean);
const areas = new Set(files.map(areaOf).filter(Boolean));
if (areas.size === 0) process.exit(0);

// Signature of the working tree: the changed files and when they last changed.
const signature = createHash('sha1')
  .update(
    files
      .map((file) => {
        const path = resolve(projectDir, file);
        return `${file}:${existsSync(path) ? statSync(path).mtimeMs : 'deleted'}`;
      })
      .join('\n'),
  )
  .digest('hex');
const cacheDir = join(tmpdir(), 'fitness-coach-claude');
const cacheFile = join(cacheDir, `${createHash('sha1').update(projectDir).digest('hex')}.txt`);
if (existsSync(cacheFile) && readFileSync(cacheFile, 'utf8') === signature) process.exit(0);

const { failures } = runChecks(areas);
if (failures.length === 0) {
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(cacheFile, signature);
  process.exit(0);
}

printJson({
  decision: 'block',
  reason:
    `Verification failed for the files you changed. Fix these before finishing, or tell the user plainly why you cannot.\n\n` +
    failures.map(({ name, output }) => `## ${name}\n${tail(output, 30)}`).join('\n\n'),
});
