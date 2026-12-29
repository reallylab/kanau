---
name: practice
description: Create a new Kanau practice set for an assessed subject, optionally on a given topic, in the style of that subject's standard.
---

# Practice set

Arguments: `subject` (a subject id from `study/profile.md` → `subjects:`), optional `topic` (free text or a syllabus slug).

1. **Read**:
   - `study/profile.md`: the subject entry. If it is not `assessed: true`, stop and say so.
   - `study/syllabus/<subject>.md`
   - The subject's standard (its `standard` path)
   - `study/review/queue.md`: due items
   - The last few graded practice files for this subject
   - Recent attachment notes for this subject
2. **Choose the focus**: the given topic or, if none, the highest-priority gap. Priority is low mastery × importance in the standard, plus due review items and recent `confidently-wrong` answers. Mix in 1–2 review items when some are due.
3. **Write** `study/practice/<subject>/<today>-<topic-slug>.md` in the practice format from `docs/study-format.md`:
   - Frontmatter: `kind: practice`, `subject`, `topic: <slug>`, `status: open`, `created`, `author: agent`, `derived: false`.
   - 6–8 questions: `## Q<n> {#q<n> type=<choice|short|long> status=open}`, each followed by empty `### Answer` and `### Feedback` sections.
   - Graded difficulty, finishing at the goal's level. Mirror the item formats in the standard but **never copy official items**. No answer key in the file.
   - Follow the notation rules in `docs/study-format.md`.
   - If the set comes from an attachment, link it in the intro.
4. **Session log**: `## HH:MM — Practice created: <file>`.

End with one line naming the file and its focus.
