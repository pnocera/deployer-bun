import { Deployer } from '@mastra/deployer';
import path from 'path';
import { promises as fs } from 'fs';
import { BunDeployerConfig, BunBuildResult } from './types.js';
import {
  checkBunInstallation,
  getBunVersion,
  getExecutableExtension,
  getDefaultTarget,
  isValidTarget,
  formatBytes,
  getFileSize,
  execCommand,
  ensureDir,
} from './utils.js';
import { NativeModuleHandler } from './native-modules.js';
import { AssetManager } from './assets.js';
import { BunCompiler } from './compiler.js';

export class BunDeployer extends Deployer {
  private config: Required<BunDeployerConfig>;
  private nativeModuleHandler: NativeModuleHandler;
  private assetManager: AssetManager;
  private compiler: BunCompiler;

  constructor(config?: BunDeployerConfig) {
    super({ name: 'bun-deployer' });
    
    // Normalize configuration with defaults
    this.config = {
      outputName: config?.outputName || 'app',
      target: config?.target || getDefaultTarget(),
      minify: config?.minify ?? true,
      sourcemap: config?.sourcemap ?? false,
      bytecode: config?.bytecode ?? false,
      defineConstants: config?.defineConstants || {},
      externals: config?.externals || [],
      compressionLevel: config?.compressionLevel || 5,
      env: config?.env || {},
      verbose: config?.verbose ?? false,
    };

    // Validate configuration
    this.validateConfig();

    // Initialize handlers
    this.nativeModuleHandler = new NativeModuleHandler(this.config);
    this.assetManager = new AssetManager();
    this.compiler = new BunCompiler(this.config);
  }

  private validateConfig(): void {
    if (this.config.target && !isValidTarget(this.config.target)) {
      throw new Error(`Invalid target platform: ${this.config.target}`);
    }

    if (this.config.compressionLevel < 1 || this.config.compressionLevel > 9) {
      throw new Error('Compression level must be between 1 and 9');
    }
  }

  async deploy(outputDirectory: string): Promise<void> {
    console.log('🚀 Starting Bun executable deployment...');
    const startTime = Date.now();

    try {
      // Check Bun installation
      const hasBun = await checkBunInstallation();
      if (!hasBun) {
        throw new Error('Bun is not installed. Please install Bun from https://bun.sh');
      }

      const bunVersion = getBunVersion();
      if (this.config.verbose) {
        console.log(`📦 Using Bun version: ${bunVersion}`);
      }

      // Step 1: Prepare output directory
      console.log('📁 Preparing output directory...');
      await this.prepare(outputDirectory);

      // Step 2: Bundle using Mastra's bundler
      console.log('🔨 Building Mastra bundle...');
      await this._bundle('server.ts', 'mastra.ts', outputDirectory);

      // Step 3: Discover native modules
      console.log('🔍 Discovering native modules...');
      const nativeModules = await this.nativeModuleHandler.discoverNativeModules(outputDirectory);
      
      if (nativeModules.length > 0) {
        // Step 4: Generate native module manifest
        await this.nativeModuleHandler.generateManifest(outputDirectory);
        
        // Step 5: Stage native modules for embedding
        console.log('📦 Staging native modules for embedding...');
        await this.nativeModuleHandler.stageNativeModules(outputDirectory);
        
        // Step 6: Create loader shim
        console.log('🔧 Creating native module loader shim...');
        await this.nativeModuleHandler.createLoaderShim(outputDirectory);
      }
      
      // Get any warnings
      const warnings = this.nativeModuleHandler.getWarnings();
      if (warnings.length > 0) {
        console.warn('⚠️  Native module warnings:');
        warnings.forEach(warning => console.warn(`   - ${warning}`));
      }

      // Step 7: Embed static assets
      console.log('📦 Processing static assets...');
      await this.assetManager.embedAssets(outputDirectory);

      // Step 8: Create Bun entry point
      console.log('🔧 Creating Bun entry point...');
      await this.createBunEntryPoint(outputDirectory, nativeModules.length > 0);

      // Step 9: Compile to executable
      console.log('🏗️  Compiling executable...');
      const result = await this.compiler.compile(outputDirectory, nativeModules);

      if (!result.success) {
        throw new Error(`Compilation failed: ${result.errors?.join(', ')}`);
      }

      // Step 10: Report results
      const buildTime = (Date.now() - startTime) / 1000;
      console.log('✅ Deployment successful!');
      console.log(`📊 Build statistics:`);
      console.log(`   - Output: ${result.outputPath}`);
      console.log(`   - Size: ${formatBytes(result.size)}`);
      console.log(`   - Build time: ${buildTime.toFixed(2)}s`);
      console.log(`   - Target: ${this.config.target}`);

      if (result.warnings.length > 0) {
        console.log('⚠️  Build warnings:');
        result.warnings.forEach(warning => console.log(`   - ${warning}`));
      }

    } catch (error) {
      console.error('❌ Deployment failed:', error);
      throw error;
    }
  }

  private async createBunEntryPoint(outputDirectory: string, hasNativeModules: boolean): Promise<void> {
    // Create a custom entry point that properly initializes the Mastra server
    let entryPointContent = `#!/usr/bin/env bun
`;
    
    // If we have native modules, import the loader shim first
    if (hasNativeModules) {
      entryPointContent += `// Load native module shim
import './native-loader.mjs';

`;
    }
    
    entryPointContent += `import { serve } from '@mastra/server';
import './instrumentation.mjs';
import { mastra } from './index.mjs';

// Initialize environment variables
${Object.entries(this.config.env)
  .map(([key, value]) => `process.env['${key}'] = '${value}';`)
  .join('\n')}

// Start the server
const server = await serve(mastra);

console.log(\`🚀 Server running on http://\${server.hostname}:\${server.port}\`);
`;

    const entryPointPath = path.join(outputDirectory, 'bun-entry.mjs');
    await fs.writeFile(entryPointPath, entryPointContent, 'utf8');
  }
}

// Re-export types for convenience
export type { BunDeployerConfig, BunBuildResult, Asset } from './types.js';
export type { NativeModuleInfo } from './native-modules.js';