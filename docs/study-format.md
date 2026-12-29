# Study vault format (contract)

The app and the tutor agent both read and write these files. **This doc is binding.** Change it together with the code, and keep old files readable.

## Layout

```
study/
  profile.md                         # subjects: goal, date, standard, level, assessed flag
  syllabus/<subject>.md              # topics + mastery
  plans/2026-12-29.md                # daily plan (agent)
  sessions/2026-12-29.md             # append-only day log
  lessons/<subject>/<topic-slug>.md  # explanations (agent)
  practice/<subject>/2026-12-29-<slug>.md   # question sets, answers, feedback
  review/queue.md                    # spaced-repetition items
  runs/2026-12-29/<hhmmss>-<skill>-<id>.md  # transcript of every tutor run (app-written)
  attachments/2026-12-29/<file>      # raw media
  attachments/2026-12-29/<file>.md   # sidecar note
  references/<subject>/standard.md   # THE target standard for a subject (default path)
  references/<pack>/                 # a shipped standard pack copied from the repo's standards/<pack>/
    index.md                         # the past papers + source URLs
    standard-english.md
    standard-japanese.md
    papers/<year>/research-student/<paper>.pdf      # official papers (read-only, not in git)
    papers/<year>/research-student/<paper>.pdf.md   # sidecar: structure, answers, tags
```

`references/` holds standards and external source material. Standards that ship with the app live in the code repo under `standards/<pack>/`. When the user picks one on the Profile page, the whole pack is copied into `references/<pack>/`; files that already exist are never overwritten, so the copy is the user's. Source PDFs are never modified. Sidecars and standards use `kind: reference`.

`study/` is not part of the code repo. With the optional Sync it is its own git repository. The app writes `study/.gitignore` and `study/.gitattributes` if they are missing. Settings live in `study/.git/config`: the `origin` remote and `kanau.syncOnStart`. Nothing else is stored.

**Sync conflicts.** `study/.gitattributes` marks the append-only files (`sessions/*.md`, `review/queue.md`) `merge=union`, so new entries from both machines are kept. Any other file changed on both machines keeps this machine's version at its path and the other machine's beside it as `<name>.conflict-<YYYYMMDD-HHMM>[-n]<ext>`. A file deleted on one machine and changed on the other keeps the changed version. Conflict copies are not parsed as practice sets. The user resolves each one in the app:
- keep this machine's version (the copy is removed);
- keep the other machine's (it replaces the original);
- keep both (the copy is renamed to `<name>.other-<YYYYMMDD-HHMM><ext>`).

Each resolution is logged in the session log.

- `<subject>` is a subject id from `profile.md`: lowercase ASCII, starting with a letter, matching `^[a-z][a-z0-9-]{0,39}$` (e.g. `japanese`, `chinese-hsk-4`). `general` is reserved.
- Slugs are lowercase ASCII with hyphens.
- Dates are ISO `YYYY-MM-DD` in local time.
- Timestamps are ISO 8601 with offset.

## Common frontmatter

Every file starts with YAML frontmatter:

```yaml
---
kind: lesson | practice | assessment | plan | session | profile | syllabus | review | attachment
subject: <subject id>              # omit for cross-subject files
created: 2026-12-29T09:00:00+07:00
author: agent | user | app
derived: false                     # true = safe to regenerate
---
```

## profile.md

```yaml
---
kind: profile
subjects:
  japanese:                          # the subject id (key)
    name: Japanese                   # display name
    goal: MEXT Research Student, science track: Japanese test   # free text, or null
    date: 2027-06                    # YYYY-MM or YYYY-MM-DD, or null
    standard: references/mext/standard-japanese.md              # vault path of the standard
    assessed: false
    level: null                      # on the standard's scale: CEFR, N5–N1, HSK 1–6, …
    weak: []                         # topic slugs
  chinese-hsk-4:
    name: Chinese (HSK 4)
    goal: Pass HSK 4
    date: 2027-12
    standard: references/chinese-hsk-4/standard.md
    assessed: false
    level: null
    weak: []
---
```

