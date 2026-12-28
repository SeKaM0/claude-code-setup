// Logs which skills and subagents are used, so you can see what is popular and
// what never triggers. Appends one JSON line per use to .claude/logs/usage.jsonl
// (gitignored). Never blocks: any error is swallowed.
import { appendFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { projectDir, readInput } from './lib/common.mjs';

try {
  const input = readInput();
  const tool = input.tool_name;
  const args = input.tool_input || {};
  let kind = null;
  let name = null;
  if (tool === 'Skill') {
    kind = 'skill';
    name = args.skill || args.command || args.name || null;
  } else if (tool === 'Agent' || tool === 'Task') {
    kind = 'agent';
    name = args.subagent_type || 'general-purpose';
  }
  if (kind && name) {
    const dir = resolve(projectDir, '.claude/logs');
    mkdirSync(dir, { recursive: true });
    const line = { at: new Date().toISOString(), kind, name, session: input.session_id || null };
    appendFileSync(resolve(dir, 'usage.jsonl'), JSON.stringify(line) + '\n');
  }
} catch {
  // logging must never get in the way
}
process.exit(0);
