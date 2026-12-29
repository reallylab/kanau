# Kanau — Design

## Goal

Help someone reach a study goal by studying every day with an AI agent as a personal tutor. A goal can be an exam (MEXT, JLPT, HSK, …) or a level without an exam. The tutor needs to know what the user already knows, what they have studied, every answer they have given and every file they have shared.

**Subjects** are the unit of study. The user adds them on the Profile page. Each has a goal, an optional target date and a **standard**: a markdown file under `study/references/` that defines the target (format, level, what is tested, traps, syllabus seed). The repo ships standards in `standards/<pack>/`; one example, MEXT Research Student English and Japanese, is built from the official past papers. Picking a shipped standard copies its pack into `study/references/<pack>/`, because the tutor only reads `study/`.

## Core idea: a shared study vault

```
┌────────────────────┐      reads / writes      ┌──────────────────────┐
│  Kanau web app     │ ───────────────────────▶ │  study/  (markdown)  │
│  (localhost)       │ ◀─── file watcher ────── │  single source of    │
│  read · answer ·   │                          │  truth               │
│  attach · run      │                          └──────────▲───────────┘
└─────────┬──────────┘                                     │ reads / writes
          │ spawns the agent CLI (headless, cwd = repo)    │
          ▼                                                │
┌──────────────────────────────────────────────────────────┴───┐
│  AI agent (tutor) — headless runs started by the app         │
│  via an adapter: Claude Code today                           │
└──────────────────────────────────────────────────────────────┘
```

- The app never talks to an LLM API. It reads and writes `study/` and can launch the agent.
- The agent never talks to the app. It reads and writes `study/`.
- Because every run reads the same files, the tutor always has the full history. Full context comes for free.
- **The user only ever uses the app.** No file editing, no terminal.

## Agent integration (the runner)

The local server starts the agent through an **adapter** (`src/server/agents/`). An adapter only knows two things: the command that starts its agent headless (the prompt goes to stdin), and how to turn each line of its output into events (`step`, `text`, `result`). The runner handles everything else. `KANAU_AGENT` selects the adapter (default `claude-code`). For Claude Code that command is:

```
claude -p --output-format stream-json --verbose \
  --permission-mode acceptEdits --allowedTools Read,Write,Edit,Glob,Grep,Agent,TodoWrite
```

- `cwd` is the repo, and it uses the user's existing agent login. No API keys.
- An agent must be able to read and write files and start independent sub-agents, which blind verification needs.
- **Skills** in `.claude/skills/` tell the agent exactly which files to read and write: `standard`, `assess`, `plan`, `lesson`, `practice`, `grade`. They are plain markdown, so any agent can follow them.
- **Queue:** runs go through a FIFO queue, one at a time. Grade runs are queued automatically when an answer is submitted. Every other run starts from a button.
- **Progress:** the UI shows live progress (tool calls, current step) over the events stream.
- **Transcript:** the full run is saved to `study/runs/YYYY-MM-DD/<time>-<skill>.md`, per rule 2. The real output is the files the run writes.
- **Failures:** a failed or cancelled run is recorded and shown in the app, and the question is put back to `answered` so it can be retried.

## Daily loop

1. **Today** (home): the nearest deadline, one card per subject (build standard → assess → lessons and practice), today's plan, reviews that are due and unanswered practice.
2. **Plan**: the agent writes `study/plans/YYYY-MM-DD.md` from the profile, syllabus progress and recent mistakes.
3. **Lesson**: an explanation file covering one topic.
4. **Practice**: a question set. The user answers one question at a time in the app. Each answer is the answer itself, a **confidence** level (`0/30/50/70/90/100`, required) and an optional **justification**. It is written into the same file.
5. **Verify & grade**: submitting an answer starts a grading run for that question right away (see below). Feedback appears in the file while the user moves on to the next question. Grading updates topic mastery and the review queue.
6. **Wrap-up**: the agent appends a session summary to `study/sessions/YYYY-MM-DD.md`.

## Answer verification (per answer)

```
answer submitted ──▶ grade run (AI agent, one question)
                       ├─ verifier A ┐  independent sub-agents: solve the
                       ├─ verifier B ┤  question and fact-check the expected
                       └─ verifier C ┘  answer WITHOUT seeing the user's answer
                       ▼
                     reconcile → verdict + explanation
                       ▼
                     compare with user's answer, confidence, justification
                       ▼
                     write ### Feedback + ### Verification, update progress
```

