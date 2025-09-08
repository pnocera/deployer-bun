/**
 * Configuration options for the Bun deployer
 */
export interface BunDeployerConfig {
  /**
   * Name of the output executable file
   * @default 'app'
   */
  outputName?: string;

  /**
   * Target platform for cross-compilation
   * Examples: 'bun-windows-x64', 'bun-linux-x64', 'bun-darwin-x64'
   */
  target?: string;

  /**
   * Enable code minification
   * @default true
   */
  minify?: boolean;

  /**
   * Generate source maps
   * @default false
   */
  sourcemap?: boolean;

  /**
   * Enable experimental bytecode compilation
   * @default false
   */
  bytecode?: boolean;

  /**
   * Build-time constants to inject
   */
  defineConstants?: Record<string, string>;

  /**
   * Modules to exclude from the bundle
   */
  externals?: string[];

  /**
   * LZ4 compression level (1-9)
   * @default 5
   */
  compressionLevel?: number;

  /**
   * Custom environment variables for the executable
   */
  env?: Record<string, string>;

  /**
   * Enable verbose logging during build
   * @default false
   */
  verbose?: boolean;
}


/**
 * Asset information for embedding
 */
export interface Asset {
  path: string;
  relativePath: string;
  size: number;
  mimeType: string;
  content?: Buffer;
}

/**
 * Build result information
 */
export interface BunBuildResult {
  success: boolean;
  outputPath: string;
  size: number;
  buildTime: number;
  warnings: string[];
  errors?: string[];
}