---
name: plan
description: Write today's Kanau study plan from the profile, syllabus, review queue, recent results and the days left to the MEXT exam.
---

# Daily plan

No arguments.

1. **Read**:
   - `study/profile.md` (exam date, levels, weak areas)
   - both syllabi (if present)
   - `study/review/queue.md`
   - the last 3 session logs
   - open practice files
   - recent attachment notes
   - both MEXT standards
2. **Decide today's work**, sized for one focused day (~60–120 minutes):
   - **Subject not assessed**: plan its assessment first. Assessment comes first.
   - **Otherwise**, balance by days left:
     - due reviews
     - the biggest gap × exam frequency
     - unfinished practice
     - one stretch item at MEXT level
3. **Write** `study/plans/<today>.md`. If it already exists, append a `## Revised HH:MM` section instead of rewriting.
   - Frontmatter: `kind: plan`, `created`, `author: agent`, `derived: false`.
   - Body:
     - Days left to the exam.
     - A short rationale.
     - An ordered checklist. Each item names what to do in the app: "Answer open practice X", "Ask for a Japanese lesson on 〜ようにする", "Practice: English reading inference", "Review 5 due items".
     - Links to existing files where relevant.
   - Don't create lessons or practice here. The user starts those from the app.
4. **Session log**: `## HH:MM — Plan written: <file>`.

End with one line.
