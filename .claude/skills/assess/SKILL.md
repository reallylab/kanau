---
name: assess
description: Run or continue the adaptive placement assessment for one Kanau subject, measured against that subject's standard.
---

# Assessment

Argument: `subject` (a subject id from `study/profile.md` → `subjects:`).

Assessment comes first (CLAUDE.md §1.5). It runs in **rounds**. Each round is one file the user answers in the app. Every answer is graded by the `grade` skill separately, so this skill never grades.

## 1. Read context

- `study/profile.md`: the subject entry (`name`, `goal`, `date`, `standard`, `assessed`). If `assessed: true`, stop and report that the subject is already assessed.
- The subject's **standard** (the `standard` path): the target. If it is missing, stop and say the standard must be built first.
- Source material the standard cites (for example past-paper sidecars under `study/references/`).
- Existing rounds: `study/practice/<subject>/*-assessment-r*.md`
- Recent `study/attachments/**/*.md` notes for this subject, if any

## 2. Decide

- **An existing round is not fully graded** (frontmatter `status` ≠ `graded`): stop. Report that round N is still open and what's left. Never create a parallel round.
- **No rounds yet**: create round 1. It is broad: ~10–12 items spanning from beginner to the goal's level across every area of the standard. For a language, typically script → vocabulary → grammar → reading, plus whatever else the standard tests.
- **Previous rounds are graded but the signal isn't enough yet**: create the next round (~8 items). It targets the boundary where the user started failing and the areas with low or uncertain evidence. Use the grade results, the confidence labels and the justifications. Usually 2–3 rounds are enough.
- **Enough signal**: finish (step 4).

## 3. Write a round

Create `study/practice/<subject>/<today>-assessment-r<N>.md` exactly in the practice format of `docs/study-format.md`:

```markdown
---
kind: assessment
subject: <subject>
topic: placement-r<N>
round: <N>
status: open
created: <timestamp>
author: agent
derived: false
---

# <Name> placement — round <N>

Short instructions: answer honestly, use the confidence scale, don't look things up.

## Q1 {#q1 type=choice status=open}
<prompt>
- (a) …
- (b) …
- (c) …
- (d) …

### Answer

### Feedback
```

- Mirror the item styles in the standard, but **never copy an official item**.
- Use `type=choice` with 4 options for most items, and `type=short` where recall matters.
- Follow the notation rules in `docs/study-format.md` (for example, ruby for kanji and hanzi above the level being probed, except in reading items).
- Tag each question with its syllabus slug in a hidden comment: `<!-- slug: … -->`.
- No answer key in the file.

Append `## HH:MM — Assessment round <N> created: <file>` to today's session log.

## 4. Finish

When the evidence is sufficient:

- **`study/profile.md`:** edit only this subject's entry under `subjects:`.
  - `assessed: true`
  - `level:` on the scale the standard uses (CEFR, JLPT N5–N1, HSK 1–6, …).
  - `weak:` as a list of topic slugs.

  Add a dated `## Assessment — <name> (<date>)` section to the body with the evidence: per-area results, calibration and the gap to the standard.
- **`study/syllabus/<subject>.md`** (`kind: syllabus`): seed it from the standard's syllabus seed. Set mastery from the assessment evidence and order topics by gap × importance.
- **Session log:** `## HH:MM — <Name> assessed: <level>`.

End with one line describing what you wrote.
