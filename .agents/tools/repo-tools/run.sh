#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.local/bin:$PATH"

# Ensure Node is available via NVM if not on PATH
if ! command -v node >/dev/null 2>&1; then
  export NVM_DIR="$HOME/.nvm"
  if [ -d "$NVM_DIR/versions/node" ]; then
    LATEST_NODE="$(ls -1 "$NVM_DIR/versions/node" | sort -V | tail -n 1)"
    export PATH="$NVM_DIR/versions/node/$LATEST_NODE/bin:$PATH"
  fi
fi

if [ ! -d "$DIR/node_modules" ]; then
  echo "Installing repo-tools MCP server..." >&2
  (cd "$DIR" && npm install --silent)
fi

exec node "$DIR/src/index.mjs" "$@"
