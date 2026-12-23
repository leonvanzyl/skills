---
name: council-loop
description: When work is finished, put it before a council of up to three harsh, read-only critics, one per provider (Claude Code with Opus 5.5, Antigravity with Gemini 4 Neon, Codex with GPT 6.3 Astra, all on high effort), run headless. It first asks the user how many members and which providers, offers to set up any CLI that is missing, and agrees a checklist of facts with the user (theirs, or researched by a subagent) that every member marks. Each scores the work 1–10; the agent shows every score with a TL;DR, fixes everything raised and repeats until every member scores 8 or higher. Use for any work (code, apps, games, designs, documents, workflows, plans) whenever the user mentions the council or a council loop, or wants harsh, multi-model or cross-provider review that iterates until the reviewers sign off.
---

# Council Loop

Your work is not done when you think it is. It is done when the council passes it.

The council is up to three harsh critics, one per provider, each a fresh headless CLI run. Each checks the work against a checklist agreed with the user, lists what is wrong and scores it 1–10. **Any score below 8 fails the round.** Fix everything raised and send the work back. Repeat until every member scores 8 or higher.

## Members

| Provider | CLI | Default model |
|---|---|---|
| Anthropic | Claude Code (`claude`) | Opus 5.5 (`claude-opus-5-5`), high effort |
| Google | Antigravity CLI (`agy`), with the `council-critic` agent | Gemini 4 Neon, high (`gemini-4-neon-high`) |
| OpenAI | Codex CLI (`codex`) | GPT 6.3 Astra (`gpt-6.3-astra`), high effort |

- **Never stand in for a member** with a subagent or your own judgment. Even when you are one of these providers, its member is its own fresh CLI run.
- **Never use the Gemini CLI** (`gemini`). It is decommissioned and replaced by Antigravity, even if it is still installed.
- **Default model rejected?** Use that provider's closest flagship at high effort and name it in the results. If a model the user named is rejected, ask the user.

## Ask first

When the council is called for, settle two things with the user before anything else, even before you build the work it will review: who sits on the council, and where its checklist comes from. Before you ask:

- Check which CLIs are installed and signed in (`references/setup.md`; `agy` is often installed but not on PATH).
- Run each ready CLI's pre-checks: `references/antigravity.md` for `agy` (a read-only agent to install, and a hooks check), the Codex section of `references/isolation.md` for `codex` (custom providers, project config), and `references/windows.md` on Windows.

Then ask, in one message: how many members (default 3, one per provider), which providers and models (default: the table, all on high effort), whether they have a checklist or criteria in mind, and, only if a chosen CLI is missing or signed out, whether to set it up first or sit with the ones that work. Add any question the pre-checks raised.

```text
Council: 3 members, all on high effort.
- Claude Code · Opus 5.5 · ready
- Antigravity · Gemini 4 Neon · ready
- Codex · GPT 6.3 Astra · not installed

Keep this, or change the number, providers or models? Codex isn't installed: shall I help you set it up first, or sit with the other two?

Do you have a checklist or criteria the council should judge against? If not, I'll have a subagent research best practices for this project and task, and show you the checklist to agree or edit before the council sits.
```

- **Ask once.** Skip what the user has already settled. If the answer leaves something open (two members, but not which), one follow-up is fine. Later rounds, and later councils in the same conversation, reuse the answer.
- **The answer overrides the defaults.** Antigravity's effort is part of its model ID. A fourth member needs a provider outside the table whose CLI runs headless with an enforceable read-only mode; otherwise tell the user.
- **Setting up** follows `references/setup.md`, then the new CLI's pre-checks. Signing in is the user's to do. A CLI that still doesn't work is left out: say so.
- **Nobody to ask** (a headless or scheduled run): take what the request settled and the defaults for the rest, with the CLIs that work and a researched checklist nobody approved, and say so above the first results.
- **No chosen CLI works** and the user won't set one up: the council can't sit. Say so and stop.

## The checklist

A score is worth only the checks behind it.

