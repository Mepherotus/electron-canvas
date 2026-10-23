#!/usr/bin/env bash
set -e

# Ensure Node and npx are available via NVM in non-interactive MCP server environments
if ! command -v node >/dev/null 2>&1; then
  export NVM_DIR="$HOME/.nvm"
  # nvm.sh alone does not activate a Node version; fall back to the newest installed one
  if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NODE="$(ls -1 "$HOME/.nvm/versions/node" | sort -V | tail -n 1)"
    export PATH="$HOME/.nvm/versions/node/$LATEST_NODE/bin:$PATH"
  fi
fi

export CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS=1

exec npx -y chrome-devtools-mcp@latest \
  --browserUrl http://127.0.0.1:9222 \
  --no-usage-statistics \
  "$@"
