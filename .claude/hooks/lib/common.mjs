// Shared helpers for Claude Code hooks. Plain Node, no dependencies, works on
// Windows, macOS and Linux.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

export const projectDir = resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());
export const apiDir = resolve(projectDir, 'apps/api');
export const mobileDir = resolve(projectDir, 'apps/mobile');
export const clientDir = resolve(projectDir, 'packages/api-client');

/** Reads the hook input JSON from stdin. Returns {} when there is none. */
export function readInput() {
  try {
    const raw = readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Path relative to the repo root with forward slashes, or null when outside it. */
export function repoPath(filePath, cwd = projectDir) {
  if (!filePath) return null;
  const absolute = isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
  const rel = relative(projectDir, absolute).replace(/\\/g, '/');
  return rel.startsWith('..') ? null : rel;
}

/** Which project a repo-relative path belongs to. */
export function areaOf(rel) {
  if (!rel) return null;
  if (rel.startsWith('apps/api/')) return 'api';
  if (rel.startsWith('apps/mobile/')) return 'mobile';
  if (rel.startsWith('packages/api-client/')) return 'client';
  if (rel.startsWith('scripts/')) return 'scripts';
  return null;
}

export function run(command, args, cwd, timeoutMs = 120_000) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    timeout: timeoutMs,
    // pnpm, npx and uv are .cmd or .exe shims on Windows and need a shell there.
    shell: process.platform === 'win32',
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  return { ok: result.status === 0, output, missing: result.error?.code === 'ENOENT' };
}

export const hasApiEnv = () => existsSync(resolve(apiDir, '.venv'));
export const hasNodeModules = () => existsSync(resolve(projectDir, 'node_modules'));

/** Keeps the tail of long tool output so the message to Claude stays readable. */
export function tail(text, lines = 40) {
  const all = text.split('\n');
  return all.length <= lines ? text : `…\n${all.slice(-lines).join('\n')}`;
}

export function printJson(value) {
  process.stdout.write(JSON.stringify(value));
}
