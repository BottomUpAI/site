#!/usr/bin/env bash
# Publishes what Nathan writes, and the day records and the learning feed his
# boot-camp tooling copies in. It commits changed posts, pages and day records in this checkout
# and sends them to main through a pull request that merges itself once the
# checks pass; the merge deploys the sites.
#
#   tools/autopublish/autopublish.sh [--dry-run]
#
# Run every few minutes by a launchd agent (see install.sh). It looks only at
# .md and .json files in the three content folders below, and at one file of
# the apex: the learning window's feed (sites/apex/src/data/learning/feed.json),
# never anything else in that folder or anywhere else in the apex. It:
#
#   - commits a draft (front matter `draft: true`) like anything else, so
#     that pages and posts can link to it. It is not built into the sites, but
#     its text is in the public repo. Adding the line to something published
#     unpublishes it.
#   - leaves alone a new draft post whose `date` is not yet its file name's:
#     the blog's build refuses one, and a fresh copy of the template is one
#   - holds back a file that still has a [[WRITE: …]] placeholder, or a
#     [[link]] to no page or post (a draft is held back for neither)
#   - waits while any of the files was saved in the last two minutes
#
# Each run prints one line:
#
#   skip: …        nothing to do, or not now (not on main, still being edited,
#                  GitHub unreachable)
#   pushed: …      new commits were sent; the pull request is named
#   waiting: …     the pull request's checks are still running
#   published: …   the pull request merged; the deploy has started
#   blocked: …     something needs Nathan: a check failed, a conflict, or main
#                  here holds commits that are not posts, pages or day records. Exit 1.
#
# A macOS notification says the same for published, blocked and held files,
# once per distinct message in an episode. An episode runs from the first
# problem until a run finds nothing held or blocked, or a publish; a message
# already said is not said again in it, however problems take turns. An
# episode that lasts AUTOPUBLISH_PUSH_AFTER seconds is passed once to
# AUTOPUBLISH_PUSH, if set. (A publish starts the clock again, so a file held
# back across several publishes is not pushed.) It never rewrites or discards anything on main,
# here or on GitHub; the one thing it overwrites is its own branch, autopublish.
#
# Settings (environment):
#   AUTOPUBLISH_QUIET_SECONDS  how long a file must be unchanged   (default 120)
#   AUTOPUBLISH_LOG            (default ~/Library/Logs/site-autopublish.log)
#   AUTOPUBLISH_NO_NOTIFY      set to silence the macOS notification
#   AUTOPUBLISH_PUSH           a command run as `cmd TITLE MESSAGE` when a problem
#                              outlasts the next setting (a phone push, say);
#                              unset, nothing is pushed
#   AUTOPUBLISH_PUSH_AFTER     seconds a problem lasts before it is pushed (default 10800)
set -euo pipefail

# The link checker that sits beside this script in the repo.
LINKS="$(cd "$(dirname "$0")/../.." && pwd)/packages/site-tools/wikilinks.mjs"
cd "$(git rev-parse --show-toplevel)"

dryrun=false
[[ ${1:-} == --dry-run ]] && dryrun=true
QUIET="${AUTOPUBLISH_QUIET_SECONDS:-120}"
PUSH_AFTER="${AUTOPUBLISH_PUSH_AFTER:-10800}"
LOG="${AUTOPUBLISH_LOG:-$HOME/Library/Logs/site-autopublish.log}"
BRANCH=autopublish
LEARNING=sites/apex/src/data/learning/feed.json
FOLDERS=(sites/blog/src/content/posts sites/blog/src/content/days sites/wiki/src/content/pages)
CONTENT=("${FOLDERS[@]}" "$LEARNING")
# A [[WRITE: …]] marker as the production builds' checker finds one: any case, any spacing.
MARKER='\[\[[[:space:]]*[Ww][Rr][Ii][Tt][Ee][[:space:]]*:'

WIKI=sites/wiki/src/content/pages
BLOG=sites/blog/src/content/posts
gitdir=$(git rev-parse --absolute-git-dir)
STATE="$gitdir/autopublish"
mkdir -p "$STATE"

record() {
  mkdir -p "$(dirname "$LOG")"
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >>"$LOG"
}

# Logs and notifies. A problem is said once an episode, and its first starts
# the episode's clock; Published is said each time, and ends the episode.
say() {
  local title=$1 message=$2
  $dryrun && return 0
  if [[ $title == Published ]]; then
    resolved
  else
    [[ -s $STATE/since ]] || date +%s >"$STATE/since"
    grep -qxF -- "$title: $message" "$STATE/said" 2>/dev/null && return 0
    printf '%s\n' "$title: $message" >>"$STATE/said"
  fi
  record "$title: $message"
  if [[ -z ${AUTOPUBLISH_NO_NOTIFY:-} ]] && command -v osascript >/dev/null; then
    # Both strings are passed as arguments, never spliced into the script.
    osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' "$title" "$message" >/dev/null 2>&1 || true
  fi
}

