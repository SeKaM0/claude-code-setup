// The project's verification steps, shared by the Stop hook and `pnpm verify`.
import { apiDir, clientDir, hasApiEnv, hasNodeModules, mobileDir, projectDir, run } from './common.mjs';

export const checks = {
  'api:lint': {
    areas: ['api'],
    ready: hasApiEnv,
    run: () => run('uv', ['run', 'ruff', 'check', '.'], apiDir),
  },
  'api:format': {
    areas: ['api'],
    ready: hasApiEnv,
    run: () => run('uv', ['run', 'ruff', 'format', '--check', '.'], apiDir),
  },
  'api:test': {
    areas: ['api'],
    ready: hasApiEnv,
    run: () => run('uv', ['run', 'pytest', '-q', '-x'], apiDir, 300_000),
  },
  'client:check': {
    areas: ['api', 'client'],
    ready: () => hasApiEnv() && hasNodeModules(),
    run: () => run('node', ['scripts/generate.mjs', '--check'], clientDir),
  },
  'mobile:typecheck': {
    areas: ['mobile', 'client'],
    ready: hasNodeModules,
    run: () => run('pnpm', ['exec', 'tsc', '--noEmit'], mobileDir, 300_000),
  },
  'mobile:lint': {
    areas: ['mobile'],
    ready: hasNodeModules,
    run: () => run('pnpm', ['exec', 'eslint', '.'], mobileDir, 300_000),
  },
  'mobile:test': {
    areas: ['mobile'],
    ready: hasNodeModules,
    run: () => run('pnpm', ['exec', 'jest', '--ci'], mobileDir, 300_000),
  },
  'scripts:test': {
    areas: ['scripts'],
    // Plain Node with no dependencies, so it can always run.
    ready: () => true,
    run: () => run('node', ['--test', 'scripts/doctor.test.mjs'], projectDir),
  },
};

/** Runs the checks for the given areas. Returns { failures, skipped, passed }. */
export function runChecks(areas) {
  const failures = [];
  const skipped = [];
  const passed = [];
  for (const [name, check] of Object.entries(checks)) {
    if (!check.areas.some((area) => areas.has(area))) continue;
    if (!check.ready()) {
      skipped.push(name);
      continue;
    }
    const result = check.run();
    if (result.ok) passed.push(name);
    else failures.push({ name, output: result.output });
  }
  return { failures, skipped, passed };
}
