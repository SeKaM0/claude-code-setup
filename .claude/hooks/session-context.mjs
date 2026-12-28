// SessionStart: tells Claude the state of the workspace so it does not have to
// discover it. Plain stdout from this event is added to Claude's context.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { apiDir, hasApiEnv, hasNodeModules, mobileDir, projectDir, run } from './lib/common.mjs';

const lines = [];
const branch = run('git', ['branch', '--show-current'], projectDir, 10_000);
if (branch.ok && branch.output) lines.push(`Git branch: ${branch.output}`);

const setup = [];
if (!hasNodeModules()) setup.push('`pnpm install` at the repo root');
if (!hasApiEnv()) setup.push('`uv sync` in apps/api');
if (!existsSync(resolve(apiDir, '.env'))) setup.push('copy apps/api/.env.example to apps/api/.env');
if (!existsSync(resolve(mobileDir, '.env'))) setup.push('copy apps/mobile/.env.example to apps/mobile/.env');
if (setup.length > 0) {
  lines.push(`Setup not finished, so some checks are skipped until the user runs: ${setup.join('; ')}.`);
}

lines.push(
  'Product scope and data model: docs/architecture.md. Read it before designing a feature.',
  'Work on apps/api follows apps/api/CLAUDE.md, work on apps/mobile follows apps/mobile/CLAUDE.md.',
);

process.stdout.write(lines.join('\n'));