- **The user owns** `name`, `goal`, `date` and `standard`, and edits them on the Profile page. New subjects get `standard: references/<id>/standard.md` unless the user picks an existing standard.
- **The agent owns** `assessed`, `level` and `weak`, and only updates them after an assessment or grading.
- The body is free notes about goals and preferences, plus dated assessment sections written by the agent.


## Practice / assessment files

One file per set. Each question is an H2 section with a stable id. The app finds questions and answer slots by these headings.

```markdown
---
kind: practice            # or assessment
subject: japanese
topic: particles-wa-ga
status: open              # open → in-progress → graded (set-level, derived from questions)
created: ...
---

Intro / instructions.

## Q1 {#q1 type=choice status=graded}
{私|わたし}___学生です。
- (a) は
- (b) が
- (c) を

### Answer
<!-- answered: 2026-12-29T09:14:02+07:00 -->
**Response:**
> (b)
**Confidence:** 70
**Justification:**
> I think が is used when the subject is new information.

### Feedback
**Result:** incorrect
**Calibration:** confidently-wrong

Explanation addressing the answer AND the justification...

### Verification
- **Verifier A:** (a) は — topic marker for self-introduction; が would imply "*I* (not someone else) am the student".
- **Verifier B:** (a) は — same reasoning.
- **Agreement:** 2/2
```

**Question heading**: `## Q<n> {#q<n> type=<type> status=<status>}`.
- `type` is one of `choice`, `short`, `long` (writing) or `audio-free` (no listening for now).
- `status` is one of `open`, `answered`, `grading`, `graded`.
  - The app sets `answered` on submit.
  - The runner sets `grading` when a run picks the question up.
  - The agent sets `graded` when done.
**Topic tag** (written by the agent): a hidden `<!-- slug: <topic-slug> -->` comment in the prompt, matching a syllabus slug. The Progress page groups results by it.

- The set-level `status` is derived: `open` while every question is open, `graded` when all are graded, otherwise `in-progress`.

**Answer** (written by the app, verbatim, on submit):
- `<!-- answered: <timestamp> -->`
- `**Response:**`, then the answer on the following lines. Every line is prefixed with `> `, so user text can never be mistaken for a heading. For `choice` questions the response is the option key, e.g. `(b)`.
- `**Confidence:**` followed by exactly one of `0`, `30`, `50`, `70`, `90`, `100`. It is required.
- `**Justification:**`, then free text on the following lines, also `> `-prefixed. Nothing follows if none was given.
- Parsers strip the `> ` prefix.
- The app only writes into a question whose status is `open`, and re-checks the file just before saving so it never overwrites a concurrent tutor edit.

**Feedback** (written by the agent):
- `**Result:**` followed by `correct`, `partial`, `incorrect` or `uncertain`. Use `uncertain` only when the verifiers disagree.
- `**Calibration:**` followed by `calibrated`, `confidently-wrong` (confidence ≥ 70 and incorrect), `lucky-guess` (confidence ≤ 30 and correct) or `underconfident` (confidence 50 and correct).
- Then the explanation. It must address the justification when one was given. Correct answer + wrong reasoning means `partial`.

**Verification** (written by the agent): one bullet per verifier sub-agent with its independent answer and reasoning, then `**Agreement:** k/n`.

When every question is graded, the agent appends a `## Summary` section with score, calibration notes and topics to review.

Never delete a question or an answer. A retry is a new file that links back to the original.

## Grade protocol (per answer)

1. Pick up the question whose status is `answered`, and set it to `grading`.
2. Spawn independent verifier sub-agents (in Claude Code, the `Agent` tool), each with **only the question**, never the user's answer, justification or confidence:
   - 2 for `choice` and `short` questions,
   - 3 for `long` questions or any ambiguous item.
3. Each verifier returns its answer, its reasoning, and fact-checks of any claims (grammar rules, word meanings, kanji readings).
4. Reconcile:
   - All verifiers agree: that is the expected answer.
   - They disagree: verdict `uncertain`, and explain each reading.
