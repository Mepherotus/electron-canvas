// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/serve.js — Local and LAN classroom HTTP server with esbuild hot-rebuilding, port auto-fallback, and `.server-info.json` runtime state management.
 * @scope
 * - `startServer` esbuild context creation (`src/ui/app.ts` -> `dist/app.js`), file watching (`ctx.watch()`), and HTTP serving (`ctx.serve()`).
 * - CLI flag parsing (`--lan`, `--local-only`, `--host`, `--port`), port auto-increment retry loop (`START_PORT = 8124`, `MAX_ATTEMPTS = 10`), `.server-info.json` lifecycle hooks (`SIGINT`, `SIGTERM`, `exit`), and the preserved `buildAgplBanner` esbuild banner.
 * @anti-scope
 * - Must never import application runtime modules (`src/sim/`, `src/webgpu/`, `src/ui/`) directly at the Node process level.
 * - Must never leave a stale `.server-info.json` file on disk after clean process termination (`SIGINT`, `SIGTERM`, `exit`).
 * @invariants
 * - THE serve script SHALL bind to `0.0.0.0` by default (unless `--local-only` is passed) so mobile and tablet devices on the local classroom LAN can access the simulation.
 * - WHEN the requested port (default `8124`) is already in use THE serve script SHALL increment the port number and retry up to `MAX_ATTEMPTS` (`10`) times before failing.
 * - WHEN the HTTP server starts listening THE serve script SHALL write the active PID, bound host, port, local URL, and LAN network URLs to `.server-info.json` via `writeServerInfo`.
 * - WHEN the server process exits or receives `SIGINT`/`SIGTERM` THE serve script SHALL remove `.server-info.json` via `removeServerInfo` and dispose the esbuild context.
 * - WHEN creating the esbuild context, THE serve script SHALL prepend the preserved `buildAgplBanner` notice with `SPDX-License-Identifier: AGPL-3.0-only`, `NO WARRANTY`, and the repository-root Corresponding Source URL to every served bundle.
 * @see ../docs/adr/0016-lan-serving-protocol-and-runtime-state-cli.md
 */

import esbuild from 'esbuild';
import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execFileSync } from 'child_process';
import {
  getNetworkAddresses,
  writeServerInfo,
  removeServerInfo,
} from './server-utils.js';

function ensureSelfSignedCert(lanAddresses) {
  const certDir = path.join(os.tmpdir(), 'electron-canvas-tls');
  const keyPath = path.join(certDir, 'key.pem');
  const certPath = path.join(certDir, 'cert.pem');
  try {
    fs.mkdirSync(certDir, { recursive: true });
    const sanEntries = ['DNS:localhost', 'IP:127.0.0.1'];
    for (const net of lanAddresses) {
      if (net.address) sanEntries.push(`IP:${net.address}`);
    }
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-sha256',
        '-days',
        '365',
        '-subj',
        '/CN=localhost',
        '-addext',
        `subjectAltName=${sanEntries.join(',')}`,
        '-keyout',
        keyPath,
        '-out',
        certPath,
      ],
      { stdio: 'ignore' },
    );
    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
  } catch {
    return null;
  }
}

async function startHttpsProxy(targetPort, bindHost, lanAddresses) {
  const tls = ensureSelfSignedCert(lanAddresses);
  if (!tls) return null;
  const proxyHost = bindHost === '0.0.0.0' ? '127.0.0.1' : bindHost;
  for (let offset = 1; offset <= 10; offset++) {
    const candidatePort = targetPort + offset;
    try {
      const httpsServer = https.createServer(tls, (req, res) => {
        const proxyReq = http.request(
          {
            hostname: proxyHost,
            port: targetPort,
            path: req.url,
            method: req.method,
            headers: req.headers,
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
            proxyRes.pipe(res, { end: true });
          },
        );
        proxyReq.on('error', () => {
          if (!res.headersSent) res.writeHead(502);
          res.end('Bad Gateway');
        });
        req.pipe(proxyReq, { end: true });
      });
      await new Promise((resolve, reject) => {
        httpsServer.once('error', reject);
        httpsServer.listen(candidatePort, bindHost, () => {
          httpsServer.removeListener('error', reject);
          resolve(undefined);
        });
      });
      return { server: httpsServer, port: candidatePort };
    } catch {
      continue;
    }
  }
  return null;
}

const args = process.argv.slice(2);
const isLocalOnly = args.includes('--local-only');
const hostArgIdx = args.indexOf('--host');
const customHost = hostArgIdx !== -1 ? args[hostArgIdx + 1] : process.env.HOST;
const host = customHost || (isLocalOnly ? '127.0.0.1' : '0.0.0.0');

