import path from 'path';
import { promises as fs } from 'fs';
import { Asset } from './types.js';
import { fileExists, ensureDir } from './utils.js';

export class AssetManager {
  private assets: Asset[] = [];

  async embedAssets(outputDirectory: string): Promise<void> {
    const publicDir = path.join(outputDirectory, 'public');
    
    if (!await fileExists(publicDir)) {
      console.log('📂 No public directory found, skipping asset embedding');
      return;
    }

    // Scan for assets
    console.log('📂 Scanning public directory for assets...');
    this.assets = await this.scanAssets(publicDir, publicDir);
    
    if (this.assets.length === 0) {
      console.log('📂 No assets found in public directory');
      return;
    }

    console.log(`📦 Found ${this.assets.length} assets to embed`);

    // Generate virtual file system
    await this.generateVirtualFS(outputDirectory);
    
    // Update entry point to include VFS
    await this.injectVFS(outputDirectory);
  }

  private async scanAssets(
    dir: string,
    baseDir: string,
    currentPath: string = ''
  ): Promise<Asset[]> {
    const assets: Asset[] = [];
    
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relativePath = path.join(currentPath, entry.name);
        
        if (entry.isDirectory()) {
          // Recursively scan subdirectories
          const subAssets = await this.scanAssets(fullPath, baseDir, relativePath);
          assets.push(...subAssets);
        } else if (entry.isFile()) {
          const stat = await fs.stat(fullPath);
          
          // Skip very large files (>10MB)
          if (stat.size > 10 * 1024 * 1024) {
            console.warn(`⚠️  Skipping large file: ${relativePath} (${Math.round(stat.size / 1024 / 1024)}MB)`);
            continue;
          }
          
          assets.push({
            path: fullPath,
            relativePath: relativePath.replace(/\\/g, '/'), // Normalize path separators
            size: stat.size,
            mimeType: this.getMimeType(entry.name),
          });
        }
      }
    } catch (error) {
      console.error(`Error scanning assets in ${dir}:`, error);
    }
    
    return assets;
  }

  private getMimeType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'text/javascript',
      '.mjs': 'text/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.otf': 'font/otf',
      '.txt': 'text/plain',
      '.md': 'text/markdown',
      '.pdf': 'application/pdf',
      '.zip': 'application/zip',
    };
    
    return mimeTypes[ext] || 'application/octet-stream';
  }

  private async generateVirtualFS(outputDirectory: string): Promise<void> {
    const vfsData: Record<string, any> = {};
    
    // Read and encode assets
    for (const asset of this.assets) {
      const content = await fs.readFile(asset.path);
      
      // For text files, store as string
      if (asset.mimeType.startsWith('text/') || 
          asset.mimeType === 'application/json' ||
          asset.mimeType === 'image/svg+xml') {
        vfsData[asset.relativePath] = {
          type: 'text',
          content: content.toString('utf8'),
          mimeType: asset.mimeType,
        };
      } else {
        // For binary files, store as base64
        vfsData[asset.relativePath] = {
          type: 'binary',
          content: content.toString('base64'),
          mimeType: asset.mimeType,
        };
      }
    }

    // Generate VFS module
    const vfsModule = `
// Virtual File System for embedded assets
export const VFS = ${JSON.stringify(vfsData, null, 2)};

export function getAsset(path) {
  // Normalize path
  const normalizedPath = path.replace(/^\\/+/, '').replace(/\\\\/g, '/');
  return VFS[normalizedPath];
}

export function hasAsset(path) {
  const normalizedPath = path.replace(/^\\/+/, '').replace(/\\\\/g, '/');
  return normalizedPath in VFS;
}

export function listAssets() {
  return Object.keys(VFS);
}

export function getAssetContent(path) {
  const asset = getAsset(path);
  if (!asset) return null;
  
  if (asset.type === 'binary') {
    // Decode base64 for binary assets
    return Buffer.from(asset.content, 'base64');
  }
  
  return asset.content;
}

export function serveAsset(path) {
  const asset = getAsset(path);
  if (!asset) return null;
  
  return {
    content: getAssetContent(path),
    mimeType: asset.mimeType,
  };
}
`;

    const vfsPath = path.join(outputDirectory, 'virtual-fs.mjs');
    await fs.writeFile(vfsPath, vfsModule, 'utf8');
    
    console.log('✅ Virtual file system generated');
  }

  private async injectVFS(outputDirectory: string): Promise<void> {
    const entryPointPath = path.join(outputDirectory, 'bun-entry.mjs');
    let entryContent = await fs.readFile(entryPointPath, 'utf8');
    
    // Add VFS import and middleware
    const vfsImport = `import { serveAsset, hasAsset } from './virtual-fs.mjs';\n`;
    const vfsMiddleware = `
// Serve static assets from virtual file system
mastra.server?.use('/*', async (c, next) => {
  const path = c.req.path;
  
  // Check if asset exists in VFS
  if (hasAsset(path)) {
    const asset = serveAsset(path);
    if (asset) {
      c.header('Content-Type', asset.mimeType);
      return c.body(asset.content);
    }
  }
  
  // Continue to next middleware
  await next();
});
`;
    
    // Inject VFS import at the beginning
    entryContent = vfsImport + entryContent;
    
    // Inject VFS middleware before server start
    const serverStartIndex = entryContent.indexOf('const server = await serve(mastra);');
    if (serverStartIndex !== -1) {
      entryContent = 
        entryContent.slice(0, serverStartIndex) + 
        vfsMiddleware + '\n' +
        entryContent.slice(serverStartIndex);
    }
    
    await fs.writeFile(entryPointPath, entryContent, 'utf8');
    console.log('✅ Virtual file system injected into entry point');
  }
}