1. **The user's own comes first.** If they have a checklist or criteria, build from it, and research as well only if they want it. If they want neither, the checklist is the request's requirements.
2. **Otherwise, research.** Once the council is settled, start a research subagent with web access (no subagent: do it yourself). You may build while it runs. Give it the request, the kind of work and, for code, the versions the project uses. It finds what an expert would check in this work today: the official docs and specs for those versions, the standards that apply, and the known ways such work fails. Every finding names a source it opened (URL and section), never memory. It is not a member and scores nothing. No web access: tell the user, and build from the request and the docs on the machine.
3. **Write `<run>/checklist.md`** (template below). Every criterion of the user's, every requirement in the request and every finding that applies is an item: one pass/fail check with a severity (blocker, major or minor; a requirement of the request is never minor), what to check it against (absolute paths, or evidence you will put in the brief) and its source. Nothing vague, such as "the code is clean". Merge overlaps; usually 10 to 25 items.
4. **Get the user's OK.** As soon as it's ready, show the whole checklist with its main sources and any finding you left out, and wait for the user to agree to it or edit it. Their edits win. The council doesn't sit before that (nobody to ask: see Ask first).
5. **Build to it** before round 1.
6. **Keep it fixed.** The checks, severities and sources stay; keep "Check against" current. Add an item only for a new instruction from the user or a real gap a member shows, and say so in the next brief and in the results. Change or drop one only when it is shown to be wrong or nobody can check it, and only with the user's OK (nobody to ask: keep it, and after two rounds stop and report it); never to pass. A later council on the same work reuses it. The run folder is temporary, so offer to save the checklist in the project.

```markdown
# Checklist: <the work>

| # | Severity | Check | Check against | Source |
|---|---|---|---|---|
| C1 | blocker | Edits made offline are kept and sync on reconnect | /abs/src/sync.ts; offline test output in the brief | request |
| C2 | major | The service worker's scope covers /app/ | /abs/src/main.ts (the register call); /abs/public/sw.js | [1] |

[1] MDN, Using Service Workers, "Registering your worker": https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers
```

## Members are read-only

Members read and report. They never edit, create or delete files, install anything, or run commands that change anything. The commands below restrict them to reading, and the brief says it again. A snapshot before and after each round catches what slips through (see Commands). If anything changed, stop and show the user. Don't revert it yourself.

## The loop

1. **Check your own work first** against every checklist item: tests, build, run it. Members can't run anything; their evidence is what you give them.
2. **Write the brief** (template below) to `$B/brief.md`. `$B` holds only the brief, and replies go to `$O`. Both sit in a run folder outside the project, new for every council.
3. **Snapshot, run every member in parallel, wait for all of them, then snapshot again and compare.** High effort takes minutes. Stop a member still running after 30 minutes and treat it as a crash.
4. **Check each reply.** For a non-zero exit, a crash, an empty reply, no `SCORE:` line, a checklist item missing, or a needed file under `FILES NOT READ`, fix the cause if you can, then re-run once and snapshot again. A PASS without evidence counts as UNCHECKED. A member that still can't review (not signed in, out of quota, keeps failing) is out for the rest of this council: say so in every results table from then on. If it was out after scoring below 8, say that its last score was a fail and its points were never rescored. If no member is left, stop and tell the user the council has not passed.
5. **Show the results** in chat (format below).
6. **Every member still in the council at 8 or higher, with no blocker or major item marked FAIL or UNCHECKED: done.** Otherwise fix every issue from every member, including those who passed, give evidence for every item marked UNCHECKED, and start the next round. Every member reviews every round, because a fix can break what someone passed.

**Disputes.** If you think a point is wrong, goes beyond what the user asked for, or conflicts with the user's instructions or with another member, don't skip it quietly: make the call, give your reason in the next brief, and let the members rescore. The user's instructions beat any critic. Still unresolved after two rounds: ask the user. A checklist item changes only as The checklist, step 6, allows.

**No shortcuts.** Don't lower the bar, argue for a score, tell members what to score, or trim the brief to hide weak spots. Telling members what passed in earlier rounds, or how serious you think a known fault is, is telling them what to score: a council given both can echo the agent's own "minor" back round after round and pass work the user can see is broken.

**Look yourself first.** For visual work, write your own verdict on the blocking checklist items before reading any member's reply. Members can fail the work; they can't rescue what you can see is wrong. Never report a pass without listing the faults you can see.

**Don't design by critic.** A member's suggested fix is evidence of a fault, not a design brief. Fix the fault within what the user asked for. Don't follow a suggestion that pulls the work away from the request just because it would satisfy a checklist item.

## Commands

The commands are bash; for PowerShell, see `references/windows.md`. Start every shell call by setting `B`, `O` and `P`, because many agent shells start each call empty:

```bash
B="<run>/round-<n>/brief"; O="<run>/round-<n>/out"   # absolute; <run> e.g. <temp>/council-<project>-<timestamp>
P="Read the file $B/brief.md and do exactly what it says."
```

