#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$DIR/.." && pwd)"

# Ensure Node and npx are available via NVM in non-interactive subagent shells
if ! command -v node >/dev/null 2>&1; then
  export NVM_DIR="$HOME/.nvm"
  # nvm.sh alone does not activate a Node version; fall back to the newest installed one
  if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NODE="$(ls -1 "$HOME/.nvm/versions/node" | sort -V | tail -n 1)"
    export PATH="$HOME/.nvm/versions/node/$LATEST_NODE/bin:$PATH"
  fi
fi

cd "$ROOT"
NPX="$(command -v npx)"

CPU_COUNT="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"
if [ -n "${EC_GPU_MAX_FORKS:-}" ] && [[ "${EC_GPU_MAX_FORKS}" =~ ^[1-9][0-9]*$ ]]; then
  EFFECTIVE_FORKS="${EC_GPU_MAX_FORKS}"
elif [ "${CPU_COUNT}" -ge 6 ]; then
  EFFECTIVE_FORKS=2
else
  EFFECTIVE_FORKS=1
fi
if [ -z "${LP_NUM_THREADS:-}" ] && [ "${EFFECTIVE_FORKS}" -ge 2 ]; then
  LP_THREADS="$(( (CPU_COUNT - 2) / EFFECTIVE_FORKS ))"
  if [ "${LP_THREADS}" -lt 1 ]; then
    LP_THREADS=1
  fi
  export LP_NUM_THREADS="${LP_THREADS}"
fi

# Serialize headless Dawn (Mesa llvmpipe) access across parallel /teamwork-preview agents.
# /tmp is the shared host /tmp, so the lock is visible across sandboxed agent commands.
LOCK_FILE="/tmp/electron-canvas-gpu.lock"
LOCK_TIMEOUT="${GPU_LOCK_TIMEOUT:-600}"
if [ "${ELECTRON_CANVAS_GPU_LOCK_HELD:-}" = "1" ] || ! command -v flock >/dev/null 2>&1; then
  export ELECTRON_CANVAS_GPU_LOCK_HELD=1
  exec "$NPX" vitest run --config "${GPU_VITEST_CONFIG:-vitest.gpu.config.ts}" "$@"
fi

set +e
ELECTRON_CANVAS_GPU_LOCK_HELD=1 flock --timeout "$LOCK_TIMEOUT" --conflict-exit-code 75 "$LOCK_FILE" \
  "$NPX" vitest run --config "${GPU_VITEST_CONFIG:-vitest.gpu.config.ts}" "$@"
STATUS=$?
set -e
if [ "$STATUS" -eq 75 ]; then
  echo "test-gpu.sh: timed out after ${LOCK_TIMEOUT}s waiting for $LOCK_FILE (another agent holds the GPU). This is NOT a test failure; retry later." >&2
fi
exit "$STATUS"
