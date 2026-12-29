# Study vault format (contract)

The app and the tutor agent both read and write these files. **This doc is binding.** Change it together with the code, and keep old files readable.

## Layout

```
study/
  profile.md                         # goals, exam date, levels, assessed flags
  syllabus/english.md                # topics + mastery
  syllabus/japanese.md
  plans/2026-12-29.md                # daily plan (agent)
  sessions/2026-12-29.md             # append-only day log
  lessons/<subject>/<topic-slug>.md  # explanations (agent)
  practice/<subject>/2026-12-29-<slug>.md   # question sets, answers, feedback
  review/queue.md                    # spaced-repetition items
  runs/2026-12-29/<hhmmss>-<skill>-<id>.md  # transcript of every tutor run (app-written)
  attachments/2026-12-29/<file>      # raw media
  attachments/2026-12-29/<file>.md   # sidecar note
  references/mext/
    index.md                         # the Research Student past papers + source URLs
    standard-english.md              # THE target standard
    standard-japanese.md
    papers/<year>/research-student/<paper>.pdf      # official JASSO papers (read-only)
    papers/<year>/research-student/<paper>.pdf.md   # sidecar: structure, transcription, answers, tags
```

`references/` holds external source material and only covers the **Research Student** category. The PDFs are never modified. Sidecars and standards use `kind: reference`.

- `<subject>` is `english` or `japanese`.
- Slugs are lowercase ASCII with hyphens.
- Dates are ISO `YYYY-MM-DD` in local time.
- Timestamps are ISO 8601 with offset.

## Common frontmatter

Every file starts with YAML frontmatter:

```yaml
---
kind: lesson | practice | assessment | plan | session | profile | syllabus | review | attachment
subject: english | japanese        # omit for cross-subject files
created: 2026-12-29T09:00:00+07:00
author: agent | user | app
derived: false                     # true = safe to regenerate
---
```

## profile.md

```yaml
---
kind: profile
exam: { name: MEXT, category: research-student, date: 2027-06, track: science }   # set full date once known
english: { assessed: false, level: null, weak: [] }
japanese: { assessed: false, jlpt: null, weak: [] }
---
```

`exam.track` is optional and is either `humanities` (the (A) papers, 文科系) or `science` (the (B) papers, 理科系). The user sets it on the Profile page. The tutor uses it to choose which past papers serve as mocks. When it is missing, ask the user.

The body is free notes about goals and preferences. Only the agent updates levels, and only after an assessment or grading.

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
- The set-level `status` is derived: `open` while every question is open, `graded` when all are graded, otherwise `in-progress`.

**Answer** (written by the app, verbatim, on submit):
- `<!-- answered: <timestamp> -->`
- `**Response:**`, then the answer on the following lines. Every line is prefixed with `> `, so user text can never be mistaken for a heading. For `choice` questions the response is the option key, e.g. `(b)`.
- `**Confidence:**` followed by exactly one of `0`, `30`, `50`, `70`, `90`, `100`. It is required.
- `**Justification:**`, then free text on the following lines, also `> `-prefixed. Nothing follows if none was given.
- Parsers strip the `> ` prefix. Older files with an inline `**Response:** text` are still read.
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
2. Spawn verifier sub-agents (Claude Code `Agent` tool), each with **only the question**, never the user's answer, justification or confidence:
   - 2 for `choice` and `short` questions,
   - 3 for `long` questions or any ambiguous item.
3. Each verifier returns its answer, its reasoning, and fact-checks of any claims (grammar rules, word meanings, kanji readings).
4. Reconcile:
   - All verifiers agree: that is the expected answer.
   - They disagree: verdict `uncertain`, and explain each reading.
5. Grade the user's response and justification against the expected answer. Assign the calibration label.
6. Write the Feedback and Verification sections and set the question to `graded`.
7. Update the syllabus mastery. Add review-queue items for `incorrect`, `partial`, `confidently-wrong` and `lucky-guess` answers (box 1). Append a session event.

## Japanese text

- **Ruby (furigana):** `{漢字|かんじ}`. The app renders it as `<ruby>`. The agent adds readings for any kanji above the user's current JLPT level.
- Romaji is only for kana-stage learners.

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
- Frontmatter: `kind: attachment`, `subject` (`english` | `japanese` | `general`), `file: <name>`, `original_name`, `added`, `author: user`.
- Body: `## User note` (verbatim) and `## Agent notes`, which the tutor appends to.

## Run transcripts

`runs/<date>/<hhmmss>-<skill>-<id>.md` is written by the app's runner after every tutor run, including failed and cancelled ones.
- Frontmatter: `kind: run`, `skill`, `status`, `created`, `ended`, `args`.
- Body: the prompt, the list of tool steps, the tutor's messages and the result.

## Agent protocol

When tutoring, Claude must:

1. Read `profile.md`, the relevant syllabus, today's and the previous session log, and open practice files before doing anything.
1a. **The MEXT Research Student standards are the target.** `references/mext/standard-<subject>.md` defines what the user must reach.
   - Assessments measure the user against it.
   - The syllabus is seeded from it.
   - Practice items mirror its formats and level.
   - The past-paper sidecars supply real examples.
   - Never present an official past-paper item as new practice. Full past papers are kept for timed mock exams.
2. If the subject is not `assessed`, run or continue the assessment and nothing else.
3. Write every piece of output to the right file above. Chat replies are short pointers ("Wrote `lessons/english/conditionals.md`"), not the content itself.
4. Grade only answers present in files, one question at a time, following §Grade protocol with blind verifier sub-agents. Never invent user answers, and never grade without verification.
5. After grading: update syllabus mastery, add misses to `review/queue.md`, and update `profile.md` weak areas when the evidence supports it.
6. Append a session event for every file created or graded, and a `## Summary` when the user ends the day.
7. Explain in English. Japanese content follows the ruby rule. Match the user's level and aim toward the style of the MEXT Research Student English and Japanese tests.
