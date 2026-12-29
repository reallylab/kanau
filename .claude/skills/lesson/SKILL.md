---
name: lesson
description: Write a Kanau lesson (explanation) for an assessed subject on one topic, plus a short check-yourself practice set.
---

# Lesson

Arguments: `subject` (a subject id from `study/profile.md` → `subjects:`), optional `topic`.

1. **Read**:
   - `study/profile.md`: the subject entry. If it is not `assessed: true`, stop and say so.
   - `study/syllabus/<subject>.md`
   - The subject's standard (its `standard` path)
   - Recent graded practice for this subject, especially wrong answers and their justifications
   - Attachment notes for this subject
2. **Pick the topic**: the given one, or the top-priority gap from the syllabus and recent mistakes.
3. **Write** `study/lessons/<subject>/<topic-slug>.md`. If it already exists, write `<topic-slug>-<today>.md` instead and never overwrite.
   - Frontmatter: `kind: lesson`, `subject`, `topic`, `level`, `created`, `author: agent`, `derived: false`.
   - Body:
     - A clear explanation pitched at the user's level.
     - Contrasts with commonly confused forms.
     - Example sentences with English glosses, following the notation rules in `docs/study-format.md`.
     - How this shows up in the goal, for example on the exam named in the standard.
     - A section addressing the user's own past mistakes on this topic, if any.
   - End with `## Key points` and `## Check yourself`. The second links to the practice file from step 4.
4. **Write** a short practice set (3–4 questions) on the topic at `study/practice/<subject>/<today>-<topic-slug>-check.md`, following the `practice` skill's format.
5. **Session log**: `## HH:MM — Lesson written: <lesson file>` and `## HH:MM — Practice created: <check file>`.

End with one line naming both files.
