# 叶 Kanau

> **叶** (*kanau*): "to come true". As in 夢が叶う, "a dream comes true".

A local-only study app with an AI tutor. The tutor is a coding agent running on your own machine. It assesses your level first, then writes lessons, practice sets and daily plans, and grades every answer. The web app is where you read its output, answer questions and attach material. Everything is stored as markdown files on your machine.

## What you can study

| Goal | Status |
|---|---|
| MEXT scholarship exam, Research Student category (English + Japanese) | ✅ Supported |
| JLPT (N5–N1) | 🔜 Planned |
| HSK (Chinese, levels 1–6) | 🔜 Planned |
| General study: any language, any level, with or without an exam | 🔜 Planned |

**For now Kanau only supports MEXT.** Other goals are planned, from exam prep to general study without an exam. You will add your own learning goals in the app, and the tutor will build a target standard for each one.

## How it works

- **Markdown is the database.** All study data lives under `study/`: profile, plans, lessons, practice, answers, feedback, session logs and run transcripts. Logs and answers are append-only, and nothing is ever deleted.
- **The AI agent runs locally.** The app's server starts headless agent runs that follow the tutor skills (`assess`, `plan`, `lesson`, `practice` and `grade`). The agent works only by reading and writing files in `study/`. The app stores no API keys and makes no outbound requests of its own.
- **The agent is replaceable.** The app and the agent only share the file format in `docs/study-format.md`. Today the runner uses [Claude Code](https://claude.com/claude-code). Support for other agents is planned.
- **Assessment comes first.** Each subject stays in placement mode until it has been assessed.
- **Every answer has a confidence level** (0 / 30 / 50 / 70 / 90 / 100) and an optional justification. Feedback addresses both, so you also train calibration.
- **Answers are verified independently.** The grader starts independent verifier agents that solve each question blind. It then reconciles their verdicts, and the feedback says so when they disagree.
- **The target is the real exam.** `study/references/mext/standard-{english,japanese}.md` is built from the official Research Student past papers for 2023–2025. It covers format, level, recurring traps and a syllabus seed. Official items are never reused as practice.

## Requirements

- Node 22.12+ (see `.tool-versions`) and pnpm
- A supported AI agent CLI, installed and logged in. Currently that is [Claude Code](https://docs.claude.com/en/docs/claude-code), with `claude` on your `PATH`.

## Getting started

```sh
pnpm install
pnpm dev
```

Open the printed `localhost` URL. Then:

1. Go to **Profile**, set the exam date and your track (humanities = A, science = B), and save. This creates `study/profile.md`.
2. On **Home**, start the English and Japanese assessments.
3. After placement, ask for a plan, lessons or practice from the app. Answer in the app, and grading starts automatically.

You never need to edit files or use a terminal to study. Every action is a control in the app.

## Privacy

`.gitignore` excludes everything under `study/` except `study/references/`. Your profile, answers, session logs and run transcripts stay on your machine.

## Project layout

```
src/
  App.tsx, Document.tsx   app shell (Solid 2.0, @solidjs/vite-plugin start mode)
  routes/                 file-based routes: home, practice, library, attach, profile
  server/                 filesystem access, file watcher (SSE live sync), agent runner
.claude/skills/           tutor skills used by the agent
docs/design.md            architecture, flows, roadmap
docs/study-format.md      the file contract shared by the app and the agent
CLAUDE.md                 hard rules for the product and for the agent (read by Claude Code)
study/references/mext/    past-paper analysis and target standards
```

## Development

```sh
pnpm build      # type-check + production build
```

Stack: Solid 2.0, `@solidjs/router` (filesystem routing), Tailwind CSS 4, `@ui-sdk/solid` and TypeScript in strict mode. Read `CLAUDE.md` and `docs/` before changing anything. Any change to the file format must update `docs/study-format.md`.

## License

[MIT](LICENSE)