skip() {
  echo "skip: $1"
  exit 0
}

# Nothing held or blocked: the episode ends, and its messages may be said again.
resolved() {
  $dryrun || rm -f "$STATE/said" "$STATE/since" "$STATE/pushed"
}

# Passes a problem that has lasted PUSH_AFTER seconds to AUTOPUBLISH_PUSH, once
# an episode.
push_if_long() {
  local since long
  [[ -n ${AUTOPUBLISH_PUSH:-} && ! -e $STATE/pushed ]] || return 0
  $dryrun && return 0
  since=$(cat "$STATE/since" 2>/dev/null) || return 0
  long=$(( $(date +%s) - since ))
  (( long >= PUSH_AFTER )) || return 0
  touch "$STATE/pushed"
  if (( long >= 3600 )); then long="over $(( long / 3600 )) hours"; else long="$(( long / 60 )) minutes"; fi
  "$AUTOPUBLISH_PUSH" "Not published for $long" "$1" >/dev/null 2>&1 || true
}

blocked() {
  echo "blocked: $1"
  say "Not published" "$1"
  push_if_long "$1"
  exit 1
}

mtime() {
  # GNU stat first: there, -f means something else and prints before failing.
  stat -c %Y "$1" 2>/dev/null || stat -f %m "$1"
}

