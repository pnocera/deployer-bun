import path from 'path';
import { promises as fs } from 'fs';
import { BunDeployerConfig } from './types.js';
import { fileExists } from './utils.js';

export interface NativeModuleInfo {
  moduleName: string;          // Package name (e.g., '@libsql/client')
  nodeFilePath: string;        // Full path to .node file
  relativePath: string;        // Path relative to node_modules
  packagePath: string;         // Path to package root
  requirePath: string;         // How it's required in code
}

export class NativeModuleHandler {
  private discoveredModules: NativeModuleInfo[] = [];
  private warnings: string[] = [];

  constructor(private config: BunDeployerConfig) {}

  /**
   * Scan the output directory for all native modules (.node files)
   */
  async discoverNativeModules(outputDirectory: string): Promise<NativeModuleInfo[]> {
    this.discoveredModules = [];
    this.warnings = [];

    const nodeModulesPath = path.join(outputDirectory, 'node_modules');
    
    if (!await fileExists(nodeModulesPath)) {
      console.log('📂 No node_modules found in output directory');
      return [];
    }

    console.log('🔍 Scanning for native modules (.node files)...');
    await this.scanDirectory(nodeModulesPath, nodeModulesPath);
    
    console.log(`✅ Found ${this.discoveredModules.length} native modules`);
    
    if (this.config.verbose && this.discoveredModules.length > 0) {
      console.log('📦 Native modules discovered:');
      this.discoveredModules.forEach(mod => {
        console.log(`   - ${mod.moduleName}: ${path.relative(outputDirectory, mod.nodeFilePath)}`);
      });
    }

    return this.discoveredModules;
  }

  /**
   * Generate a native module manifest for the executable
   */
  async generateManifest(outputDirectory: string): Promise<void> {
    const manifestPath = path.join(outputDirectory, 'native-modules-manifest.json');
    
    const manifest = {
      version: '1.0',
      modules: this.discoveredModules.map(mod => ({
        name: mod.moduleName,
        relativePath: mod.relativePath,
        requirePath: mod.requirePath,
      })),
      timestamp: new Date().toISOString(),
      totalModules: this.discoveredModules.length,
    };

    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    
    if (this.config.verbose) {
      console.log(`📝 Native modules manifest saved to: ${path.relative(process.cwd(), manifestPath)}`);
    }
  }

  /**
   * Create a loader shim for native modules
   */
  async createLoaderShim(outputDirectory: string): Promise<void> {
    const shimPath = path.join(outputDirectory, 'native-loader.mjs');
    
    // Generate mapping of require paths to embedded paths
    const moduleMap = new Map<string, string>();
    
    for (const mod of this.discoveredModules) {
      // Create multiple possible require paths for each module
      const possiblePaths = [
        mod.requirePath,
        mod.relativePath,
        `./${mod.relativePath}`,
        `node_modules/${mod.relativePath}`,
        mod.nodeFilePath,
      ];
      
      const embeddedPath = `./embedded-natives/${path.basename(mod.nodeFilePath)}`;
      possiblePaths.forEach(p => moduleMap.set(p, embeddedPath));
    }

    const shimContent = `// Native Module Loader Shim for Bun Executable
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Map of native module paths to embedded locations
const nativeModuleMap = ${JSON.stringify(Object.fromEntries(moduleMap), null, 2)};

// Store original require function
const Module = require('module');
const originalLoad = Module._load;
const originalResolveFilename = Module._resolveFilename;

// Track loaded native modules
const loadedNatives = new Set();

// Override Module._resolveFilename to handle native modules
Module._resolveFilename = function(request, parent, isMain) {
  // Check if this is a .node file request
  if (request.endsWith('.node')) {
    // Try to find in our native module map
    for (const [pattern, embeddedPath] of Object.entries(nativeModuleMap)) {
      if (request.includes(pattern) || request.endsWith(pattern)) {
        const resolvedPath = path.resolve(__dirname, embeddedPath);
        if (!loadedNatives.has(resolvedPath)) {
          loadedNatives.add(resolvedPath);
          if (process.env.BUN_EXECUTABLE_VERBOSE) {
            console.log(\`[Native Loader] Resolved \${request} to \${resolvedPath}\`);
          }
        }
        return resolvedPath;
      }
    }
  }
  
  // Also check for module names that might load native modules internally
  const embeddedPath = nativeModuleMap[request];
  if (embeddedPath) {
    return originalResolveFilename.call(this, embeddedPath, parent, isMain);
  }
  
  return originalResolveFilename.call(this, request, parent, isMain);
};

// Export a function to manually load a native module if needed
export function loadNativeModule(moduleName) {
  const embeddedPath = nativeModuleMap[moduleName];
  if (embeddedPath) {
    return require(path.resolve(__dirname, embeddedPath));
  }
  throw new Error(\`Native module '\${moduleName}' not found in embedded modules\`);
}

// Log loaded native modules on exit if verbose
if (process.env.BUN_EXECUTABLE_VERBOSE) {
  process.on('exit', () => {
    if (loadedNatives.size > 0) {
      console.log(\`[Native Loader] Loaded \${loadedNatives.size} native modules during execution\`);
    }
  });
}
`;

    await fs.writeFile(shimPath, shimContent, 'utf8');
    
    if (this.config.verbose) {
      console.log(`🔧 Native loader shim created at: ${path.relative(process.cwd(), shimPath)}`);
    }
  }

