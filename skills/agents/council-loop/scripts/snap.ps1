# Print one hash line per project file, then the git state. Run from the project root, before and after a
# council round. In a git repo: tracked and untracked files that aren't git-ignored. Otherwise, or if git lists
# nothing: every file except those under .git and node_modules. Pass extra files (not folders) to watch as arguments.
# Git state: HEAD, every ref (branches, tags, remote-tracking, stash) and the staged changes, so a commit, a
# push, a new branch or staging shows up too. Changes made only on a remote can't be seen from here.
param([Parameter(ValueFromRemainingArguments)][string[]]$Extra = @())
[Console]::OutputEncoding = [Text.Encoding]::UTF8
function Get-ProjectFile([string]$Dir, [string]$Rel) {
    Get-ChildItem -LiteralPath $Dir -Force | ForEach-Object {
        $path = if ($Rel) { "$Rel/$($_.Name)" } else { $_.Name }
        if ($_.PSIsContainer) {
            # Skip .git, node_modules, and junctions or symlinks (they can loop or lead outside the project).
            $link = $_.Attributes -band [IO.FileAttributes]::ReparsePoint
            if ($_.Name -notin '.git', 'node_modules' -and -not $link) { Get-ProjectFile $_.FullName $path }
        }
        else { $path }
    }
}
foreach ($f in $Extra) { if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { Write-Warning "snap: not a file, not watched: $f" } }
$hasGit = [bool](Get-Command git -ErrorAction SilentlyContinue)
$inGit = $false
if ($hasGit) { git rev-parse --is-inside-work-tree 2>$null | Out-Null; $inGit = ($LASTEXITCODE -eq 0) }
$files = @()
if ($inGit) { $files = @(git -c core.quotepath=off ls-files -co --exclude-standard 2>$null) }
if ($files.Count -eq 0) { $files = @(Get-ProjectFile (Get-Location).Path '') }
# Keep regular files only. Folders git lists (submodules, nested repos, links to folders) are skipped with a
# warning; files deleted since drop out, and the comparison shows them.
foreach ($f in $files) { if (Test-Path -LiteralPath $f -PathType Container) { Write-Warning "snap: skipped folder (submodule, nested repo or link to a folder): $f" } }
@($files + $Extra) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Sort-Object | ForEach-Object {
    "$((Get-FileHash -LiteralPath $_).Hash) $_"
}
if ($inGit) {
    "git HEAD $(git symbolic-ref -q HEAD) $(git rev-parse HEAD 2>$null)"
    git for-each-ref --format='git ref %(objectname) %(refname)'
    git diff --cached --raw | ForEach-Object { "git staged $_" }
    git diff --raw | ForEach-Object { "git unstaged $_" }   # tracked files; includes mode changes where the file system records them
}
exit 0   # a failed git probe outside a repo must not leak its exit code
