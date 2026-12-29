---
name: practice
description: Create a new Kanau practice set for an assessed subject, optionally on a given topic, in MEXT Research Student style.
---

# Practice set

Arguments: `subject` (`english` | `japanese`), optional `topic` (free text or a syllabus slug).

1. **Read**: `study/profile.md`, `study/syllabus/<subject>.md`, `study/references/mext/standard-<subject>.md`, `study/review/queue.md` (due items), the last few graded practice files for this subject, and recent attachment notes for this subject. If the subject is not `assessed: true`, stop and say so.
2. **Choose the focus**: the given topic or, if none, the highest-priority gap. Priority is low mastery × exam frequency, plus due review items and recent `confidently-wrong` answers. Mix in 1–2 review items when some are due.
3. **Write** `study/practice/<subject>/<today>-<topic-slug>.md` in the practice format from `docs/study-format.md`:
   - Frontmatter: `kind: practice`, `subject`, `topic: <slug>`, `status: open`, `created`, `author: agent`, `derived: false`.
   - 6–8 questions: `## Q<n> {#q<n> type=<choice|short|long> status=open}`, each followed by empty `### Answer` and `### Feedback` sections.
   - Graded difficulty, finishing at MEXT level. Mirror MEXT item formats but **never copy official items**. No answer key in the file.
   - Japanese: ruby `{漢字|かんじ}` above the user's level.
   - If the set comes from an attachment, link it in the intro.
4. **Session log**: `## HH:MM — Practice created: <file>`.

End with one line naming the file and its focus.
