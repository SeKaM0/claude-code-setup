// Runs every check of the repo: `pnpm verify`. Pass areas to narrow it:
// `pnpm verify api`, `pnpm verify mobile client`, `pnpm verify scripts`.
import { runChecks } from '../.claude/hooks/lib/checks.mjs';

const requested = process.argv.slice(2);
const areas = new Set(requested.length > 0 ? requested : ['api', 'mobile', 'client', 'scripts']);
const { failures, skipped, passed } = runChecks(areas);

for (const name of passed) console.log(`ok       ${name}`);
for (const name of skipped) console.log(`skipped  ${name} (dependencies are not installed)`);
for (const { name, output } of failures) console.log(`FAILED   ${name}\n${output}\n`);

process.exit(failures.length > 0 ? 1 : 0);