5. Grade the user's response and justification against the expected answer. Assign the calibration label.
6. Write the Feedback and Verification sections and set the question to `graded`.
7. Update the syllabus mastery. Add review-queue items for `incorrect`, `partial`, `confidently-wrong` and `lucky-guess` answers (box 1). Append a session event.

## Notation

- **Ruby:** `{base|reading}`, for example `{漢字|かんじ}` or `{汉字|hànzì}`. The app renders it as `<ruby>`. The agent adds readings for characters above the user's current level.
- Romanisation (romaji, pinyin, …) is only for learners still at the script stage, unless the standard says otherwise.
- **Math:** LaTeX between dollar signs, rendered with KaTeX. Use `$…$` inline, for example `$E = mc^2$`, and `$$…$$` on its own lines for a displayed equation. Chemistry uses mhchem: `$\ce{2H2 + O2 -> 2H2O}$`. Inline math needs a non-space right after the opening `$` and right before the closing one, so prices like "$5 and $10" stay plain text. Write `\$` for a literal dollar sign. A TeX error shows the source in red instead of breaking the page.
- Standards may add notation rules for their language.

## Lessons

Frontmatter: `kind: lesson`, `subject`, `topic`, `level`. The body is free markdown. End with `## Key points` and `## Check yourself`, which links to a practice file.

## Syllabus

Frontmatter: `kind: syllabus`, `subject`. The body has one H2 per area and one list item per topic:

```markdown
## Grammar
- [particles-wa-ga] は vs が — mastery: 2/5 — last: 2026-12-29
```

The agent updates mastery (0–5) after grading.

## Session log (append-only)

`sessions/YYYY-MM-DD.md` has one H2 per event: `## 09:12 — Practice answered: practice/japanese/2026-12-29-particles.md`. The agent appends `## Summary` at the end of the session. Never rewrite earlier entries.

## Review queue

`review/queue.md` has one list item per item:

```markdown
- [ ] due: 2026-12-31 · box: 1 · src: practice/... #q2 · prompt
```

This uses Leitner boxes 1–5. The agent and the app update an item in place by changing only `due`, `box` and the checkbox. This is the single exception to the in-place edit rule.

## Attachment sidecar

`<file>.md` sits next to the file. It is written by the app's Attach page.
- Frontmatter: `kind: attachment`, `subject` (a subject id or `general`), `file: <name>`, `original_name`, `added`, `author: user`.
- Body: `## User note` (verbatim) and `## Agent notes`, which the tutor appends to.

## Run transcripts

`runs/<date>/<hhmmss>-<skill>-<id>.md` is written by the app's runner after every tutor run, including failed and cancelled ones.
- Frontmatter: `kind: run`, `skill`, `agent` (the adapter id, e.g. `claude-code`; absent in older transcripts), `status`, `created`, `ended`, `args`.
- Body: the prompt, the list of tool steps, the tutor's messages and the result.

## Agent protocol

When tutoring, the agent must:

1. Read `profile.md`, the relevant syllabus, today's and the previous session log, and open practice files before doing anything.
1a. **The subject's standard is the target.** The file named by the subject's `standard` field defines what the user must reach.
   - Assessments measure the user against it.
   - The syllabus is seeded from it.
   - Practice items mirror its formats and level.
   - Source sidecars (such as past papers) supply real examples.
   - Never present an official item as new practice. Full past papers are kept for timed mock exams.
   - Anything not taken from official material is labelled as an estimate.
2. If the subject has no standard, only the `standard` skill may run for it. If it is not `assessed`, run or continue the assessment and nothing else.
3. Write every piece of output to the right file above. Chat replies are short pointers ("Wrote `lessons/english/conditionals.md`"), not the content itself.
4. Grade only answers present in files, one question at a time, following §Grade protocol with blind verifier sub-agents. Never invent user answers, and never grade without verification.
5. After grading: update syllabus mastery, add misses to `review/queue.md`, and update `profile.md` weak areas when the evidence supports it.
6. Append a session event for every file created or graded, and a `## Summary` when the user ends the day.
7. Explain in English unless the profile notes ask for another language. Follow §Notation. Match the user's level and aim toward the formats in the subject's standard.
