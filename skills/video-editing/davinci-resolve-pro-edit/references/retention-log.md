# Retention log: compact, a summary only (references/retention-review.md says how to update it)

**Size rules (this file is read into an agent's context; keep it under ~60 lines):**
- At most 20 pattern rows, one line each. A pattern that becomes a rule shrinks to a pointer to the spec. One that later
  data contradicts is marked "rejected" and deleted at the next update.
- One line per video. Keep the latest 15; fold older ones into the pattern counts and delete their lines.
- No narrative here. Each video's full findings stay with its edit: `<work dir>/retention_<date>/findings.md` and
  `retention.md` (cleanup.py copies them into `<media dir>/retention_kit/`).

## Patterns
Rows A and B are already rules in editing-spec.md (A: chapters are the viewers' menu, section 7; B: compress build-along
stretches, section 2). Add your own channel's rows below.
| id | pattern (and the lever) | evidence: videos, key numbers | status |
|---|---|---|---|

## Videos reviewed (latest 15)
| reviewed | video (published title) | length | avg view | vs similar videos | detail |
|---|---|---|---|---|---|
