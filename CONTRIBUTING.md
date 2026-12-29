# Contributing to Kanau

Thanks for helping. Kanau is a local-only study app where an AI agent on your own machine is the tutor. There are three main ways to contribute:

- **Standards**: ready-made targets for common goals (JLPT N3, HSK 4, IELTS, …). This needs no coding.
- **Agent adapters**: support for AI agents other than Claude Code.
- **App code**: the Solid web app and its local server.

## Before you start

Read these. They are short, and the first one is binding.

1. **[CLAUDE.md](CLAUDE.md)**: the hard rules for the product and the code. It applies to every contributor and every AI agent, not only Claude. If a change needs to break a rule, open an issue first. Rules only change with the maintainer's approval.
2. **[docs/design.md](docs/design.md)**: architecture and flows.
3. **[docs/study-format.md](docs/study-format.md)**: the file format shared by the app and the agent. It is a contract.

The rules people trip over most:

- **Markdown files in `study/` are the only state.** No database, and no state that can't be rebuilt from `study/`.
- **History is append-only.** Never delete or rewrite user answers or session logs. A correction is a new entry.
- **The app is the only interface.** If a feature needs the user to edit a file or run a command, it isn't finished.
- **Local only.** No CDNs, remote fonts, analytics or network calls from the app. The only exception is the opt-in Sync, which runs `git` against the user's own remote when they click it.
- **Nothing in `src/` may assume a particular subject, language, exam or agent.** Subject knowledge goes in standards, agent knowledge in adapters.

## Setup

You need Node (the version in `.tool-versions`; 22.12 or newer works) and pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:5173 (or the port Vite prints)
pnpm build        # type-check + production build: must pass before a PR
```

You only need an AI agent CLI (currently [Claude Code](https://docs.claude.com/en/docs/claude-code)) to run tutor actions. UI and server work can be done without one; see [Testing without a real agent](#testing-without-a-real-agent).

### Use a scratch study folder

Your real `study/` folder holds your personal data. While developing, point the app at a throwaway one:

```sh
mkdir -p /tmp/kanau-study
KANAU_STUDY_DIR=/tmp/kanau-study pnpm dev
```

Shipped standards come from `standards/`. Picking one on the Profile page copies its pack into the scratch folder.

### Privacy: never commit study data

`.gitignore` excludes all of `study/`. Keep it that way, and never commit:

- profiles, answers, session logs, run transcripts or attachments;
- copyrighted source files such as official exam PDFs. Link to where they can be downloaded instead.

## Project tour

```
src/
  App.tsx, Document.tsx     app shell (Solid 2.0 start mode: no index.html, no entry file)
  routes/                   pages (file-based routing): Today, practice, library, attach, profile
  components/               shared UI
  lib/vault-types.ts        types shared by server and browser
  server/                   Node-only: never import from browser code
    fs.ts                   path-safe, atomic access to study/
    profile.ts              subjects in profile.md
    standards.ts            shipped standards: list them, copy a pack into the vault
    sync.ts                 optional Sync: study/ as its own git repo
    practice.ts             parse/write practice files and answers
    vault.ts, actions.ts    server functions called by the pages
    runner.ts               FIFO queue of agent runs, transcripts
    agents/                 agent adapters (see below)
    vite-plugin.ts          SSE live sync, raw file serving, uploads
