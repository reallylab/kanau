---
name: assess
description: Run or continue the adaptive placement assessment for one subject (english or japanese) in Kanau, measured against the MEXT Research Student standard.
---

# Assessment

Argument: `subject` (`english` | `japanese`).

Assessment comes first (CLAUDE.md §1.5). It runs in **rounds**. Each round is one file the user answers in the app. Every answer is graded by the `grade` skill separately, so this skill never grades.

## 1. Read context

- `study/profile.md` (if `<subject>.assessed: true`, stop and report that the subject is already assessed)
- `study/references/mext/standard-<subject>.md`: the target. If it is missing, use the past-paper sidecars `study/references/mext/papers/*/research-student/*.pdf.md`, or read the PDFs directly.
- Existing rounds: `study/practice/<subject>/*-assessment-r*.md`
- Recent `study/attachments/**/*.md` notes for this subject, if any

## 2. Decide

- **An existing round is not fully graded** (frontmatter `status` ≠ `graded`): stop. Report that round N is still open and what's left. Never create a parallel round.
- **No rounds yet**: create round 1. It is broad: ~10 items spanning low to MEXT level across every section of the standard.
  - japanese: kana → N5 → N4 → N3 → N2 grammar, vocabulary, kanji reading and reading comprehension.
  - english: grammar, vocabulary, reading.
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

# <Subject> placement — round <N>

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

- Mirror the item styles of the MEXT Research Student papers, but **never copy an official item**.
- Use `type=choice` with 4 options for most items, and `type=short` where recall matters.
- Japanese: add ruby `{漢字|かんじ}` for kanji above the level being probed, except in kanji-reading items.
- No answer key in the file.

Append `## HH:MM — Assessment round <N> created: <file>` to today's session log.

## 4. Finish

When the evidence is sufficient:

- **`study/profile.md`:** edit only this subject's frontmatter entry.
  - `assessed: true`
  - The level: `level:` as CEFR for english, `jlpt:` as N5–N1 for japanese.
  - `weak:` as a list of topic slugs.

  Add a dated `## Assessment — <subject> (<date>)` section to the body with the evidence: per-area results, calibration and the gap to the MEXT standard.
- **`study/syllabus/<subject>.md`** (`kind: syllabus`): seed it from the standard's syllabus seed. Set mastery from the assessment evidence and order topics by gap × exam frequency.
- **Session log:** `## HH:MM — <Subject> assessed: <level>`.

End with one line describing what you wrote.
