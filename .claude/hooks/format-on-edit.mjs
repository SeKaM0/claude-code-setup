// PostToolUse (Edit|Write): formats and lints the one file Claude just changed.
// Remaining problems go back to Claude through stderr with exit code 2.
import {
  apiDir,
  areaOf,
  hasApiEnv,
  hasNodeModules,
  mobileDir,
  printJson,
  readInput,
  repoPath,
  run,
  tail,
} from './lib/common.mjs';

const input = readInput();
const rel = repoPath(input.tool_input?.file_path, input.cwd);
const area = areaOf(rel);
if (!area) process.exit(0);

function fail(title, output) {
  process.stderr.write(`${title} in ${rel}:\n${tail(output)}\n`);
  process.exit(2);
}

if (area === 'api' && rel.endsWith('.py') && !rel.includes('/alembic/versions/')) {
  if (!hasApiEnv()) process.exit(0);
  const file = rel.slice('apps/api/'.length);
  run('uv', ['run', 'ruff', 'format', file], apiDir, 60_000);
  const lint = run('uv', ['run', 'ruff', 'check', '--fix', '--quiet', file], apiDir, 60_000);
  if (!lint.ok && !lint.missing) fail('Ruff found problems it could not fix', lint.output);

  if (/\/(router|schemas)\.py$/.test(rel) || rel === 'apps/api/app/main.py') {
    printJson({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext:
          'You changed the API surface. When the API change is complete, run `pnpm client:generate` so packages/api-client matches it, then fix any type errors in apps/mobile.',
      },
    });
  }
  process.exit(0);
}

if (area === 'mobile' && /\.(ts|tsx)$/.test(rel) && !rel.endsWith('.d.ts')) {
  if (!hasNodeModules()) process.exit(0);
  const file = rel.slice('apps/mobile/'.length);
  const lint = run('pnpm', ['exec', 'eslint', '--fix', file], mobileDir, 90_000);
  if (!lint.ok && !lint.missing) fail('ESLint found problems it could not fix', lint.output);
}

process.exit(0);
