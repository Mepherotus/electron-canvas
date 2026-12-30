#!/usr/bin/env sh
# Keeps the generated knowledge-graph files in step with commits. Called by scripts/git-hooks/*.
#
#   pre-commit   Regenerate docs/generated/*.md (WGSL, lesson, DOM and module-contract indexes) and
#                graphify-out/GRAPH_REPORT.md from the working tree and stage them, so the
#                committed report describes the committed code (not the previous commit).
#   post-commit  Refresh the local CodeGraph index in the background. Graphify already ran
#                in pre-commit.
#   post         (checkout / merge / rewrite) Refresh the local CodeGraph index and graphify
#                graph.json in the background, then restore the committed GRAPH_REPORT.md so
#                the working tree stays clean. When the watch daemon (scripts/graphify-daemon.mjs)
#                is running, graphify is left to the daemon, which sees the checkout's file events.
#
# Coordination: every graphify step is skipped while .mutation-lock.json exists (Vite load()
# overlay mutation run active), and `graphify update` blocks on graphify's own graphify-out/.rebuild.lock,
# so the pre-commit rebuild and a daemon rebuild never write graph.json at the same time.
#
# When graphify-out/GRAPH_REPORT.md is staged and nothing staged that the graph indexes is newer
# than graph.json, the report already covers this commit: pre-commit only restamps it, because
# `graphify update` would re-cluster and drop semantic labels. That path needs no graphify, so it
# also works where the graphify binary is not visible, such as a sandboxed agent shell.
#
# Set GRAPH_HOOKS_SKIP=1 to bypass. Failures never block a commit; they print a warning.

[ "${GRAPH_HOOKS_SKIP:-0}" = "1" ] && exit 0

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0
cd "$ROOT" || exit 0

export GRAPHIFY_NO_AUTO_REFRESH=1

if [ -z "${HOME:-}" ] && command -v getent >/dev/null 2>&1; then
  HOME="$(getent passwd "$(id -u)" 2>/dev/null | cut -d: -f6)"
  [ -n "$HOME" ] && export HOME
fi
if [ -n "${HOME:-}" ]; then
  export PATH="$HOME/.local/bin:$PATH"
fi
# Non-interactive git hooks may not inherit nvm's PATH; fall back to the newest installed Node when node or codegraph is missing.
if { ! command -v node >/dev/null 2>&1 || ! command -v codegraph >/dev/null 2>&1; } \
  && [ -n "${HOME:-}" ] && [ -d "$HOME/.nvm/versions/node" ]; then
  LATEST_NODE="$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -V | tail -n 1)"
  [ -n "$LATEST_NODE" ] && export PATH="$HOME/.nvm/versions/node/$LATEST_NODE/bin:$PATH"
fi
export PATH="$PATH:$ROOT/node_modules/.bin"

REPORT="graphify-out/GRAPH_REPORT.md"
GENERATED_DIR="docs/generated"
MUTATION_LOCK=".mutation-lock.json"
# Staged paths the graph does not index (.graphifyignore), plus the files this hook itself writes.
OUTSIDE_GRAPH='^(graphify-out/|feasibility/|docs/generated/|docs/audits/|docs/logs/|docs/IMPLEMENTATION-LADDER\.md$|docs/ladder/|docs/ROADMAP\.md$|docs/EXTERNAL-ELEPHANT-WORKFLOW\.md$|docs/AGENT-COMMANDS\.md$|docs/ELEPHANT-LADDER-DOGFOOD-LOG\.md$|AGENTS\.md$|CLAUDE\.md$|GEMINI\.md$|\.claudeignore$|\.agents?/|\.claude/)'

daemon_running() {
  [ -f .graphify-watch.pid ] || return 1
  pid="$(tr -d ' \t\r\n' < .graphify-watch.pid 2>/dev/null)"
  case "$pid" in
    ''|*[!0-9]*|0) rm -f .graphify-watch.pid 2>/dev/null; return 1 ;;
  esac
  if ! kill -0 "$pid" 2>/dev/null; then
    rm -f .graphify-watch.pid 2>/dev/null
    return 1
  fi
  if [ -r "/proc/$pid/stat" ]; then
    stat_line="$(cat "/proc/$pid/stat" 2>/dev/null)"
    after_comm="${stat_line##*) }"
    proc_state="${after_comm%% *}"
    case "$proc_state" in
      Z|X) rm -f .graphify-watch.pid 2>/dev/null; return 1 ;;
    esac
  fi
  if [ -r "/proc/$pid/cmdline" ]; then
    if tr '\000' ' ' < "/proc/$pid/cmdline" 2>/dev/null | grep -q "graphify-daemon"; then
      return 0
    fi
    rm -f .graphify-watch.pid 2>/dev/null
    return 1
  fi
  return 0
}

mutation_running() {
  [ -f "$MUTATION_LOCK" ]
}

