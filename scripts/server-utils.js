// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/server-utils.js — Shared OS network interface discovery, `.server-info.json` persistence, and POSIX PID liveness probing utilities.
 * @scope
 * - `SERVER_INFO_FILE` path resolution (`.server-info.json` in workspace root).
 * - `getNetworkAddresses` enumerating non-internal IPv4 network interfaces via `os.networkInterfaces()`.
 * - `writeServerInfo`, `readServerInfo`, `removeServerInfo`, and `isServerProcessAlive` (`process.kill(pid, 0)`).
 * @anti-scope
 * - Must never depend on external npm packages or platform-specific shell binaries (`ifconfig`, `ip`, `ps`); uses strictly built-in Node `os`, `fs`, `path`, and `process` APIs.
 * - Must never throw unhandled filesystem errors when reading or removing missing `.server-info.json` files.
 * @invariants
 * - THE server-utils module SHALL enumerate only non-internal IPv4 network interfaces when constructing LAN URLs in `getNetworkAddresses` and `writeServerInfo`.
 * - WHEN `isServerProcessAlive(pid)` is called THE server-utils module SHALL probe process existence using signal `0` (`process.kill(pid, 0)`) without sending a termination signal, and treat `EPERM` as alive.
 * - WHEN `removeServerInfo(filePath, expectedPid)` is called THE server-utils module SHALL unlink `.server-info.json` only when its recorded `pid` equals `expectedPid` (default `process.pid`).
 * - IF `.server-info.json` is missing or unreadable during `readServerInfo` or `removeServerInfo` THEN THE server-utils module SHALL catch the error and return `null` (or `false`) gracefully.
 * @see ../docs/adr/0016-lan-serving-protocol-and-runtime-state-cli.md
 */

import os from 'os';
import fs from 'fs';
import path from 'path';

export const SERVER_INFO_FILE = path.resolve(process.cwd(), '.server-info.json');

/**
 * Returns a list of active non-internal IPv4 network addresses available on this host.
 */
export function getNetworkAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const [name, nets] of Object.entries(interfaces)) {
    if (!nets) continue;
    for (const net of nets) {
      const isIPv4 = net.family === 'IPv4' || net.family === 4;
      if (isIPv4 && !net.internal) {
        addresses.push({
          interface: name,
          address: net.address,
        });
      }
    }
  }

  return addresses;
}

/**
 * Checks whether a given PID is currently alive on the system.
 */
export function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number' || isNaN(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Checks whether a given PID is currently alive on the system AND belongs to the dev server process.
 */
export function isServerProcessAlive(pid) {
  if (!isPidAlive(pid)) return false;

  // On Linux/Unix, verify /proc/<pid>/cmdline if accessible to prevent false positives on PID reuse
  try {
    if (fs.existsSync(`/proc/${pid}/cmdline`)) {
      const cmdline = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8');
      const args = cmdline.split('\0').filter(Boolean);
      const isServe = args.some((arg) => /(?:^|[/\\])serve\.js$/.test(arg));
      if (!isServe) {
        return false;
      }
    }
  } catch {
    return false;
  }

  return true;
}

/**
 * Reads server runtime info from .server-info.json.
 */
export function readServerInfo(filePath = SERVER_INFO_FILE) {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Writes server runtime info atomically.
 */
export function writeServerInfo(info, filePath = SERVER_INFO_FILE) {
  try {
    const tmp = `${filePath}.tmp.${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(info, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch (err) {
    console.error('Failed to write server info file:', err);
  }
}

/**
 * Removes the server info file only when its recorded `pid` matches `expectedPid` (defaults to `process.pid`).
 */
export function removeServerInfo(filePath = SERVER_INFO_FILE, expectedPid = process.pid) {
  try {
    if (fs.existsSync(filePath)) {
      const info = readServerInfo(filePath);
      if (info && info.pid === expectedPid) {
        fs.unlinkSync(filePath);
        return true;
      }
    }
  } catch {
    // Ignore error
  }
  return false;
}