  /**
   * Copy native modules to embedded location for bundling
   */
  async stageNativeModules(outputDirectory: string): Promise<void> {
    const embeddedDir = path.join(outputDirectory, 'embedded-natives');
    await fs.mkdir(embeddedDir, { recursive: true });

    for (const mod of this.discoveredModules) {
      const destPath = path.join(embeddedDir, path.basename(mod.nodeFilePath));
      await fs.copyFile(mod.nodeFilePath, destPath);
      
      if (this.config.verbose) {
        console.log(`📄 Staged native module: ${mod.moduleName} -> ${path.relative(outputDirectory, destPath)}`);
      }
    }
  }

  private async scanDirectory(
    dir: string,
    nodeModulesPath: string,
    currentPackage?: { name: string; path: string }
  ): Promise<void> {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        
        if (entry.isFile() && entry.name.endsWith('.node')) {
          // Found a native module
          const moduleInfo = await this.analyzeNativeModule(
            fullPath,
            nodeModulesPath,
            currentPackage
          );
          
          if (moduleInfo) {
            this.discoveredModules.push(moduleInfo);
          }
        } else if (entry.isDirectory() && !entry.name.startsWith('.')) {
          // Check if this is a new package root
          const packageJson = path.join(fullPath, 'package.json');
          let newPackage = currentPackage;
          
          if (await fileExists(packageJson)) {
            try {
              const pkg = JSON.parse(await fs.readFile(packageJson, 'utf8'));
              newPackage = {
                name: pkg.name || path.basename(fullPath),
                path: fullPath,
              };
            } catch {
              // Ignore parse errors
            }
          }
          
          // Handle scoped packages
          if (dir === nodeModulesPath && entry.name.startsWith('@')) {
            // This is a scope directory
            await this.scanDirectory(fullPath, nodeModulesPath);
          } else {
            // Regular directory
            await this.scanDirectory(fullPath, nodeModulesPath, newPackage);
          }
        }
      }
    } catch (error) {
      this.warnings.push(`Failed to scan directory ${dir}: ${error}`);
    }
  }

  private async analyzeNativeModule(
    nodeFilePath: string,
    nodeModulesPath: string,
    currentPackage?: { name: string; path: string }
  ): Promise<NativeModuleInfo | null> {
    try {
      // Determine the module name and package path
      const relativePath = path.relative(nodeModulesPath, nodeFilePath);
      const pathParts = relativePath.split(path.sep);
      
      let moduleName: string;
      let packagePath: string;
      
      if (currentPackage) {
        moduleName = currentPackage.name;
        packagePath = currentPackage.path;
      } else {
        // Try to determine from path
        if (pathParts[0].startsWith('@')) {
          // Scoped package
          moduleName = `${pathParts[0]}/${pathParts[1]}`;
          packagePath = path.join(nodeModulesPath, pathParts[0], pathParts[1]);
        } else {
          // Regular package
          moduleName = pathParts[0];
          packagePath = path.join(nodeModulesPath, pathParts[0]);
        }
      }

      // Determine how this module would be required
      const requirePath = path.relative(packagePath, nodeFilePath);

      return {
        moduleName,
        nodeFilePath,
        relativePath,
        packagePath,
        requirePath,
      };
    } catch (error) {
      this.warnings.push(`Failed to analyze native module ${nodeFilePath}: ${error}`);
      return null;
    }
  }

  getWarnings(): string[] {
    return this.warnings;
  }
}