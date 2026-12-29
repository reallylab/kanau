# 叶 Kanau

> **叶** (*kanau*): "to come true". As in 夢が叶う, "a dream comes true".

A local-only study app with an AI tutor. The tutor is an AI agent running on your own machine. It assesses your level first, then writes lessons, practice sets and daily plans, and grades every answer. The web app is where you read its output, answer questions and attach material. Everything is stored as markdown files on your machine.

## What you can study

Anything you can describe as a goal. Add a **subject** in the app with a goal, such as "Pass HSK 4", "JLPT N3" or "Hold a 10-minute conversation in Spanish", and an optional target date. The tutor then:

1. **Builds a standard**: what the goal requires, the level to reach, what gets tested, common traps and a syllabus. Attach official sample papers or a syllabus first and it will build from them.
2. **Assesses you** against that standard in a few adaptive rounds.
3. **Teaches**: daily plans, lessons and practice, with every answer graded.

| Goal | Standard |
|---|---|
| MEXT scholarship exam, Research Student (English + Japanese) | ✅ Ships with the repo, built from the official 2023–2025 past papers |
| Any other language, exam or level | ✅ Built by the tutor for you (new, less tested) |
| JLPT, HSK and other common exams | 🔜 Ready-made standards planned. [Contributions welcome](CONTRIBUTING.md#contributing-a-standard) |

## How it works

- **Markdown is the database.** All study data lives under `study/`: profile, plans, lessons, practice, answers, feedback, session logs and run transcripts. Logs and answers are append-only, and nothing is ever deleted.
- **The AI agent runs locally.** The app's server starts headless agent runs that follow the tutor skills (`standard`, `assess`, `plan`, `lesson`, `practice` and `grade`). The agent works only by reading and writing files in `study/`. The app stores no API keys and makes no outbound requests of its own, except the optional Sync below when you turn it on.
- **The agent is replaceable.** Agents plug in through a small adapter in `src/server/agents/`. Today the only one is [Claude Code](https://claude.com/claude-code). [Adding another](CONTRIBUTING.md#adding-an-agent) is welcome.
- **Standard, then assessment, then teaching.** Each subject gets a standard first, then stays in placement mode until it has been assessed.
- **Every answer has a confidence level** (0 / 30 / 50 / 70 / 90 / 100) and an optional justification. Feedback addresses both, so you also train calibration.
- **Answers are verified independently.** The grader starts independent verifier agents that solve each question blind. It then reconciles their verdicts, and the feedback says so when they disagree.

## Requirements

- Node 22.12+ (see `.tool-versions`) and pnpm
- A supported AI agent CLI, installed and logged in. Currently that is [Claude Code](https://docs.claude.com/en/docs/claude-code), with `claude` on your `PATH`.

## Getting started

```sh
pnpm install
pnpm dev
```

Open the printed `localhost` URL. Then:

1. Go to **Profile** and add a subject: a name, your goal and an optional target date. To use the shipped MEXT standards, pick one under *Standard*.
2. Optionally, on **Attach**, upload official sample papers or a syllabus for that subject.
3. On **Today**, press **Build standard** (unless you picked an existing one), then **Start assessment**.
4. After placement, ask for a plan, lessons or practice. Answer in the app, and grading starts automatically.

You never need to edit files or use a terminal to study. Every action is a control in the app.

## Privacy

`study/` is gitignored in this repo, so your profile, answers, session logs and run transcripts never end up in it. This repo holds only the app and the shipped standards.

### Sync (optional)

To back up your study folder, or use it on more than one machine, create a **private** git repository (for example `kanau-study`) and paste its URL under **Profile → Sync**. Your study folder becomes its own git repo, and the **Sync** button in the header commits your changes, pulls changes from other machines and pushes. Nothing is sent until you click it, unless you turn on **Sync when the app starts**. Use an SSH URL with a key this machine already has access to; the app can't type passwords.

If you edited the same file on two machines before syncing, sync never gets stuck. Session logs and the review queue merge automatically. For any other file, both versions are kept, and the app asks you to keep one or both.

### Updating

Your data lives outside the code, so updating is just pulling: `git pull` in a clone, or pull from this repo as `upstream` in a fork. Changes to the file format stay backward compatible.

## Project layout

```
src/
  App.tsx, Document.tsx   app shell (Solid 2.0, @solidjs/vite-plugin start mode)
  routes/                 file-based routes: home, practice, library, attach, profile
  server/                 filesystem access, file watcher (SSE live sync), agent runner
  server/agents/          agent adapters (Claude Code today)
.claude/skills/           tutor skills used by the agent
docs/design.md            architecture, flows, roadmap
docs/study-format.md      the file contract shared by the app and the agent
CLAUDE.md                 hard rules for the product and for every agent (AGENTS.md points here)
standards/                shipped standards (MEXT is the example), copied into study/ when picked
study/                    your study data (gitignored; can be its own private repo via Sync)
```

## Contributing

Contributions are welcome: code, agent adapters and standards for new exams. See [CONTRIBUTING.md](CONTRIBUTING.md).

Stack: Solid 2.0, `@solidjs/router` (filesystem routing), Tailwind CSS 4, `@ui-sdk/solid` and TypeScript in strict mode.

## License

[MIT](LICENSE)