.claude/skills/<skill>/     tutor instructions: standard, assess, plan, lesson, practice, grade
standards/                  shipped standards, one folder per pack (tracked in git)
```

Stack (fixed): Solid 2.0 (`solid-js`, `@solidjs/web`), `@solidjs/vite-plugin`, `@solidjs/router` with `filesystem-routing`, Tailwind CSS 4, `@ui-sdk/solid` and TypeScript in strict mode. **Solid 2.0 is not Solid 1.x**: check the types in `node_modules` before using an API from memory. For example, there is no `<A>` component, so use plain `<a href>`.

Code style: no semicolons, double quotes, named function components, Tailwind classes inline, and use `@ui-sdk/solid` components before hand-rolled ones. Add a dependency only when it clearly earns its place.

Design: the UI follows Vercel's [Geist](https://vercel.com/geist) design system, with dark (default) and light themes. The tokens are defined in `src/index.css` with `light-dark()`, so they switch with the theme and every screen must work in both. Only Geist colors exist, so Tailwind's default palette classes such as `neutral-800` silently do nothing.
- Colors: `background-100`/`200`, plus `gray`, `gray-alpha`, `blue`, `red`, `amber` and `green` at steps 100–1000. Use 900 for secondary text and 1000 for primary text.
- Type: `text-heading-*`, `text-label-*`, `text-copy-*`, `text-button-*`.
- Surfaces: `material-base`, `material-medium`, `material-menu`.
- Components: `ActionButton` takes `variant` (`default`, `secondary`, `tertiary`, `error`) and `size`. `LinkButton` and `Badge` are in `src/components/ui.tsx`.

Fonts are self-hosted from the `geist` package. Never load them from a CDN.

## Contributing a standard

A standard is one markdown file that tells the tutor what a goal requires. The tutor can build one on demand. A reviewed, shared standard is better: it is accurate from day one, and everyone studying for that goal benefits.

1. Create `standards/<slug>/standard.md`, for example `standards/jlpt-n3/standard.md`. Use a lowercase ASCII slug. Everything in the pack folder (sidecars, notes) is copied into the user's `study/references/<slug>/` when they pick the standard, so keep links inside the pack relative.
2. Follow the structure in [`.claude/skills/standard/SKILL.md`](.claude/skills/standard/SKILL.md): frontmatter (`kind: reference`, `sources:`), goal and format, what is tested, level, common traps, a **syllabus seed** in the exact line format from `docs/study-format.md` §Syllabus, and practice guidance.
3. Use [`standards/mext/standard-japanese.md`](standards/mext/standard-japanese.md) as a worked example of depth.
4. **Cite your sources** (the exam body and document title). **Label estimates as estimates.** Never invent pass marks or statistics.
5. **Copyright:** don't paste whole official papers or large chunks of copyrighted text. Short excerpts for analysis are fine. Link to official downloads instead of committing them.
6. Add a row to the table in the README's "What you can study" section.

Users pick a shared standard on the Profile page when they add a subject.

## Adding an agent

Agents plug in through an adapter. The runner owns the queue, transcripts and question status. An adapter only describes how to start the agent and how to read its output.

1. Implement `AgentAdapter` from [`src/server/agents/types.ts`](src/server/agents/types.ts) in a new file, e.g. `src/server/agents/my-agent.ts`:
   - `id` and `label`.
   - `command()` returns `{ bin, args }` for a **headless** run. The runner spawns it with the repo as `cwd` and writes the prompt to **stdin**.
   - `parseLine(line)` turns one line of stdout into `step` (live progress), `text` (kept in the transcript) or `result` events. Set `error` on the result to mark a run as failed.
2. Register it in [`src/server/agents/index.ts`](src/server/agents/index.ts).
3. Select it with `KANAU_AGENT=<id> pnpm dev`.

[`claude-code.ts`](src/server/agents/claude-code.ts) is the reference implementation.

The agent itself must be able to:

- read and write files in the repo, limited in practice to `study/` (restrict its tools and permissions to that);
- follow the markdown skills in `.claude/skills/` and the rules in `CLAUDE.md` (`AGENTS.md` points there);
- **start independent sub-agents** for blind answer verification (CLAUDE.md §1.10). If your agent can't, say so in the PR. Grading would not meet the rules without it.
- use the user's existing login. Kanau never stores API keys.

Document the new agent in the README's Requirements section.

## Changing a skill or adding one

Skills are plain markdown in `.claude/skills/<name>/SKILL.md`, so any agent can follow them. To add a skill:

1. Write the skill file. Say exactly which files it reads and writes and what it appends to the session log.
2. Add the name to `Skill` in `src/lib/vault-types.ts`.
3. Handle it in `startRun` in `src/server/actions.ts`, including any guards such as "assessment comes first".
4. Add the button in the app. Every skill must be reachable from the UI.
5. Update `docs/design.md` and, if it writes new kinds of files, `docs/study-format.md`.

## Changing the file format

`docs/study-format.md` is a contract between the app and the agent:

- Update the doc **in the same change** as the code.
- **Old files must keep working.** Once a format has shipped, the parser must still read files written in the previous version.

## Testing without a real agent

There is no automated test suite yet, so changes are verified by hand. To exercise the runner without starting a real AI run, use a fake agent binary. `CLAUDE_BIN` overrides the Claude Code command:

```sh
cat > /tmp/fake-claude <<'EOF'
#!/bin/sh
cat > /dev/null
echo '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Read","input":{"file_path":"study/profile.md"}}]}}'
echo '{"type":"result","subtype":"success","result":"Wrote nothing (fake run)"}'
EOF
chmod +x /tmp/fake-claude
KANAU_STUDY_DIR=/tmp/kanau-study CLAUDE_BIN=/tmp/fake-claude pnpm dev
```

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/). Keep messages short and only capture what matters.

```
<type>(<optional scope>): <what changed, imperative, lowercase, no period>

<optional body: why, or anything non-obvious; a few short lines at most>
```

- **Types:** `feat` (new feature), `fix` (bug fix), `docs`, `style` (formatting only), `refactor`, `perf`, `test`, `build` (dependencies, tooling), `chore`.
- **Scopes** (optional): `ui`, `server`, `agents`, `skills`, `format`, `standards`.
- Keep the subject line under about 72 characters. Skip the body when the subject says it all.
- Mark a breaking change with `!`, for example `feat(format)!: …`, and explain it in the body.
- Don't add co-author or tool attribution trailers.

Examples:

```
feat(ui): adopt Geist design system
fix(server): reject undefined id when adding a subject
docs: add commit message guide
```

## Pull request checklist

- [ ] `pnpm build` passes.
- [ ] Commits follow the [commit message](#commit-messages) format.
- [ ] No study data or copyrighted files are committed.
- [ ] Docs are updated: `docs/study-format.md` for format changes, `docs/design.md` for flow changes, README for user-facing changes.
- [ ] Old `study/` files still load.
- [ ] The PR description says what you verified and how, and **calls out anything you could not verify**.
- [ ] UI changes include screenshots in both dark and light themes.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
