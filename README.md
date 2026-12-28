# How I build with Claude Code

This is the Claude Code setup from Hachi, a private side project of mine: a mobile
app (Expo, React Native, TypeScript) with a FastAPI and PostgreSQL backend in one
monorepo. The product code stays private. The agents, skills, hooks and project
instructions are here as I use them, with project identifiers removed.

It is a reference, not a template: paths and commands belong to that monorepo, so
it will not run on its own, and some files it mentions (`docs/`, `infra/`) are not
included.

## The idea

An agent is only as good as what surrounds it. Each part of the setup has one job:

| Part | Job | Where |
| --- | --- | --- |
| Instructions | What is always true about the project | [CLAUDE.md](CLAUDE.md), [apps/api](apps/api/CLAUDE.md), [apps/mobile](apps/mobile/CLAUDE.md) |
| Skills | How to do a recurring task, loaded only when needed | [.claude/skills](.claude/skills) |
| Agents | A narrow role with its own context, tools and model | [.claude/agents](.claude/agents) |
| Hooks | Rules that must hold even when the model forgets them | [.claude/hooks](.claude/hooks) |

If a rule must always hold, it is a hook. If it is knowledge, it is a skill.

## From a task to a pull request

The [feature-slice](.claude/skills/feature-slice/SKILL.md) skill runs the flow:

```mermaid
flowchart LR
  T[Backlog task] --> P[planner]
  P --> A{I approve the plan}
  A --> E1[api-engineer] --> R1[api-reviewer]
  R1 --> C[Generated API client]
  C --> E2[mobile-engineer] --> R2[mobile-reviewer]
  R2 --> V[Checks and a walk through the app]
  V --> PR[Pull request]
```

- **The plan comes first.** A read-only planner names the files, endpoints, access
  rules and tests. By default no code is written until I approve it.
- **The author does not review.** The reviewer starts with a fresh context and gets
  the plan and the diff, not the author's summary, because a reviewer that reads the
  summary tends to agree with it.
- **Agents stop instead of guessing.** After the same failure twice, an engineer
  reports the exact error. Review is limited to two rounds, then it comes to me.
- **Models match the work.** Opus plans and reviews, Sonnet implements.

## What the hooks enforce

- [guard-files](.claude/hooks/guard-files.mjs): no edits to generated code, lockfiles,
  `.env` files or committed migrations. The refusal says what to do instead.
- [guard-bash](.claude/hooks/guard-bash.mjs): blocks force push and `--no-verify`, and
  asks me before commands that can lose data or ship a build.
- [format-on-edit](.claude/hooks/format-on-edit.mjs): formats and lints the edited file
  and returns what it could not fix.
- [stop-verify](.claude/hooks/stop-verify.mjs): before a turn ends, runs the checks for
  the projects that changed. A failure sends the agent back to fix it.

## How it learns

**In the repo.** Every skill ends with a Gotchas section. When something breaks in a
way the skill did not warn about, it is added there.
[mobile-data-hook](.claude/skills/mobile-data-hook/SKILL.md) shows this best.

**Between projects.** I keep a long-term memory for Claude in an Obsidian vault of
plain Markdown files:

- an index, which is read first;
- one note per project: its state, decisions and open questions;
- one note per lesson: the situation, the cause and what to do next time;
- a daily journal.

A separate skill tells Claude to read the relevant notes before a task and to write
down what it learned afterwards. Notes are dated, and Claude checks a file or command
still exists before relying on a note. The vault is private, so it is not included.

## Where to start reading

1. [feature-slice](.claude/skills/feature-slice/SKILL.md): how the agents work together
2. [api-reviewer](.claude/agents/api/api-reviewer.md): what a review looks for, and in what order
3. [stop-verify](.claude/hooks/stop-verify.mjs): how a turn is kept from ending on broken code
