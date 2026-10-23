# ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI
- **Status:** Accepted
- **Source Modules:** `scripts/serve.js`, `scripts/server-utils.js`, `scripts/server-info.js`

## Context
Classroom physics instructors need to host simulations locally and distribute links to student tablets and laptops over classroom Wi-Fi without requiring external internet access, cloud hosting, or technical networking knowledge. Servers bound only to `localhost` are unreachable from LAN devices, and port collisions cause silent startup failures.

## Decision
Provide an integrated local area network server (`npm run serve:lan`). The server binds to `0.0.0.0` (default port 8124), automatically attempts up to 10 sequential fallback ports upon `EADDRINUSE` collision, detects all active local IPv4 network interfaces (filtering out internal loopbacks), and writes runtime metadata atomically to `.server-info.json`. A companion utility (`npm run server:info` / `node scripts/server-info.js`) reports the active process PID, port, and formatted LAN URLs (`http://<lan-ip>:<port>/`).

## Rejected Alternatives (Do Not Repeat)
- Hardcoded `localhost` binding: Rejected because student devices on the same Wi-Fi network cannot connect to loopback addresses.
- Requiring manual IP lookup via `ipconfig`/`ifconfig`: Rejected because classroom teachers frequently lack networking proficiency, leading to deployment failures during lessons.

## Consequences & Invariants
- Whenever server status or hosting endpoints are queried, agents and users should inspect `.server-info.json` or run `npm run server:info`.
- Server metadata must be updated atomically on startup and cleared cleanly on shutdown.
