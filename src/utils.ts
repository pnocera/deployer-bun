import { promises as fs } from 'fs';
import path from 'path';
import { execSync } from 'child_process';

/**
 * Check if Bun is installed and available
 */
export async function checkBunInstallation(): Promise<boolean> {
  try {
    execSync('bun --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get Bun version
 */
export function getBunVersion(): string {
  try {
    const version = execSync('bun --version', { encoding: 'utf8' }).trim();
    return version;
  } catch {
    return 'unknown';
  }
}

/**
 * Check if a file exists
 */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get file size in bytes
 */
export async function getFileSize(filePath: string): Promise<number> {
  const stats = await fs.stat(filePath);
  return stats.size;
}

/**
 * Format bytes to human readable string
 */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(2)} ${units[unitIndex]}`;
}

/**
 * Create directory if it doesn't exist
 */
export async function ensureDir(dirPath: string): Promise<void> {
  try {
    await fs.mkdir(dirPath, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }
}

/**
 * Copy file from source to destination
 */
export async function copyFile(src: string, dest: string): Promise<void> {
  await ensureDir(path.dirname(dest));
  await fs.copyFile(src, dest);
}

/**
 * Read JSON file
 */
export async function readJSON<T = any>(filePath: string): Promise<T> {
  const content = await fs.readFile(filePath, 'utf8');
  return JSON.parse(content);
}

/**
 * Write JSON file
 */
export async function writeJSON(filePath: string, data: any): Promise<void> {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
}

/**
 * Execute command with timeout
 */
export async function execCommand(
  command: string,
  options: {
    cwd?: string;
    timeout?: number;
    env?: NodeJS.ProcessEnv;
  } = {}
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = require('child_process').exec(
      command,
      {
        cwd: options.cwd,
        timeout: options.timeout || 300000, // 5 minutes default
        env: { ...process.env, ...options.env },
        maxBuffer: 1024 * 1024 * 10, // 10MB buffer
      },
      (error: any, stdout: string, stderr: string) => {
        if (error) {
          reject(error);
        } else {
          resolve({ stdout, stderr });
        }
      }
    );
  });
}

/**
 * Get platform-specific executable extension
 */
export function getExecutableExtension(platform?: string): string {
  const targetPlatform = platform || process.platform;
  return targetPlatform === 'win32' ? '.exe' : '';
}

/**
 * Validate target platform
 */
export function isValidTarget(target: string): boolean {
  const validTargets = [
    'bun-darwin-x64',
    'bun-darwin-arm64',
    'bun-linux-x64',
    'bun-linux-arm64',
    'bun-windows-x64',
  ];
  return validTargets.includes(target);
}

/**
 * Get default target for current platform
 */
export function getDefaultTarget(): string {
  const platform = process.platform;
  const arch = process.arch;

  const platformMap: Record<string, string> = {
    darwin: 'bun-darwin',
    linux: 'bun-linux',
    win32: 'bun-windows',
  };

  const archMap: Record<string, string> = {
    x64: 'x64',
    arm64: 'arm64',
  };

  const bunPlatform = platformMap[platform] || 'bun-linux';
  const bunArch = archMap[arch] || 'x64';

  return `${bunPlatform}-${bunArch}`;
}