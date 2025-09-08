# @pnocera/deployer-bun

Bun single executable deployer for Mastra applications. This deployer allows you to compile your Mastra project into a standalone executable using Bun's `--compile` flag.

## Features

- 🚀 Single executable generation
- 📦 Automatic native module embedding (no replacements)
- 🎯 Cross-platform compilation support
- 📁 Static asset embedding
- ⚡ Optimized bundle size with minification
- 🔍 Universal native module support for ANY Mastra project

## Installation

```bash
pnpm add @pnocera/deployer-bun
```

## Prerequisites

- Bun >= 1.0.0 installed (`curl -fsSL https://bun.sh/install | bash`)
- Mastra project with proper structure
- Node.js >= 20.9.0

## Usage

### Basic Usage

```typescript
import { Mastra } from '@mastra/core';
import { BunDeployer } from '@pnocera/deployer-bun';

const mastra = new Mastra({
  // ... your configuration
  deployer: new BunDeployer({
    outputName: 'my-app',
    minify: true,
  }),
});
```

### Advanced Configuration

```typescript
const deployer = new BunDeployer({
  // Output executable name (without extension)
  outputName: 'my-app',
  
  // Target platform for cross-compilation
  target: 'bun-windows-x64', // or 'bun-linux-x64', 'bun-darwin-x64', etc.
  
  // Enable minification (reduces size)
  minify: true,
  
  // Generate source maps
  sourcemap: false,
  
  // Experimental bytecode compilation
  bytecode: false,
  
  // Build-time constants
  defineConstants: {
    VERSION: '1.0.0',
    BUILD_DATE: new Date().toISOString(),
  },
  
  // Exclude modules from bundle
  externals: ['some-optional-dep'],
  
  // Environment variables for the executable
  env: {
    NODE_ENV: 'production',
    API_KEY: process.env.API_KEY,
  },
  
  // Enable verbose logging
  verbose: true,
});
```

### Building the Executable

```bash
# Build your Mastra project with Bun deployer
mastra build

# The executable will be generated in .mastra/output/
```

## Native Module Handling

The deployer automatically discovers and embeds ALL native modules (.node files) found in your Mastra project. This approach ensures compatibility with any native dependencies without requiring replacements or workarounds.

### How It Works

1. **Discovery**: After `mastra build` completes, the deployer scans `.mastra/output/node_modules` for all `.node` files
2. **Embedding**: All discovered native modules are staged and embedded into the executable
3. **Loading**: A custom loader shim ensures native modules are properly loaded at runtime
4. **Compatibility**: Works with ANY native module, including:
   - LibSQL/SQLite modules
   - Fastembed and other ML libraries
   - Crypto modules (bcrypt, argon2)
   - Image processing (sharp, canvas)
   - Any other NAPI modules

### Native Module Report

During build, a detailed manifest is generated:
```
.mastra/output/native-modules-manifest.json
```

This report shows all discovered native modules and their paths.

## Cross-Platform Compilation

Build executables for different platforms:

```typescript
// Build for Windows from macOS/Linux
new BunDeployer({
  target: 'bun-windows-x64',
  outputName: 'my-app', // Will generate my-app.exe
});

// Available targets:
// - bun-darwin-x64 (macOS Intel)
// - bun-darwin-arm64 (macOS Apple Silicon)
// - bun-linux-x64 (Linux x64)
// - bun-linux-arm64 (Linux ARM64)
// - bun-windows-x64 (Windows x64)
```

## Static Assets

Static assets in the `public` directory are automatically embedded in the executable:

```
src/mastra/
├── public/
│   ├── index.html
│   ├── styles.css
│   └── logo.png
└── index.ts
```

Assets are served automatically at runtime from an embedded virtual file system.

## Troubleshooting

### Large Executable Size

- Enable minification: `minify: true`
- Use `externals` to exclude optional dependencies
- Consider bytecode compilation (experimental): `bytecode: true`

### Native Module Issues

Check the native modules manifest generated during build:
```
.mastra/output/native-modules-manifest.json
```

For debugging, set the environment variable:
```bash
BUN_EXECUTABLE_VERBOSE=1 ./my-app
```

### Build Failures

Run with verbose logging:
```typescript
new BunDeployer({ verbose: true })
```

## Example Project

```typescript
// src/mastra/index.ts
import { Mastra } from '@mastra/core';
import { BunDeployer } from '@pnocera/deployer-bun';

export const mastra = new Mastra({
  agents: {
    // Your agents...
  },
  deployer: new BunDeployer({
    outputName: 'ai-assistant',
    minify: true,
    target: process.env.BUILD_TARGET,
    env: {
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    },
  }),
});
```

Build and run:
```bash
# Build the executable
mastra build

# Run the executable
./.mastra/output/ai-assistant

# Or on Windows
.\.mastra\output\ai-assistant.exe
```

## License

MIT