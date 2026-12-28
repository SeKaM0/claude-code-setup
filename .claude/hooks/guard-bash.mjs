// PreToolUse (Bash): stops commands that bypass the project's tooling or are
// hard to undo. `ask` hands the decision to the user instead of blocking.
import { printJson, readInput } from './lib/common.mjs';

const input = readInput();
const command = String(input.tool_input?.command ?? '');
if (!command) process.exit(0);

function decide(permissionDecision, permissionDecisionReason) {
  printJson({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason },
  });
  process.exit(0);
}

const rules = [
  [/\bgit\s+push\b(?=.*(\s--force(?!-with-lease)\b|\s-f\b))/, 'deny', 'Plain force push is not allowed. Use `--force-with-lease` on your own branch, never on main.'],
  [/\bgit\s+(commit|push)\b.*--no-verify\b/, 'deny', 'Do not skip verification. Fix what the check reports.'],
  [/\bgit\s+reset\s+--hard\b/, 'ask', 'This discards uncommitted work.'],
  [/\b(npm\s+(install|i|add)|yarn(\s+add)?)\b(?!.*--help)/, 'deny', 'This repo uses pnpm. Use `pnpm add`, and `npx expo install <package>` inside apps/mobile so versions match the Expo SDK.'],
  [/\bpip3?\s+install\b/, 'deny', 'Python dependencies are managed by uv. Run `uv add <package>` in apps/api.'],
  [/\balembic\s+downgrade\b/, 'ask', 'A downgrade can drop columns and data.'],
  [/\b(drop\s+(database|table|schema)|truncate\s+table)\b/i, 'ask', 'This destroys data.'],
  [/\beas(-cli)?(@\S+)?\s+(submit|update)\b/, 'ask', 'This ships to the stores or to users’ devices.'],
  [/\beas(-cli)?(@\S+)?\s+build\b.*--profile[=\s]+production\b/, 'ask', 'This starts a production build.'],
];

for (const [pattern, decision, reason] of rules) {
  if (pattern.test(command)) decide(decision, reason);
}

process.exit(0);