const portArgIdx = args.indexOf('--port');
const START_PORT = parseInt(
  (portArgIdx !== -1 ? args[portArgIdx + 1] : process.env.PORT) || '8124',
  10,
);
const MAX_ATTEMPTS = 10;

const AGPL_REPO_URL = 'https://github.com/Mepherotus/electron-canvas';

/** Preserved AGPL-3.0-only banner for the dev server bundle (repository-root Corresponding Source URL). */
function buildAgplBanner() {
  return `/*! Electron Canvas | SPDX-License-Identifier: AGPL-3.0-only | Copyright (c) 2026 Electron Canvas Contributors | NO WARRANTY | Corresponding Source: ${AGPL_REPO_URL} */`;
}

async function startServer() {
  const ctx = await esbuild.context({
    entryPoints: ['src/ui/app.ts'],
    bundle: true,
    format: 'esm',
    outfile: 'dist/app.js',
    sourcemap: true,
    banner: { js: buildAgplBanner() },
  });

  await ctx.watch();

  for (let offset = 0; offset < MAX_ATTEMPTS; offset++) {
    const port = START_PORT + offset;
    try {
      const server = await ctx.serve({
        servedir: '.',
        host,
        port,
      });

      const actualPort = server.port;
      const lanAddresses = getNetworkAddresses();
      const primaryLanIp = lanAddresses.length > 0 ? lanAddresses[0].address : (host === '0.0.0.0' ? '127.0.0.1' : host);
      const localUrl = `http://localhost:${actualPort}/`;
      const networkUrls = lanAddresses.map((net) => `http://${net.address}:${actualPort}/`);
      const httpsProxy = await startHttpsProxy(actualPort, host, lanAddresses);
      const httpsPort = httpsProxy ? httpsProxy.port : null;
      const httpsNetworkUrls = httpsPort
        ? lanAddresses.map((net) => `https://${net.address}:${httpsPort}/`)
        : [];

      // Write active runtime status to .server-info.json
      writeServerInfo({
        status: 'running',
        pid: process.pid,
        host,
        port: actualPort,
        httpsPort,
        localUrl,
        primaryLanIp,
        lanIps: lanAddresses.map((a) => a.address),
        networkUrls: networkUrls.length > 0 ? networkUrls : [`http://${primaryLanIp}:${actualPort}/`],
        httpsNetworkUrls,
        interfaces: lanAddresses,
        startedAt: new Date().toISOString(),
      });

      console.log(`\n⚡ Electron Canvas Classroom App is running!`);
      console.log(`-----------------------------------------------`);
      console.log(`  👉 Local (WebGPU Secure):   ${localUrl}`);
      if (httpsNetworkUrls.length > 0) {
        console.log(`  👉 LAN HTTPS (WebGPU OK):   ${httpsNetworkUrls[0]}`);
        for (let i = 1; i < httpsNetworkUrls.length; i++) {
          console.log(`                              ${httpsNetworkUrls[i]}`);
        }
      }
      if (networkUrls.length > 0) {
        console.log(`  👉 LAN HTTP:                ${networkUrls[0]}`);
        if (networkUrls.length > 1) {
          for (let i = 1; i < networkUrls.length; i++) {
            console.log(`                              ${networkUrls[i]}`);
          }
        }
      } else if (host === '0.0.0.0') {
        console.log(`  👉 Network: Available on all host network interfaces at port ${actualPort}`);
      }
      console.log(`-----------------------------------------------`);
      console.log(`  (Watching for changes... Press Ctrl+C to stop)\n`);

      const cleanup = async () => {
        try {
          removeServerInfo();
          if (httpsProxy?.server) {
            httpsProxy.server.close();
          }
        } finally {
          await ctx.dispose();
        }
      };

      process.on('SIGINT', async () => {
        await cleanup();
        process.exit(0);
      });
      process.on('SIGTERM', async () => {
        await cleanup();
        process.exit(0);
      });
      process.on('exit', () => {
        removeServerInfo();
      });

      return;
    } catch (err) {
      const isAddrInUse =
        err &&
        (err.code === 'EADDRINUSE' || /address already in use/i.test(String(err.message || err)));
      if (isAddrInUse && offset < MAX_ATTEMPTS - 1) {
        console.warn(`Port ${port} in use, trying ${port + 1}...`);
        continue;
      }
      await ctx.dispose();
      throw err;
    }
  }
}

startServer().catch((err) => {
  console.error('Failed to start dev server:', err);
  removeServerInfo();
  process.exit(1);
});
