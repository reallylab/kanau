# Kanau — CLAUDE.md

Kanau is a **local-only study harness with an AI tutor**. The user declares *subjects* in the app, each with a goal (an exam such as MEXT, JLPT or HSK, or a level without an exam), an optional target date and a **standard** that defines the target. The user studies daily. An AI agent running on this machine is the tutor: it builds standards, assesses, explains, sets practice and grades. The web app is how the user reads that output, answers it and attaches material.

Today the only supported agent is Claude Code, so tutor runs read this file. Other agents read `AGENTS.md`, which points here.

These rules are **hard requirements**. If a request conflicts with one, stop and point out the conflict instead of quietly breaking the rule. To change a rule, edit this file first, and only with the user's approval.

Read before building: `docs/design.md` (architecture, flows, roadmap) and `docs/study-format.md` (the file contract shared by the app and the agent).

## 1. Product rules (non-negotiable)

1. **Markdown files are the single source of truth.** All study data lives as files under `study/`: agent output, user answers, the plan, progress and attachment notes. No database. No state that cannot be rebuilt from `study/`. `localStorage` may only hold UI preferences (theme, panel sizes).
2. **Every agent output is saved as a markdown file.** That covers explanations, questions, feedback, plans and summaries. Nothing the agent says should exist only in a chat stream or in memory. If it was shown to the user, it is on disk.
3. **Every user input is saved verbatim**, including answers, notes, uploaded files and the time they were submitted. The agent must always have full context.
4. **Never lose or rewrite history.** Session logs and answers are append-only. Do not delete or overwrite files in `study/`. A correction is a new appended entry. The exceptions are regenerable derived files, such as indexes, which must be marked `derived: true` in frontmatter, and Sync conflict copies (`*.conflict-*`), which the app removes or renames only when the user resolves them in the app (git history keeps every version).
5. **Standard, then assessment, then teaching.** A subject's standard (the file named by its `standard` field in `study/profile.md`) must exist before it is assessed. Until the profile has `assessed: true` for a subject, the app routes that subject to the assessment flow and shows no lessons or practice for it.
6. **Local only.** The server binds to `localhost`. The app makes no outbound network requests of its own: no CDN, no remote fonts, no analytics. The only route to an LLM is an AI agent CLI running on this machine. One opt-in exception: **Sync**. When the user has set a git remote for `study/` in the app, Sync runs `git` to pull from and push to that remote: when they click Sync, and once at app start only if they turned on "Sync when the app starts". It is off until the user sets it up.
7. **The app is the only interface.** The user never edits files in `study/` and never uses a terminal to study. Every action is a control in the app: answering, attaching media, starting an assessment, asking for a plan, lesson or practice, and editing the profile. If a feature needs the user to touch a file or run a command, it is not done.
8. **The agent is a local CLI, not a direct API.** The app's local server spawns headless agent runs (the *runner*) through an adapter in `src/server/agents/` (default: Claude Code). Runs use the repo as the working directory and follow the tutor skills in `.claude/skills/`. The agent works only by reading and writing `study/`. Each run's transcript is saved as markdown in `study/runs/`. The app never stores API keys.
9. **Every answer records the user's confidence.** Answering a question means giving:
   - the answer,
   - a confidence level: exactly one of `0, 30, 50, 70, 90, 100`. It is required, and the app does not submit without it.
   - an optional free-text justification.

   All three are saved verbatim.
10. **Every answer is verified independently.** Each submitted answer is graded right away. The tutor spawns sub-agents that solve and fact-check the question independently, without seeing the user's answer. It then reconciles their findings into one verdict and one explanation. Each verifier's verdict and reasoning is saved in the file. If the verifiers disagree, the feedback says so instead of hiding the uncertainty.
11. **The file format is a contract.** Any file the app parses or writes must match `docs/study-format.md`. A format change updates that doc in the same change, and the parser must still read old files.

## 2. Engineering rules

**Stack (fixed)**
- Solid 2.0: `solid-js`, `@solidjs/web`.
- `@solidjs/vite-plugin` in start mode. There is no `index.html` and no entry file. Use `src/App.tsx` and `src/Document.tsx`.
- `@solidjs/router` with file routes from `filesystem-routing`. Pages live in `src/routes/`.
- Tailwind CSS 4.
- `@ui-sdk/solid` components before hand-rolled ones.
- TypeScript strict. pnpm.

**Solid 2.0 is not Solid 1.x.** Check the README or types in `node_modules` before using an API from memory. Known differences:
- `render` comes from `@solidjs/web`.
- There is no `<A>` link component. Use plain `<a href={paths.x}>`.
- Routes are config objects made with `createRouter`.

**Server-side code** handles filesystem access, the file watcher and spawning the agent. It runs only in the local Vite/Node server, through server functions or dev middleware. Browser code never touches the filesystem directly.

**Filesystem safety**
- Resolve every path against `study/` and reject anything that escapes it.
- Writes are atomic: write a temp file, then rename.
- Filenames are lowercase ASCII slugs with ISO dates (`2026-12-29-...`).

**Live sync.** When files in `study/` change, whether written by the app or by a runner, the UI updates without a reload.

**Theme.** The UI follows the Geist design system with dark and light themes. Dark is the default. The user picks Light, Dark or System in the app, and the choice is kept in `localStorage` as a UI preference. Colors come only from the Geist tokens in `src/index.css`, which switch with `color-scheme`, so every screen must work in both themes.

**Dependencies.** Add one only when it clearly earns its place. Self-host any fonts or assets.

**Style.** No semicolons, double quotes, named function components, Tailwind classes inline.

**Generality.** Nothing in `src/` may assume a particular subject, language, exam or agent. Subject-specific knowledge belongs in standards: shipped ones in `standards/<pack>/`, copied into the user's `study/references/` when picked. Agent-specific code belongs in an adapter.

**Code and study data are separate.** This repo holds only code and shipped standards. `study/` is gitignored here; the user may make it its own private git repo through Sync.

**Done means:**
- `pnpm build` passes (type-check and build).
- New or changed formats are documented in `docs/study-format.md`.
- Anything you could not verify is called out explicitly.

## 3. When acting as the tutor

Tutoring runs are started from the app by the runner. Each one invokes a skill in `.claude/skills/` (standard, assess, plan, lesson, practice, grade). Follow that skill and the agent protocol in `docs/study-format.md` §Agent protocol. In short:
- Read `study/profile.md` and the latest session log first. Subjects are listed under `subjects:`.
- Measure everything against the subject's standard. Label anything not taken from official material as an estimate.
- Write all output to the correct file under `study/`.
- Grade only what the user actually submitted, using the sub-agent verification flow.
- Address the user's confidence and justification in the feedback.
- Update progress.
- End each session with a summary appended to today's session log.
