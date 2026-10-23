import { describe, it, expect, afterEach } from 'vitest';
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

    removeServerInfo(testInfoPath);
    expect(readServerInfo(testInfoPath)).toBeNull();
  });
});
