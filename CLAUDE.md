# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is the Bun deployer plugin for the Mastra framework. It compiles Mastra applications into standalone executables using Bun's compilation capabilities, with automatic native module discovery and embedding.

## Key Commands

```bash
# Development
pnpm build          # Compile TypeScript to JavaScript
pnpm dev           # Watch mode for development
pnpm clean         # Remove dist directory

# Testing (no test framework currently configured)
# TODO: Add test framework when tests are implemented
```

## Architecture

### Core Components

1. **BunDeployer** (`src/index.ts`): Main class extending Mastra's base Deployer. Orchestrates the compilation process by coordinating compiler, native modules, and assets handlers.

2. **BunCompiler** (`src/compiler.ts`): Handles the actual Bun compilation process, including:
   - Building entry points and configuration
   - Executing Bun with proper flags
   - Managing cross-platform targets

3. **NativeModuleHandler** (`src/native-modules.ts`): Critical component that:
   - Discovers all `.node` files in the built output
   - Stages them for embedding
   - Generates manifest files
   - Ensures universal compatibility without module replacements

4. **AssetManager** (`src/assets.ts`): Embeds static assets from the public directory into the executable.

### Key Design Decisions

- **Universal Native Module Support**: Rather than replacing native modules, the deployer discovers and embeds ALL `.node` files found, ensuring compatibility with any native dependency.
- **Post-Build Processing**: Native module discovery happens after Mastra's build completes, scanning `.mastra/output/node_modules`.
- **No Testing Framework**: Project currently has no tests. TypeScript config excludes test files but none exist yet.

## Important Files and Patterns

- Entry point validation uses `resolveEntryPoint()` in utils.ts
- Native module discovery creates a manifest at `.mastra/output/native-modules-manifest.json`
- Cross-platform builds supported via `target` option (e.g., 'bun-windows-x64')
- Build output goes to `.mastra/output/`

## Development Notes

- Uses pnpm as package manager
- Requires Bun >= 1.0.0 installed on the system
- TypeScript strict mode enabled
- Peer dependencies on `@mastra/core` and `@mastra/deployer`