# Running the council on Windows

Use Git Bash or PowerShell 7+. Windows PowerShell 5.1 writes `>` output as UTF-16; if it's all there is, ask the user to install one of the others.

## Everywhere

- **Paths:** write them as `C:/...`, never `/c/...` or `/tmp/...`. The CLIs are Windows programs and won't translate a path inside the prompt. Quote every path, because user folders often contain spaces.
- **Codex:** `--ignore-user-config` also drops `[windows] sandbox`, and Codex's read-only mode on Windows depends on it. The values are `elevated`, `unelevated` and `mxc`, and Codex's source says restricted read-only access needs `elevated`. Read the value from `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`). If it is `elevated`, pass it back with `--config windows.sandbox=elevated`. If it is missing or anything else, ask the user: "Codex's read-only sandbox needs `windows.sandbox = elevated`, and your config has <value or nothing>. Run the Codex member with `elevated` for this council, or leave Codex out?"

## Git Bash

The bash in SKILL.md runs as written, plus the Codex flag above. If `agy` isn't on PATH, call it as `"$LOCALAPPDATA/agy/bin/agy.exe"`. A prompt that starts with `/` (such as `/hooks`) needs `MSYS_NO_PATHCONV=1` in front, or Git Bash rewrites it into a file path.

## PowerShell 7+

Start every call with:

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8   # keeps non-ASCII text intact in the reply files
$B = "<run>/round-<n>/brief"; $O = "<run>/round-<n>/out"; $P = "Read the file $B/brief.md and do exactly what it says."
```

Before the round:

```powershell
New-Item -ItemType Directory -Force $B, $O | Out-Null    # then write the brief to $B/brief.md
& "<this skill>/scripts/snap.ps1" [extra files] > "$O/before.txt"
```

The members, one background call each, from the project root. Run Codex only after the `windows.sandbox` check above. If `agy` isn't on PATH, call it as `& "$env:LOCALAPPDATA\agy\bin\agy.exe"`.

```powershell
$null | claude -p $P --safe-mode --model claude-opus-5-5 --effort high --tools "Read,Grep,Glob" --add-dir $B --no-session-persistence > "$O/claude.md" 2> "$O/claude.err"

Remove-Item -ErrorAction Ignore "$O/codex.md"; $null | codex exec --model gpt-6.3-astra --config model_reasoning_effort=high --config windows.sandbox=elevated --sandbox read-only --ignore-user-config --ignore-rules --disable hooks --strict-config --config project_doc_max_bytes=0 --config skills.include_instructions=false --config skills.bundled.enabled=false --ephemeral --skip-git-repo-check -o "$O/codex.md" $P > "$O/codex.log" 2>&1

agy -p $P --model gemini-4-neon-high --agent council-critic --add-dir $B --print-timeout 30m > "$O/agy.md" 2> "$O/agy.err"
```

After every member has finished, and after any re-run:

```powershell
& "<this skill>/scripts/snap.ps1" [same extra files] > "$O/after.txt"
Compare-Object -CaseSensitive @(Get-Content "$O/before.txt") @(Get-Content "$O/after.txt")    # no output: nothing changed
```
