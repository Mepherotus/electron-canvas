#!/usr/bin/env bash
set -e

CHROME_EXE="${CHROME_EXE:-/mnt/c/Program Files/Google/Chrome/Application/chrome.exe}"
if [ ! -f "$CHROME_EXE" ]; then
  echo "Error: Chrome executable not found at $CHROME_EXE" >&2
  echo "Note: If running from an agent, execute outside the terminal sandbox (BypassSandbox: true) so /mnt/c is mounted." >&2
  exit 1
fi

# Shader dumping logs every WGSL/HLSL/DXIL module to the console (megabytes per page load),
# which floods agent context on list_console_messages. Opt in with DUMP_SHADERS=1.
DAWN_FEATURES="allow_unsafe_apis"
if [ "${DUMP_SHADERS:-0}" = "1" ]; then
  DAWN_FEATURES="allow_unsafe_apis,dump_shaders"
fi

exec "$CHROME_EXE" \
  --headless=new \
  --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=9222 \
  --user-data-dir="C:\temp\agy-webgpu-profile" \
  --no-first-run \
  --no-default-browser-check \
  --enable-unsafe-webgpu \
  --ignore-gpu-blocklist \
  --enable-features=Vulkan,WebGPUDeveloperFeatures \
  --enable-dawn-features="$DAWN_FEATURES" \
  "$@"