- **Number of verifiers**: 2 for `choice` and `short` questions, 3 for `long` writing questions and anything ambiguous. The grade skill decides, and can add more.
- **Blindness**: verifiers get the question, never the user's answer. This avoids anchoring on it. The reconciler then grades the user's answer against the agreed solution.
- **Disagreement**: if the verifiers don't converge, the verdict is `uncertain` and the feedback explains the competing readings. The user is never told something is definitely wrong when it isn't.
- **Justification**: the feedback addresses the user's reasoning, not just the final answer. A right answer reached with wrong reasoning is graded `partial`.
- **Confidence**: the feedback calls out calibration. A "confidently wrong" answer (≥70 and incorrect) is flagged as a priority misconception and goes into the review queue at box 1. A "lucky guess" (≤30 and correct) is also queued, because it isn't actually known yet.
- **Concurrency**: grade runs queue in order, one at a time. The user can keep answering while earlier questions are being graded.
- **Assessment rounds**: these use the same flow, so placement levels rest on verified grading too.

## Calibration tracking

Every graded answer is one data point: the stated confidence and whether it was correct. The Progress view shows a calibration chart per subject (stated confidence against actual accuracy) and a Brier score over time. Exam strategy depends on it: knowing when to trust a first instinct and when to spend time on a question.

## Standard (first step, per subject)

A new subject has no standard. Its card offers **Build standard**, which runs the `standard` skill. The skill works from the goal text, any official material the user attached (sample papers, syllabi) and published exam specs. It writes `references/<id>/standard.md` with the format, what is tested, the level, traps, a syllabus seed and practice guidance. Estimates are labelled as estimates. The user can instead point a subject at an existing standard, such as a shipped one from `standards/`, on the Profile page.

## Assessment (second step, per subject)

The app routes to the assessment until `profile.md` has `assessed: true` for that subject. Rounds span from beginner to the goal's level across every area of the standard, and adapt (harder or easier) between rounds. Levels are recorded on the standard's own scale (CEFR, JLPT N5–N1, HSK 1–6, …).

The agent asks in rounds. Each round is a practice file with `kind: assessment`. When it has enough signal, it writes the levels and weak areas into `profile.md`, seeds `study/syllabus/<subject>.md` and sets `assessed: true`.

## Attachments

Files are uploaded in the app into `study/attachments/YYYY-MM-DD/`. Each one gets a sidecar `<name>.md` recording the subject (or `general`), the user's note and the agent's notes. The agent reads images and PDFs directly. Official sample papers attached to a subject are the best input for its standard. Lessons and practice can link to attachments, and the app renders those links.

## App screens (routes)

| Route | Purpose |
| --- | --- |
| `/` | Today: nearest deadline, subject cards, plan, due reviews, open practice, "Run tutor" actions |
| `/profile` | Add and edit subjects (name, goal, date, standard) |
| `/attach` | Upload material for a subject |
| `/assess/[subject]` | Assessment rounds for a subject |
| `/lessons/[...path]` | Read a lesson |
| `/practice/[...path]` | Answer a question set, then see feedback |
| `/review` | Spaced-repetition queue |
| `/progress` | Accuracy over time, confidence calibration, results by topic, syllabus mastery. Derived from practice files and syllabi on every load; nothing is stored |
| `/library` | Browse everything in `study/`, including attachments |
| `/sessions/[date]` | Day log |

## Server pieces (local only)

- **Vault service**: list, read, parse and atomically write files under `study/`, with path-escape protection.
- **Watcher**: watches `study/` and pushes change events to the UI (Server-Sent Events) so views refresh live.
- **Upload**: saves to `attachments/` and creates the sidecar.
- **Runner**: spawns and streams the agent through its adapter. Runs go through a FIFO queue, one at a time, with a cancel option. Grade runs are queued automatically on each answer submit.

## Roadmap

1. ✅ Vault service, watcher, markdown rendering, Library and Today (read-only).
2. ✅ Practice answering in the app (answer, confidence and justification written to files), attachment upload, profile editing.
3. ✅ Runner (queue, live progress, transcripts) and tutor skills: assess, plan, lesson, practice, grade (with verifier sub-agents). Every skill has a button in the app.
4. ✅ Configurable subjects (goal, date, standard), the `standard` skill, agent adapters.
5. ✅ Progress page: accuracy over time, confidence calibration, results by topic, syllabus mastery.
6. Review queue view, plan tuning.
7. More agent adapters. Shared standards for common exams (JLPT, HSK, …) contributed under `standards/`.

## Decisions

- **Subjects are data, not code.** Nothing in `src/` knows about a particular language, exam or agent. Subject knowledge lives in standards, agent knowledge in adapters.
- **The first user's goal** was MEXT Research Student (June 2027). It remains the shipped example standard.
- **No answer keys in practice files.** Every answer is graded through blind sub-agent verification.