report_covers_staged_files() {
  git diff --cached --name-only | grep -qx "$REPORT" || return 1
  [ -f graphify-out/graph.json ] || return 1
  git diff --cached --name-only --diff-filter=d | grep -v -E "$OUTSIDE_GRAPH" | {
    while IFS= read -r file; do
      [ "$file" -nt graphify-out/graph.json ] && exit 1
    done
    exit 0
  }
}

refresh_report_freshness() {
  # graphify stamps the HEAD commit, which inside pre-commit is the parent commit.
  # Reword the stamp so it stays true once the report is part of the new commit.
  parent="$(git --no-optional-locks rev-parse --short=8 HEAD 2>/dev/null || echo 'none')"
  tmp="$REPORT.tmp.$$"
  sed \
    -e "s|^- Built from commit: .*|- Built by the pre-commit hook on top of \`$parent\`; this report already includes the changes of the commit that contains it.|" \
    -e "s|^- Run \`git rev-parse HEAD\` and compare to check if the graph is stale\.|- It is stale only if files changed after the last commit that touched it: \`git log -1 --format=%h -- $REPORT\`.|" \
    "$REPORT" > "$tmp" && mv "$tmp" "$REPORT"
}

mode="${1:-post}"
case "$mode" in
  pre-commit)
    # Skip when only the generated files themselves are staged.
    if ! git diff --cached --name-only | grep -v -e "^$REPORT\$" -e "^$GENERATED_DIR/" -e "^docs/ROADMAP\.md\$" | grep -q .; then
      exit 0
    fi
    if command -v node >/dev/null 2>&1 && [ -x node_modules/.bin/tsx ]; then
      if node_modules/.bin/tsx scripts/export-graph-docs.ts; then
        git add "$GENERATED_DIR"
      else
        echo "graph hook: docs/generated export failed; committing without refreshing it" >&2
      fi
    else
      echo "graph hook: node/tsx not found; docs/generated not refreshed" >&2
    fi
    if mutation_running; then
      echo "graph hook: $MUTATION_LOCK present (mutation run active); $REPORT not refreshed" >&2
    elif report_covers_staged_files; then
      refresh_report_freshness
      git add "$REPORT"
    elif command -v graphify >/dev/null 2>&1 && [ -d graphify-out ]; then
      if graphify update . >/dev/null 2>&1; then
        refresh_report_freshness
        git add "$REPORT"
      else
        echo "graph hook: 'graphify update .' failed; $REPORT not refreshed" >&2
      fi
    fi
    # Refresh the generated public roadmap AFTER the GRAPH_REPORT.md freshness block so
    # report_covers_staged_files never sees a rewritten doc as newer than graph.json.
    if [ -f scripts/roadmap.ts ] && [ -f docs/ladder/INDEX.md ] && git diff --cached --name-only | grep -q -E '^docs/ladder/'; then
      if command -v node >/dev/null 2>&1 && [ -x node_modules/.bin/tsx ]; then
        readme_clean=0
        git diff --quiet -- README.md && readme_clean=1
        if node_modules/.bin/tsx scripts/roadmap.ts; then
          git add docs/ROADMAP.md
          if [ "$readme_clean" -eq 1 ]; then
            git add README.md
          else
            echo "graph hook: README.md has unstaged edits; skipping git add README.md" >&2
          fi
        else
          echo "graph hook: roadmap export failed; committing without refreshing it" >&2
        fi
      else
        echo "graph hook: node/tsx not found; roadmap not refreshed" >&2
      fi
    fi
    # Only docs that are in the graph; the ladder, audits, logs and agent instructions are excluded.
    if git diff --cached --name-only | grep -E '^docs/.*\.md$' \
      | grep -v -E '^docs/(IMPLEMENTATION-LADDER\.md|ladder/|ROADMAP\.md|audits/|logs/|generated/|EXTERNAL-ELEPHANT-WORKFLOW\.md|AGENT-COMMANDS\.md|ELEPHANT-LADDER-DOGFOOD-LOG\.md)' | grep -q .; then
      echo "graph hook: documentation changed. The structural graph is refreshed. Semantic (LLM) extraction is Antigravity's job at the end of the phase: '/graphify --update' in agy, or 'npm run graph:semantic' with GEMINI_API_KEY set. Claude never runs it." >&2
    fi
    ;;
  post-commit)
    if command -v codegraph >/dev/null 2>&1 && [ -d .codegraph ]; then
      (codegraph sync >/dev/null 2>&1 &)
    fi
    ;;
  post)
    (
      if command -v codegraph >/dev/null 2>&1 && [ -d .codegraph ]; then
        codegraph sync >/dev/null 2>&1
      fi
      if ! daemon_running && ! mutation_running && command -v graphify >/dev/null 2>&1 && [ -d graphify-out ]; then
        if graphify update . >/dev/null 2>&1; then
          # Keep the committed report: it was generated in pre-commit for exactly this tree.
          tmp="$REPORT.restore.$$"
          if git --no-optional-locks show "HEAD:$REPORT" > "$tmp" 2>/dev/null; then
            mv "$tmp" "$REPORT"
          else
            rm -f "$tmp"
          fi
        fi
      fi
    ) >/dev/null 2>&1 &
    ;;
esac
exit 0