is_draft() {
  awk 'NR == 1 && !/^---[[:space:]]*$/ { exit 1 }
       NR > 1 && /^---[[:space:]]*$/ { exit 1 }
       NR > 1 && /^draft:[[:space:]]*true[[:space:]]*(#.*)?$/ { found = 1; exit 0 }
       END { if (!found) exit 1 }' "$1"
}

# Whether a post's front matter `date` is the day its file is named for.
dated() {
  local name
  name=$(basename "$1")
  grep -q -E "^date:[[:space:]]*[\"']?${name:0:10}[\"']?[[:space:]]*(#.*)?\$" "$1"
}

# blog/2026-12-07-the-story-so-far, wiki/mathematics. Day records, which come
# hundreds at a time, are all "blog/days"; the learning feed is "apex/learning".
short() {
  local site=${1#sites/} name
  site=${site%%/*}
  if [[ $1 == "$LEARNING" ]]; then
    echo "apex/learning"
    return
  fi
  if [[ $1 == sites/blog/src/content/days/* ]]; then
    echo "$site/days"
    return
  fi
  name=$(basename "$1")
  echo "$site/${name%.*}"
}

# 1. Only on main, and never in the middle of something.
branch=$(git symbolic-ref --short -q HEAD || echo "a detached HEAD")
[[ $branch == main ]] || skip "on $branch, not main"
[[ ! -e $gitdir/MERGE_HEAD ]] || skip "a merge is in progress"
[[ ! -e $gitdir/rebase-merge && ! -e $gitdir/rebase-apply ]] || skip "a rebase is in progress"
[[ ! -e $gitdir/CHERRY_PICK_HEAD ]] || skip "a cherry-pick is in progress"
[[ ! -e $gitdir/REVERT_HEAD ]] || skip "a revert is in progress"
[[ ! -e $gitdir/BISECT_LOG ]] || skip "a bisect is in progress"

# 2. What GitHub has. Take it when that is only a step forward: this is how a
#    merged pull request, this script's or any other, reaches this checkout.
online=true
git fetch --quiet origin main 2>/dev/null || online=false
if $online && ! $dryrun && [[ $(git rev-list --count HEAD..origin/main) -gt 0 ]]; then
  git merge --quiet --ff-only origin/main >/dev/null 2>&1 || true
fi
published=""
if $online && [[ -s $STATE/pending ]] && git merge-base --is-ancestor "$(cat "$STATE/pending")" origin/main 2>/dev/null; then
  published=$(git log -1 --format=%s "$(cat "$STATE/pending")")
  if ! $dryrun; then
    rm -f "$STATE/pending"
    say "Published" "${published#Publish: } is merged and will be live in a few minutes"
  fi
fi

# 3. What would be committed: changed, deleted and new posts, pages, day records and the
#    learning feed. (The feed's path is one file, so git lists nothing else of the apex.)
ready=()
held=()
why=""
while IFS= read -r -d '' path; do
  [[ $path == *.md || $path == *.json ]] || continue
  if [[ -e $path ]]; then
    draft=false
    [[ $path == *.md ]] && is_draft "$path" && draft=true
    # A new draft post is left until its date is its file name's: until
    # then the blog's build refuses it.
    if $draft && [[ $path == "$BLOG"/* ]] && ! dated "$path" && ! git ls-files --error-unmatch -- "$path" >/dev/null 2>&1; then continue; fi
    if ! $draft && grep -qE "$MARKER" "$path"; then
      held+=("$path")
      [[ -n $why ]] || why="$(short "$path") still has a [[WRITE: …]] placeholder"
      continue
    fi
    # A [[link]] may only name a page or post that exists, drafts included.
    # (The build checks this again; without node here, it alone does.)
    if ! $draft && [[ ( $path == "$WIKI"/*.md || $path == "$BLOG"/*.md ) && -f $LINKS ]] && command -v node >/dev/null; then
      problem=$(node "$LINKS" check "$WIKI" "$BLOG" "$path" 2>/dev/null) || true
      if [[ -n $problem ]]; then
        held+=("$path")
        [[ -n $why ]] || why=$(head -n 1 <<<"$problem")
        continue
      fi
    fi
  fi
  ready+=("$path")
done < <( { git ls-files -z --modified --deleted --others --exclude-standard -- "${CONTENT[@]}"; git diff --cached --name-only -z -- "${CONTENT[@]}"; } | sort -zu)

if [[ ${#held[@]} -gt 0 ]]; then
  say "Not published yet" "$why"
  push_if_long "$why"
fi

if [[ ${#ready[@]} -gt 0 ]]; then
  # 4. Not while a file is still being written.
  now=$(date +%s)
  for path in "${ready[@]}"; do
    [[ -e $path ]] || continue
    if (( now - $(mtime "$path") < QUIET )); then
      skip "still being edited ($path)"
    fi
  done

  # 5. One commit, of those files and nothing else in the tree.
  names=$(for path in "${ready[@]}"; do short "$path"; done | sort -u | paste -sd, - | sed 's/,/, /g')
  message="Publish: $names"
  if $dryrun; then
    echo "would commit: $message"
    exit 0
  fi
  git add -A -- "${ready[@]}"
  if ! git diff --cached --quiet -- "${ready[@]}"; then
    git commit --quiet -m "$message" -- "${ready[@]}"
  fi
fi

$online || skip "could not reach GitHub; anything committed is kept here and sent next time"

ahead=$(git rev-list --count origin/main..HEAD)
if [[ $ahead -eq 0 ]]; then
  [[ -z $published ]] || { echo "published: ${published#Publish: }"; exit 0; }
  [[ ${#held[@]} -eq 0 ]] || skip "held back: ${held[*]}"
  resolved
  skip "clean"
fi

# 6. Only posts, pages, day records and the learning feed go out this way. Anything else on main here was not
#    made by this script and needs a pull request of its own.
if [[ $(git rev-list --count --merges origin/main..HEAD) -gt 0 ]]; then
  blocked "main in this checkout has a merge commit GitHub lacks; it needs sorting out by hand"
fi
other=$(git log --format= --name-only origin/main..HEAD | sed '/^$/d' | grep -v -E "^($(IFS='|'; echo "${FOLDERS[*]}"))/" | grep -v -x -F "$LEARNING" | head -n 1 || true)
[[ -z $other ]] || blocked "main in this checkout has a commit that changes $other, which is not a post, a page, a day record or the learning feed"

head=$(git rev-parse HEAD)
if $dryrun; then
  echo "would push: ${head:0:7}"
  exit 0
fi

# 7. Send them, and make sure a pull request that merges itself is open.
pushed=false
if [[ $(git ls-remote origin "refs/heads/$BRANCH" | cut -f1) != "$head" ]]; then
  git push --quiet --force origin "HEAD:refs/heads/$BRANCH" || blocked "the push was refused; the commit is kept here"
  pushed=true
fi
echo "$head" >"$STATE/pending"

pr=$(gh pr list --head "$BRANCH" --base main --state open --json number --jq '.[0].number // empty') || blocked "could not ask GitHub about pull requests (is gh signed in?)"
if [[ -z $pr ]]; then
  url=$(gh pr create --head "$BRANCH" --base main --title "$(git log -1 --format=%s)" --body "") || blocked "could not open the pull request"
  pr=${url##*/}
fi
gh pr merge "$pr" --auto --merge >/dev/null 2>&1 || true

if $pushed; then
  echo "pushed: ${head:0:7} (pull request #$pr)"
  record "pushed: ${head:0:7} $(git log -1 --format=%s) (#$pr)"
  exit 0
fi

# 8. Nothing new to send: say how the pull request is doing.
if [[ $(gh pr view "$pr" --json mergeable --jq .mergeable 2>/dev/null) == CONFLICTING ]]; then
  blocked "pull request #$pr conflicts with main"
fi
failed=$(gh pr checks "$pr" --json name,bucket,link --jq '[.[] | select(.bucket == "fail")][0] | select(.) | "\(.name): \(.link)"' 2>/dev/null || true)
[[ -z $failed ]] || blocked "a check failed on pull request #$pr ($failed). Fix the file and save it; it will be sent again"
echo "waiting: pull request #$pr"
