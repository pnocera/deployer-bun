# Basic Agent Example with Bun Deployer

This example demonstrates how to create a simple Mastra agent and compile it into a standalone executable using the Bun deployer.

## Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Set your OpenAI API key:
   ```bash
   export OPENAI_API_KEY=your-api-key
   ```

## Development

Run the development server:
```bash
pnpm dev
```

Test the agent at http://localhost:4111

## Build Executable

1. Build the executable:
   ```bash
   pnpm build
   ```

2. The executable will be created at `.mastra/output/assistant-bot` (or `assistant-bot.exe` on Windows)

## Run the Executable

Run the standalone executable:
```bash
./.mastra/output/assistant-bot
```

The server will start and you can interact with your agent through the API.

## Test the Agent

```bash
curl -X POST http://localhost:4111/api/agents/assistant/generate \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      { "role": "user", "content": "Hello! What can you help me with?" }
    ]
  }'
```

## Cross-Platform Build

To build for different platforms, modify the deployer configuration:

```typescript
deployer: new BunDeployer({
  outputName: 'assistant-bot',
  target: 'bun-windows-x64', // or 'bun-linux-x64', etc.
  minify: true,
})
```