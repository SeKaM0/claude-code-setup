// Prints how often each skill and subagent was used, from .claude/logs/usage.jsonl.
import { existsSync, readFileSync } from 'node:fs';

const file = '.claude/logs/usage.jsonl';
if (!existsSync(file)) {
  console.log('No usage logged yet.');
  process.exit(0);
}
const counts = new Map();
for (const raw of readFileSync(file, 'utf8').split('\n')) {
  if (!raw.trim()) continue;
  try {
    const { kind, name } = JSON.parse(raw);
    const key = `${kind}\t${name}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  } catch {
    // skip a broken line
  }
}
const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]);
for (const [key, n] of rows) console.log(`${String(n).padStart(5)}  ${key}`);
