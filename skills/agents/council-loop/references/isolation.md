# What each member's flags do

Most flags in the member commands keep the member read-only, or keep it away from the user's own rules, memory, hooks and MCP servers. The rest keep the run clean. Don't drop any.

## Claude Code

- `--tools "Read,Grep,Glob"`: the only tools it has. None of them writes or runs commands.
- `--safe-mode`: no CLAUDE.md, memory, skills, plugins, hooks, MCP servers, custom commands or agents. Managed policy and managed plugins' hooks still apply. Sign-in and the user's permission rules work as normal. Tested: the member reported no rules or memory, and only Glob, Grep and Read as tools.
- `--no-session-persistence`: the session isn't saved.
- `< /dev/null`: without it, a piped stdin makes `claude -p` wait and log "no stdin data received".
- Don't use `--bare`. It only accepts an API key and never reads a subscription sign-in.

## Codex

- `--sandbox read-only`: shell commands can't write.
- `--ignore-rules`: the user's and the project's execpolicy `.rules` files don't load. Their `allow` rules run matching commands outside the sandbox without asking, for example `git commit` or `git push`.
- `--disable hooks`: no Codex hooks run. A misspelled feature name fails with "Unknown feature flag".
- `--ignore-user-config`: the user's `config.toml` doesn't load, so their MCP servers and plugins stay out. It also drops a custom `model_provider` (pass it back, or ask the user) and, on Windows, `[windows] sandbox` (see `windows.md`). Sign-in still works.
- `--config skills.include_instructions=false`, `--config skills.bundled.enabled=false`: the model gets no skills catalog and no built-in skills.
- `--config project_doc_max_bytes=0`: the project's `AGENTS.md` doesn't load. A global `AGENTS.md` in `$CODEX_HOME` (default `~/.codex`) still does, and the brief tells the member to ignore it.
- A project's own `.codex/config.toml` applies only to a trusted project. Trust is recorded in the user's `config.toml`, which this command doesn't load, so it most likely stays off; this wasn't tested. If the project has one, mention it to the user.
- `--strict-config`: a key that a later Codex renames fails loudly instead of being ignored.
- `--ephemeral`: nothing is saved. `--skip-git-repo-check`: runs outside a repo too.
- `< /dev/null` (or `$null |` in PowerShell): Codex appends piped stdin to the prompt, and a held-open stdin would make it wait.

Status as of Codex 0.177.4 (December 2026): this command parses, every key passes `--strict-config`, and `hooks` is a valid feature name. A full review with it hasn't run yet, because the test account was out of quota.

## Where this was tested

Windows 11 only (Git Bash and PowerShell 7), with Claude Code and Antigravity as live members. Nothing has run on macOS or Linux yet. `scripts/snap.sh` is written for bash 3.2 and BSD tools, but that comes from reading the script, not from running it there.

## Antigravity

The `council-critic` agent does the work. See `antigravity.md`.
