import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import os from 'os';
import path from 'path';
import fs from 'fs';
import {
  getNetworkAddresses,
  isPidAlive,
  writeServerInfo,
  readServerInfo,
  removeServerInfo,
} from '../scripts/server-utils.js';

describe('Server Utilities & LAN Discovery', () => {
  const testInfoPath = path.resolve(process.cwd(), '.test-server-info.json');

  afterEach(() => {
    if (fs.existsSync(testInfoPath)) {
      fs.unlinkSync(testInfoPath);
    }
  });

  it('server-info reports stopped for a PID it cannot see and keeps the file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ec-server-info-'));
    const file = path.join(dir, '.server-info.json');
    fs.writeFileSync(file, JSON.stringify({ pid: 2147483646, status: 'running', port: 8124 }));
    const script = path.resolve(process.cwd(), 'scripts/server-info.js');
    const res = spawnSync(process.execPath, [script, '--json'], { cwd: dir, encoding: 'utf8' });
    const kept = fs.existsSync(file);
    fs.rmSync(dir, { recursive: true, force: true });
    expect(res.status).toBe(1);
    expect(JSON.parse(res.stdout)).toMatchObject({ running: false });
    expect(kept).toBe(true);
  });

  it('discovers network addresses as an array of IPv4 interfaces', () => {
    const addresses = getNetworkAddresses();
    expect(Array.isArray(addresses)).toBe(true);
    for (const item of addresses) {
      expect(item.interface).toBeTruthy();
      expect(typeof item.address).toBe('string');
      // Should not be loopback
      expect(item.address).not.toBe('127.0.0.1');
    }
  });

  it('correctly reports PID liveness', () => {
    expect(isPidAlive(process.pid)).toBe(true);
    // A non-existent PID should report false
    expect(isPidAlive(99999999)).toBe(false);
    expect(isPidAlive(0)).toBe(false);
    expect(isPidAlive(null as unknown as number)).toBe(false);
  });

  it('atomically writes, reads, and removes server runtime metadata', () => {
    expect(readServerInfo(testInfoPath)).toBeNull();

    const sampleInfo = {
      status: 'running' as const,
      pid: process.pid,
      host: '0.0.0.0',
      port: 8124,
      localUrl: 'http://localhost:8124/',
      primaryLanIp: '192.168.1.50',
      lanIps: ['192.168.1.50'],
      networkUrls: ['http://192.168.1.50:8124/'],
      startedAt: new Date().toISOString(),
    };

    writeServerInfo(sampleInfo, testInfoPath);
    const read = readServerInfo(testInfoPath);
    expect(read).toEqual(sampleInfo);

    // Does not remove when recorded pid differs from process.pid
    writeServerInfo({ ...sampleInfo, pid: process.pid + 100000 }, testInfoPath);
    expect(removeServerInfo(testInfoPath)).toBe(false);
    expect(readServerInfo(testInfoPath)).not.toBeNull();

    // Removes when recorded pid matches process.pid
    writeServerInfo(sampleInfo, testInfoPath);
    expect(removeServerInfo(testInfoPath)).toBe(true);
    expect(readServerInfo(testInfoPath)).toBeNull();
  });
});
