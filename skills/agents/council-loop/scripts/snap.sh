#!/usr/bin/env bash
# Print one checksum line per project file, then the git state. Run from the project root, before and after a
# council round. In a git repo: tracked and untracked files that aren't git-ignored. Otherwise, or if git lists
# nothing: every file except those under .git and node_modules. Pass extra files (not folders) to watch as arguments.
# Git state: HEAD, every ref (branches, tags, remote-tracking, stash) and the staged changes, so a commit, a
# push, a new branch or staging shows up too. Changes made only on a remote can't be seen from here.
# Written for bash 3.2+ with GNU or BSD tools (no xargs -r, no GNU-only flags); tested on Windows (Git Bash) only.
in_git() { git rev-parse --is-inside-work-tree >/dev/null 2>&1; }
list() {
  if in_git && [ -n "$(git ls-files -co --exclude-standard | head -c 1)" ]; then
    git ls-files -coz --exclude-standard
  else
    find . \( -name .git -o -name node_modules \) -prune -o \( -type f -o -type l \) -print0
  fi
  for f in "$@"; do [ -f "$f" ] && printf '%s\0' "$f"; done
}
for f in "$@"; do [ -f "$f" ] || echo "snap: not a file, not watched: $f" >&2; done
# Keep regular files only. Folders git lists (submodules, nested repos, links to folders) are skipped with a
# warning; files deleted since drop out, and the diff shows them.
list "$@" | while IFS= read -r -d '' f; do
  if [ -f "$f" ]; then printf '%s\0' "$f"
  elif [ -d "$f" ]; then echo "snap: skipped folder (submodule, nested repo or link to a folder): $f" >&2
  fi
done | sort -z | {
  batch=()
  while IFS= read -r -d '' f; do
    batch+=("$f")
    if [ "${#batch[@]}" -ge 200 ]; then cksum -- "${batch[@]}"; batch=(); fi
  done
  if [ "${#batch[@]}" -gt 0 ]; then cksum -- "${batch[@]}"; fi
}
if in_git; then
  echo "git HEAD $(git symbolic-ref -q HEAD) $(git rev-parse HEAD 2>/dev/null)"
  git for-each-ref --format='git ref %(objectname) %(refname)'
  git diff --cached --raw | sed 's/^/git staged /'
  git diff --raw | sed 's/^/git unstaged /'   # tracked files; includes mode changes where the file system records them
fi
