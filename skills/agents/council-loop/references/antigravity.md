# Antigravity (`agy`) as a council member

## Finding it

`setup.md` covers where `agy` lives when it isn't on PATH. `agy models` lists the model IDs, and the effort is part of the ID (`gemini-4-neon-high`, `gemini-4-neon-medium`, ...).

## Pre-checks

1. **Install or update the `council-critic` agent.** If `~/.gemini/config/agents/council-critic/agent.md` is missing or differs from this skill's `assets/council-critic.md`, copy the asset there, tell the user, and check that `agy agents` lists it.
2. **Check for hooks.** The agent keeps hooks, and a hook can run shell commands. From the project root, run `agy -p "/hooks"`. In Git Bash, prefix it with `MSYS_NO_PATHCONV=1`, or Git Bash rewrites `/hooks` into a file path. It uses no model turn and no quota.
   - **No hooks:** the command exits 0 with nothing on stdout or stderr.
   - **It fails:** the check has failed, so don't read empty output as "no hooks". Fix the error and run it again. If it keeps failing, leave Antigravity out unless the user agrees to run it unchecked.
   - **It lists anything:** show the user what runs, and don't run this member until they agree.

## Why the agent, not a flag

None of the `--mode` values makes it read-only (tested):

- `--mode plan` still lets the model write files. Only shell commands are refused.
- `--mode default` isn't a valid value. `agy` falls back to `auto`, which edits files and runs commands.
- `--disable-slash-commands` turns plan mode off.
- `--dangerously-skip-permissions` approves everything. Never use it.

`--sandbox` and stricter permission settings weren't tried as a replacement. A tool they deny ends a headless run with an empty reply (see below), so the agent is the safer route anyway.

The `council-critic` agent (`assets/council-critic.md`) sets four things:

- `tools: [read_file]`: it has no tool that writes, runs commands or calls MCP servers. `agy` always adds `manage_task`, which can only list or stop `agy`'s own background tasks, and this agent starts none. Don't add tools: an unknown tool name can hang `agy`.
- `inheritMcp: false`: none of the user's MCP servers load.
- `excludeDefaultComponents: true`: drops the default prompt sections, and with them the inherited rules.
- `commandExecutionPolicy: off`: shell commands never run automatically. It is a second guard behind the tool list.

## Running it

- **It opens files by exact absolute path only.** Relative paths fail, and it can't list or search. Its review is only as wide as the brief's file list, so name every file it should read, by absolute path.
- **A denied tool ends the run.** You get an empty reply and exit code 0, and `agy.err` says "no output produced — a tool required the ... permission". The usual cause is a file outside the workspace: add its folder with `--add-dir`, then re-run.

## What was tested

With `agy` 1.5.32 on Windows 11 only, December 2026:

- A permissive test agent with the same tool list couldn't write a file or run `mkdir`.
- A workspace `AGENTS.md` rule stopped applying once `excludeDefaultComponents` was set. Global rules and skills weren't tested; the agent's prompt and the brief tell it to ignore them.
- A local MCP server that writes a marker file was configured. The default agent tried its tool; `council-critic` couldn't see it.
- `list_dir`, `grep_search` and `find_by_name` didn't load even when listed by name, although the changelog says custom agents can list them.
- It can view images: given a PNG through `read_file`, it described the picture correctly.
- `agy -p "/hooks"` listed a workspace `.agents/hooks.json`. On 1.6.0 it still exits 0 with no output when there are no hooks. That it also lists plugin hooks comes from the changelog and wasn't tested. `commandExecutionPolicy: off` wasn't tested on its own.
