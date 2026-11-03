#!/usr/bin/env bash
# Semantic (LLM) Graphify refresh: INFERRED edges, community labels, doc/ADR descriptions.
#
# Run by Antigravity only (agy on Gemini). Claude must never run it: Claude's quota is reserved
# for elephant work, and the AST layer it needs is kept fresh at zero token cost by the watch
# daemon (npm run graph:daemon:start) and the pre-commit hook. When Claude finds stale semantic
# labels it flags `npm run graph:semantic` as a pre-flight step for Antigravity.
#
# Steps:
#   1. graphify extract . --backend gemini       incremental: only changed docs are re-sent to the LLM
#   2. prune semantic nodes of docs/generated/*  keeps the generated indexes on the AST tier, so the
#                                                zero-token `graphify update` keeps re-scanning them
#   3. graphify update .                         re-scan those indexes, re-resolve code-span links
#   4. graphify label . --missing-only           name only placeholder `Community N` clusters
#
# Env: GEMINI_API_KEY or GOOGLE_API_KEY (required); GRAPHIFY_SEMANTIC_MODEL (optional model override).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/.local/bin:$PATH"

if [ "${CLAUDECODE:-}" = "1" ] || [ -n "${CLAUDE_CODE_ENTRYPOINT:-}" ]; then
  echo "graph:semantic: refused inside Claude Code. Semantic extraction is delegated to Antigravity (agy, Gemini); flag 'npm run graph:semantic' as a pre-flight step for it instead." >&2
  exit 1
fi
if [ -f .mutation-lock.json ]; then
  echo "graph:semantic: .mutation-lock.json present (mutation run active); refusing to index a mutated tree. Retry after it ends, or run npm run mutation:recover." >&2
  exit 1
fi
if [ -z "${GEMINI_API_KEY:-}" ] && [ -z "${GOOGLE_API_KEY:-}" ]; then
  echo "graph:semantic: set GEMINI_API_KEY or GOOGLE_API_KEY (Gemini backend). Inside the Antigravity harness, '/graphify . --update' is the keyless alternative." >&2
  exit 1
fi
if ! command -v graphify >/dev/null 2>&1; then
  echo "graph:semantic: graphify not on PATH (install: uv tool install graphifyy)" >&2
  exit 1
fi

MODEL_ARGS=()
LABEL_MODEL_ARGS=()
if [ -n "${GRAPHIFY_SEMANTIC_MODEL:-}" ]; then
  MODEL_ARGS=(--model "$GRAPHIFY_SEMANTIC_MODEL")
  LABEL_MODEL_ARGS=("--model=$GRAPHIFY_SEMANTIC_MODEL")
fi

graphify extract . --backend gemini "${MODEL_ARGS[@]}"
node scripts/graphify-daemon.mjs prune-generated-semantic
graphify update .
graphify label . --missing-only --backend=gemini "${LABEL_MODEL_ARGS[@]}"
echo "graph:semantic: done. Commit graphify-out/GRAPH_REPORT.md (the pre-commit hook restamps it)."
