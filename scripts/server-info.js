/**
 * @module scripts/server-info.js — CLI utility for querying the active LAN server's PID liveness, port, local URL, and LAN network URLs from `.server-info.json`.
 * @scope
 * - Reading `.server-info.json` and verifying process liveness via `isServerProcessAlive`.
 * - Stale metadata cleanup (`removeServerInfo`) when the recorded PID is no longer running.
 * - Human-readable terminal output and `--json` structured output reporting active local and LAN URLs.
 * @anti-scope
 * - Must never start, restart, or kill the server process itself (strictly an inspection and stale-file cleanup utility).
 * - Must never report a server as running without verifying its recorded PID is alive via `isServerProcessAlive`.
 * @invariants
 * - WHEN `.server-info.json` exists THE server-info script SHALL verify the recorded `pid` is alive via `isServerProcessAlive` before reporting the server as running.
 * - IF `.server-info.json` references a dead process PID THEN THE server-info script SHALL delete the stale `.server-info.json` file and report the server status as `stopped`.
 * - WHEN invoked with `--json` THE server-info script SHALL emit valid machine-readable JSON containing `running`, `status`, `pid`, `port`, `localUrl`, and `networkUrls`.
 * @see ../docs/adr/0016-lan-serving-protocol-and-runtime-state-cli.md
 */

import {
  readServerInfo,
  isServerProcessAlive,
  getNetworkAddresses,
  removeServerInfo,
} from './server-utils.js';

const isJson = process.argv.includes('--json');
const info = readServerInfo();

if (!info || info.status !== 'running' || !isServerProcessAlive(info.pid)) {
  if (info && !isServerProcessAlive(info.pid)) {
    // Process is no longer alive, clean up stale file
    removeServerInfo();
  }

  if (isJson) {
    console.log(
      JSON.stringify(
        {
          running: false,
          status: 'stopped',
          message: 'No active server is currently running.',
        },
        null,
        2,
      ),
    );
  } else {
    console.log('\n⚡ Electron Canvas Server: NOT RUNNING');
    console.log('--------------------------------------');
    console.log('No active server detected.');
    console.log('\nTo launch the server on your local network, run:');
    console.log('  npm run serve:lan\n');
  }
  process.exit(1);
}

// Refresh current network IP addresses in case interface state changed
const currentLans = getNetworkAddresses();
const networkUrls =
  currentLans.length > 0
    ? currentLans.map((n) => `http://${n.address}:${info.port}/`)
    : info.networkUrls;

if (isJson) {
  console.log(
    JSON.stringify(
      {
        ...info,
        running: true,
        currentLans,
        networkUrls,
      },
      null,
      2,
    ),
  );
} else {
  console.log('\n⚡ Electron Canvas Server: RUNNING');
  console.log('-----------------------------------');
  console.log(`  Process PID:   ${info.pid}`);
  console.log(`  Port:          ${info.port}`);
  console.log(`  Local URL:     ${info.localUrl}`);
  if (networkUrls && networkUrls.length > 0) {
    console.log(`  Network URL:   ${networkUrls[0]}`);
    if (networkUrls.length > 1) {
      for (let i = 1; i < networkUrls.length; i++) {
        console.log(`                 ${networkUrls[i]}`);
      }
    }
  }
  console.log(`  Started:       ${new Date(info.startedAt).toLocaleString()}`);
  console.log(
    `\n(To stop the server, press Ctrl+C in the terminal running it or kill PID ${info.pid})\n`,
  );
}
process.exit(0);
