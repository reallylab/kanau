---
name: plan
description: Write today's Kanau study plan from the profile, syllabi, review queue, recent results and each subject's target date.
---

# Daily plan

No arguments.

1. **Read**:
   - `study/profile.md`: every subject under `subjects:` (goal, date, standard, assessed, level, weak areas) and the user's notes
   - every `study/syllabus/<subject>.md` that exists
   - `study/review/queue.md`
   - the last 3 session logs
   - open practice files
   - recent attachment notes
   - each subject's standard
2. **Decide today's work**, sized for one focused day (~60–120 minutes):
   - **No subjects yet**: the plan tells the user to add one on the Profile page. Nothing else.
   - **Subject without a standard**: plan "Build standard" for it first.
   - **Subject not assessed**: plan its assessment next. Assessment comes first.
   - **Otherwise**, share the time between subjects by urgency (days left to each target date) and gap size. Within a subject, balance:
     - due reviews
     - the biggest gap × importance in the standard
     - unfinished practice
     - one stretch item at the goal's level
   - Surface any `## Questions for the user` from a standard.
3. **Write** `study/plans/<today>.md`. If it already exists, append a `## Revised HH:MM` section instead of rewriting.
   - Frontmatter: `kind: plan`, `created`, `author: agent`, `derived: false`.
   - Body:
     - Days left for each subject with a date.
     - A short rationale.
     - An ordered checklist. Each item names what to do in the app: "Answer open practice X", "Ask for a Japanese lesson on 〜ようにする", "Practice: English reading inference", "Review 5 due items".
     - Links to existing files where relevant.
   - Don't create lessons or practice here. The user starts those from the app.
4. **Session log**: `## HH:MM — Plan written: <file>`.

End with one line.
