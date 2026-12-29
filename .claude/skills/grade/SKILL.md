---
name: grade
description: Grade ONE submitted answer in a Kanau practice/assessment file using blind verifier sub-agents. Started by the Kanau app when the user submits an answer.
---

# Grade one answer

Arguments: `file` (e.g. `study/practice/japanese/2026-12-29-particles.md`), `question` (e.g. `q3`).

Follow CLAUDE.md §1 and `docs/study-format.md` §Grade protocol exactly. Steps:

1. **Read** the file. Find `## Q<n> {#<question> ...}`. Its status should be `grading` (the app sets it). If it is `graded`, stop and report that. If its `### Answer` is empty, stop: never invent an answer.
2. **Extract** the question: the prompt and the options only. Separately note the user's **Response**, **Confidence** and **Justification** (the lines prefixed `> ` are verbatim user text).
3. **Spawn verifiers**: independent sub-agents running in parallel (in Claude Code, the Agent tool, all in one message):
   - 2 verifiers for `type=choice` and `type=short`; 3 for `type=long` or anything ambiguous.
   - Give each verifier ONLY the question text and options, plus: "Solve this independently. Give your answer, your reasoning, and fact-check any rule, meaning, reading or grammar point you rely on. Say if the item is ambiguous or has more than one defensible answer."
   - **Never** include the user's answer, confidence or justification in a verifier prompt.
4. **Reconcile.** If every verifier agrees, that is the expected answer. If they disagree, the verdict is `uncertain`: explain each defensible reading. Never claim certainty you don't have.
5. **Grade** the user's response against the expected answer:
   - `correct`, `partial` (right answer with wrong reasoning in the justification, or a partly right answer) or `incorrect`.
   - Calibration label: `confidently-wrong` (confidence ≥ 70 and incorrect), `lucky-guess` (≤ 30 and correct), `underconfident` (50 and correct), otherwise `calibrated`.
6. **Write** into the file, inside this question only. Use Edit, and never touch `### Answer` or any other question:
   - Under `### Feedback` (create the heading after the Answer section if missing):
     `**Result:** <verdict>`
     `**Calibration:** <label>`
     then the explanation: why the expected answer is right, what the user got right or wrong, a direct response to their justification, and one short tip or memory hook. Follow the notation rules in `docs/study-format.md` (for example, ruby for kanji and hanzi above the user's level). Explain in English.
   - Under `### Verification`: one bullet per verifier (`- **Verifier A:** <answer> — <reasoning, 1–3 sentences>`), then `- **Agreement:** k/n`.
   - Change the heading's `status=grading` to `status=graded`.
   - Update the frontmatter `status` too: `graded` if every question is now graded, otherwise `in-progress`.
7. **If every question in the file is now graded**, append `## Summary` at the end of the file: score, a calibration overview (confidence vs results) and topics to review.
8. **Progress** (only when the subject is assessed, i.e. this is not an assessment file; the subject id is the file's frontmatter `subject`):
   - Update the topic's mastery (0–5) and `last:` date in `study/syllabus/<subject>.md`.
   - For `incorrect`, `partial`, `confidently-wrong` or `lucky-guess`, append to `study/review/queue.md` (create it with frontmatter `kind: review` if missing): `- [ ] due: <tomorrow> · box: 1 · src: <file> #<question> · <short prompt>`
9. **Session log:** append `## HH:MM — Graded <QUESTION>: <file> — <verdict>` to `study/sessions/<today>.md`, appending only.

End with one line, e.g. `Graded q3: incorrect (confidently-wrong), 2/2 verifiers agree.`
