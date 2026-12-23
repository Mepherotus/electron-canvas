// SPDX-License-Identifier: AGPL-3.0-only
export interface NetworkAddress {
  interface: string;
  address: string;
}

export interface ServerInfo {
  status: 'running' | 'stopped';
  pid: number;
  host: string;
  port: number;
  localUrl: string;
  primaryLanIp: string;
  lanIps: string[];
  networkUrls: string[];
  interfaces?: NetworkAddress[];
  startedAt: string;
}

export declare const SERVER_INFO_FILE: string;
export declare function getNetworkAddresses(): NetworkAddress[];
export declare function isPidAlive(pid: number): boolean;
export declare function isServerProcessAlive(pid: number): boolean;
export declare function readServerInfo(filePath?: string): ServerInfo | null;
export declare function writeServerInfo(info: ServerInfo, filePath?: string): void;
export declare function removeServerInfo(filePath?: string): void;
