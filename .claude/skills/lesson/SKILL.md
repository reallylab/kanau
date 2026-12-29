---
name: lesson
description: Write a Kanau lesson (explanation) for an assessed subject on one topic, plus a short check-yourself practice set.
---

# Lesson

Arguments: `subject` (`english` | `japanese`), optional `topic`.

1. **Read**: `study/profile.md`, `study/syllabus/<subject>.md`, `study/references/mext/standard-<subject>.md`, recent graded practice for this subject (especially wrong answers and their justifications), and attachment notes for this subject. If the subject is not `assessed: true`, stop and say so.
2. **Pick the topic**: the given one, or the top-priority gap from the syllabus and recent mistakes.
3. **Write** `study/lessons/<subject>/<topic-slug>.md`. If it already exists, write `<topic-slug>-<today>.md` instead and never overwrite.
   - Frontmatter: `kind: lesson`, `subject`, `topic`, `level`, `created`, `author: agent`, `derived: false`.
   - Body:
     - A clear explanation pitched at the user's level.
     - Contrasts with commonly confused forms.
     - Example sentences (Japanese with ruby `{漢字|かんじ}` and English glosses).
     - How this shows up on the MEXT Research Student test.
     - A section addressing the user's own past mistakes on this topic, if any.
   - End with `## Key points` and `## Check yourself`. The second links to the practice file from step 4.
4. **Write** a short practice set (3–4 questions) on the topic at `study/practice/<subject>/<today>-<topic-slug>-check.md`, following the `practice` skill's format.
5. **Session log**: `## HH:MM — Lesson written: <lesson file>` and `## HH:MM — Practice created: <check file>`.

End with one line naming both files.
