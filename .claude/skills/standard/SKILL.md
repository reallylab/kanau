---
name: standard
description: Build the target standard for one Kanau subject from the user's goal, attached official material and known exam specs. It defines what the tutor assesses and teaches toward.
---

# Build a standard

Argument: `subject` (a subject id from `study/profile.md` → `subjects:`).

The standard is **the target** for a subject. Assessment measures the user against it, the syllabus is seeded from it, and practice mirrors its formats and level. Every later run depends on it, so be accurate and say where each claim comes from.

## 1. Read context

- `study/profile.md`: the subject's `name`, `goal`, `date` and `standard` path. Stop if the subject is missing.
- If the `standard` file already exists, stop and report that it does. Never overwrite a standard. A revision is a new file (see step 4).
- The user's notes in the profile body.
- Attachments for this subject: `study/attachments/**/*.md` with `subject: <id>` (and `general`). Official sample papers, syllabi or textbook pages here are the **best evidence**. Read the attached files themselves (PDFs, images), not just the notes.
- Existing standards in `study/references/**/standard*.md`, as examples of depth and layout (for instance `references/mext/standard-japanese.md`, if the user has picked the shipped MEXT standard).

## 2. Decide what kind of goal this is

- **A public exam with a known format** (JLPT, HSK, TOPIK, DELE, IELTS, …): describe its real format (sections, item types, timing, scoring, pass marks) as published by the exam body. If official sample papers are attached, analyse them as the MEXT standards do: item formats, points tested, frequency and recurring traps.
- **A level without an exam** ("hold a 10-minute conversation", "read manga without a dictionary"): translate it into a concrete level (CEFR, or a JLPT/HSK equivalent) and observable can-do statements.
- **Unclear goal**: write the best reading of it, and add a `## Questions for the user` section that the plan surfaces in the app.

## 3. Write the standard

Write the file at the subject's `standard` path, normally `study/references/<id>/standard.md`:

```markdown
---
kind: reference
subject: <id>
created: <timestamp>
author: agent
derived: false
sources: <what this is built from: attached papers, official spec, general knowledge>
---

# <Name> — standard

## 1. Goal and format
## 2. What is tested (with rough shares)
## 3. Level (estimate) and what "reaching the goal" looks like
## 4. Recurring traps / common difficulties
## 5. Syllabus seed
## <Area>
- [slug] title — mastery: 0/5 — last: never
## 6. Practice guidance for the tutor
```

Rules:

- **Label every estimate as an estimate.** Distinguish facts taken from official material from your own judgement. Cite where official information comes from (the exam body's name and document title). Never invent pass marks or statistics.
- The syllabus seed uses exactly the syllabus line format from `docs/study-format.md` §Syllabus, grouped by H2 area, with lowercase ASCII slugs.
- If official items are attached, **never present them as new practice**. Keep them for mock exams.
- Language notation follows `docs/study-format.md` (for example, ruby `{漢字|reading}` for kanji and hanzi).
- Explain in English.

## 4. Revising

If the user asks for a revision (via a plan item or a note), write `standard-<today>.md` next to the old one. Tell the user in your summary to select it on the Profile page. Never edit the old file.

## 5. Log

Append `## HH:MM — Standard written: <file>` to today's session log.

End with one line naming the file and the kind of goal.
