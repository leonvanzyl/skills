# Setting up members

## Check

None of these calls a model. A signed-in check exits 0 when signed in. Discard its output (`> /dev/null 2>&1`; PowerShell: `> $null 2>&1`): Claude Code and Antigravity print the account's email.

| CLI | Installed | Signed in |
|---|---|---|
| Claude Code | `claude --version` | `claude auth status` |
| Antigravity | `agy --version` | `agy login --status` |
| Codex | `codex --version` | `codex login status` |

`agy` is often installed but not on PATH, or on a PATH the agent's shell hasn't picked up. Look in `~/.local/bin` (Windows: `%LOCALAPPDATA%\agy\bin\agy.exe`) and call it by full path.

## Install

Only once the user has said to. Use each provider's own installer:

- **Claude Code:** `curl -fsSL https://claude.ai/install.sh | bash` on macOS and Linux; `irm https://claude.ai/install.ps1 | iex` in PowerShell.
- **Antigravity:** `curl -fsSL https://antigravity.google/cli/install.sh | bash` on macOS and Linux; `irm https://antigravity.google/cli/install.ps1 | iex` in PowerShell.
- **Codex:** `npm install -g @openai/codex` (needs Node.js).

## Sign in

Signing in opens the user's account in a browser, so the user does it. Give them the command to run in their own terminal, and wait until they say it's done: `claude auth login`, `agy login` (`--no-browser` prints a link instead), `codex login`. Never type a password, key or code for them. Then run the check again.

## Tested

The checks ran on Windows 11 with Claude Code 2.1.351, Codex 0.177.4 and Antigravity 1.6.0, all signed in; the signed-out results weren't seen. The install commands come from each provider's install page and haven't been run: all three CLIs were already installed.