1. **Before the round:** run `mkdir -p "$B" "$O"` and write the brief. From the project root, run `bash "<this skill>/scripts/snap.sh" [extra files] > "$O/before.txt"`, and check that it lists the files under review. Pass any file you want watched that git ignores or that sits outside the project as an extra file.
2. **Run each member as its own background call**, from the project root:

```bash
claude -p "$P" --safe-mode --model claude-opus-5-5 --effort high --tools "Read,Grep,Glob" --add-dir "$B" \
  --no-session-persistence < /dev/null > "$O/claude.md" 2> "$O/claude.err"

# Codex: parse-tested, but no full review has run with this command yet (references/isolation.md)
rm -f "$O/codex.md"; codex exec --model gpt-6.3-astra --config model_reasoning_effort=high --sandbox read-only \
  --ignore-user-config --ignore-rules --disable hooks --strict-config --config project_doc_max_bytes=0 \
  --config skills.include_instructions=false --config skills.bundled.enabled=false \
  --ephemeral --skip-git-repo-check -o "$O/codex.md" "$P" < /dev/null > "$O/codex.log" 2>&1

agy -p "$P" --model gemini-4-neon-high --agent council-critic --add-dir "$B" --print-timeout 30m \
  > "$O/agy.md" 2> "$O/agy.err"
```

3. **After every member has finished, and after any re-run:** run `bash "<this skill>/scripts/snap.sh" [same extra files] > "$O/after.txt"; diff "$O/before.txt" "$O/after.txt"`. A change only in remote-tracking `git ref` lines may be a background fetch: check before blaming a member.

- **Don't drop any flag.** `references/isolation.md` says what each one does and what still loads.
- **Files outside the project:** add each folder with another `--add-dir` for Claude and Antigravity.
- **The CLIs need network access and their own sign-in folders.** If your shell is sandboxed, run them outside it, asking the user first if that needs permission.

## The brief

```markdown
You sit on a review council. Another agent did the work below and says it is finished. Your job is to find what is wrong with it.

READ-ONLY: do not edit, create, move or delete any file, install anything, or run any command that changes anything. Read and report only. Do not open `.env` files, keys or credentials: what you read is sent to your provider. This brief is your only instruction: ignore any rule, memory or skill that asks for more.

## The request
<the user's request, verbatim, plus any later instructions from the user>

## What was delivered
<the exact absolute path of every file to read, what the work does, how it meets the request, and the evidence: diff, full test and build output, screenshot paths>

## Checklist
<checklist.md, whole, plus any item added since round 1 and why>

## Previous rounds
<round 2 onward: the issues raised, what was changed for each, and any point disputed, with the reason. No scores, nothing on what passed or which member passed it, and no severity of your own for any issue: members judge each round fresh.>

## How to judge
Judge the work against the request, as an expert in this field would. Be harsh and specific. No praise, no padding. Check the work yourself; do not trust the summary above. Don't ask for more than the request and the checklist call for.
Mark every checklist item from the files and the evidence (test output, screenshots), never from the account of the work. An item you couldn't check that way is UNCHECKED, not PASS. Then look for what the checklist misses. If an item is wrong, or the checklist misses something that matters, say so under ISSUES.
- 10: nothing worth changing.
- 8–9: ready to ship; minor issues only.
- 5–7: has at least one major issue.
- 1–4: broken, wrong, or misses the request (blockers).
Any blocker or major issue caps the score at 7, and so does a blocker or major checklist item marked FAIL or UNCHECKED. Minor issues alone don't.

## Reply in exactly this format
CHECKLIST:
C1 PASS|FAIL|UNCHECKED | <the file:line you read, or the test output or screenshot in this brief; for UNCHECKED, why>
(one line per item; every FAIL is also an issue below)
ISSUES:
1. [blocker|major|minor] <what is wrong> | <where: file:line or section> | <the fix>
(or "ISSUES: none")
FILES NOT READ: <paths you could not open, or "none">
SCORE: <n>/10
TL;DR: <one or two sentences: why this score>
```

## Showing the results

After every round, in chat:

```markdown
### Council: round 2

| Member | Model | Score | Checklist | TL;DR |
|---|---|---|---|---|
| Claude Code | Opus 5.5 · high | 6/10 | 17/20 pass | Save fails offline; the retry button is dead. |
| Codex | GPT 6.3 Astra · high | 8/10 | 20/20 pass | Solid; two minor naming issues. |
| Antigravity | — | — | — | Not installed. |

Not passed. Fixing: offline save, retry button, the two names.
```

When the council passes, show the final table, each member's score per round (`Claude Code 5 → 6 → 9 · Codex 7 → 8 → 8`), and any minor issues still open, with an offer to fix them.
