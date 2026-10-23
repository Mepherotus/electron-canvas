#!/usr/bin/env bash
set -e

# Resolve script directory
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Ensure Node is available via NVM if not on PATH
if ! command -v node >/dev/null 2>&1; then
  export NVM_DIR="$HOME/.nvm"
  if [ -d "$NVM_DIR/versions/node" ]; then
    LATEST_NODE="$(ls -1 "$NVM_DIR/versions/node" | sort -V | tail -n 1)"
    export PATH="$NVM_DIR/versions/node/$LATEST_NODE/bin:$PATH"
  fi
fi

# Self-healing: auto-build dist/index.js if missing
if [ ! -f "$DIR/dist/index.js" ]; then
  echo "Building wgsl-tools MCP server..." >&2
  (
    cd "$DIR"
    if [ ! -d "node_modules" ]; then
      npm install --silent
    fi
    npm run build --silent
  )
fi

exec node "$DIR/dist/index.js" "$@"
