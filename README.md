# 叶 Kanau

> **叶** (*kanau*): "to come true". As in 夢が叶う, "a dream comes true".

A local-only language study harness. [Claude Code](https://claude.com/claude-code) is the tutor. It assesses your level first, then writes lessons, practice sets and daily plans, and grades every answer. The web app is where you read its output, answer questions and attach material. Everything is stored as markdown files on your machine.

## Supported exams

| Target | Status |
|---|---|
| MEXT scholarship exam, Research Student category (English + Japanese) | ✅ Supported |
| JLPT (N5–N1) | 🔜 Planned |
| HSK (Chinese, levels 1–6) | 🔜 Planned |
| Other languages and exams | 🔜 Planned |

**For now Kanau only supports MEXT.** Support for other languages and exams is planned. You will add your own learning goals in the app, and the tutor will build a target standard for each one.

## How it works

- **Markdown is the database.** All study data lives under `study/`: profile, plans, lessons, practice, answers, feedback, session logs and run transcripts. Logs and answers are append-only, and nothing is ever deleted.
- **Claude Code runs locally.** The app's server spawns headless `claude -p` runs that use the tutor skills in `.claude/skills/` (`assess`, `plan`, `lesson`, `practice` and `grade`). There are no API keys and no outbound requests from the app.
- **Assessment comes first.** Each subject stays in placement mode until it has been assessed.
- **Every answer has a confidence level** (0 / 30 / 50 / 70 / 90 / 100) and an optional justification. Feedback addresses both, so you also train calibration.
- **Answers are verified independently.** The grader spawns sub-agents that solve each question blind. It then reconciles their verdicts, and the feedback says so when they disagree.
- **The target is the real exam.** `study/references/mext/standard-{english,japanese}.md` is built from the official Research Student past papers for 2023–2025. It covers format, level, recurring traps and a syllabus seed. Official items are never reused as practice.

## Requirements

- Node 22.12+ (see `.tool-versions`) and pnpm
- [Claude Code](https://docs.claude.com/en/docs/claude-code) installed and logged in, with `claude` on your `PATH`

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

### Past-paper PDFs

The official PDFs are JASSO material, so they are **not** in this repo. The analysis notes (`*.pdf.md`) and the standards are. To restore the PDFs, download the Research Student papers and answer keys from the [MEXT examination page](https://www.studyinjapan.go.jp/en/planning/scholarships/mext-scholarships/examination.html). Save them under `study/references/mext/papers/<year>/research-student/` using the names listed in `study/references/mext/index.md`.

## Privacy

`.gitignore` excludes everything under `study/` except `study/references/` (and the PDFs within it). Your profile, answers, session logs and run transcripts stay on your machine.

## Project layout

```
src/
  App.tsx, Document.tsx   app shell (Solid 2.0, @solidjs/vite-plugin start mode)
  routes/                 file-based routes: home, practice, library, attach, profile
  server/                 filesystem access, file watcher (SSE live sync), Claude Code runner
.claude/skills/           tutor skills used by the runner
docs/design.md            architecture, flows, roadmap
docs/study-format.md      the file contract shared by the app and the agent
CLAUDE.md                 hard rules for the product and for the agent
study/references/mext/    past-paper analysis and target standards
```

## Development

```sh
pnpm build      # type-check + production build
```

Stack: Solid 2.0, `@solidjs/router` (filesystem routing), Tailwind CSS 4, `@ui-sdk/solid` and TypeScript in strict mode. Read `CLAUDE.md` and `docs/` before changing anything. Any change to the file format must update `docs/study-format.md`.

## License

[MIT](LICENSE)
