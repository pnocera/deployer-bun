import path from 'path';
import { BunDeployerConfig, BunBuildResult } from './types.js';
import { NativeModuleInfo } from './native-modules.js';
import {
  execCommand,
  getExecutableExtension,
  getFileSize,
  fileExists,
} from './utils.js';

export class BunCompiler {
  constructor(private config: BunDeployerConfig) {}

  async compile(
    outputDirectory: string,
    nativeModules: NativeModuleInfo[] = []
  ): Promise<BunBuildResult> {
    const startTime = Date.now();
    const warnings: string[] = [];
    const errors: string[] = [];

    try {
      // Determine entry point and output path
      const entryPoint = path.join(outputDirectory, 'bun-entry.mjs');
      const outputName = this.config.outputName || 'app';
      const extension = getExecutableExtension(this.config.target);
      const outputPath = path.join(outputDirectory, `${outputName}${extension}`);

      // Build the Bun compile command
      const command = this.buildCompileCommand(entryPoint, outputPath, outputDirectory, nativeModules);

      if (this.config.verbose) {
        console.log(`🔧 Compile command: ${command}`);
      }

      // Execute compilation
      const { stdout, stderr } = await execCommand(command, {
        cwd: outputDirectory,
        timeout: 600000, // 10 minutes timeout
        env: this.config.env,
      });

      // Parse output for warnings
      if (stderr) {
        const lines = stderr.split('\n').filter(line => line.trim());
        lines.forEach(line => {
          if (line.includes('warning:') || line.includes('Warning:')) {
            warnings.push(line);
          }
        });
      }

      // Check if executable was created
      const executableExists = await fileExists(outputPath);
      if (!executableExists) {
        throw new Error('Executable was not created');
      }

      // Get executable size
      const size = await getFileSize(outputPath);

      // Check for size warnings
      if (size > 100 * 1024 * 1024) { // 100MB
        warnings.push(`Executable size (${Math.round(size / 1024 / 1024)}MB) exceeds recommended 100MB`);
      }

      return {
        success: true,
        outputPath,
        size,
        buildTime: Date.now() - startTime,
        warnings,
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      errors.push(errorMessage);

      // Try to parse Bun-specific errors
      if (errorMessage.includes('error:')) {
        const bunErrors = errorMessage
          .split('\n')
          .filter(line => line.includes('error:'))
          .map(line => line.trim());
        errors.push(...bunErrors);
      }

      return {
        success: false,
        outputPath: '',
        size: 0,
        buildTime: Date.now() - startTime,
        warnings,
        errors,
      };
    }
  }

  private buildCompileCommand(
    entryPoint: string,
    outputPath: string,
    outputDirectory: string,
    nativeModules: NativeModuleInfo[]
  ): string {
    const args: string[] = ['bun', 'build', '--compile'];

    // Add entry point
    args.push(entryPoint);

    // Add output file
    args.push('--outfile', outputPath);

    // Add target if specified
    if (this.config.target) {
      args.push('--target', this.config.target);
    }

    // Add minification
    if (this.config.minify) {
      args.push('--minify');
    }

    // Add source maps
    if (this.config.sourcemap) {
      args.push('--sourcemap');
    }

    // Add bytecode compilation (experimental)
    if (this.config.bytecode) {
      args.push('--bytecode');
    }

    // Add build-time constants
    Object.entries(this.config.defineConstants || {}).forEach(([key, value]) => {
      args.push('--define', `${key}=${JSON.stringify(value)}`);
    });

    // Add externals
    (this.config.externals || []).forEach(external => {
      args.push('--external', external);
    });

    // Add native modules to be embedded
    if (nativeModules.length > 0) {
      // Add the embedded-natives directory
      const embeddedNativesPath = path.join(outputDirectory, 'embedded-natives');
      args.push('--packages', 'bundle');
      
      // Add loader for .node files
      args.push('--loader', '.node:file');
      
      if (this.config.verbose) {
        console.log(`📦 Embedding ${nativeModules.length} native modules`);
      }
    }

    return args.join(' ');
  }
}