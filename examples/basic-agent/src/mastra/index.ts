import { Mastra } from '@mastra/core';
import { BunDeployer } from '@pnocera/deployer-bun';
import { Agent } from '@mastra/core/agent';
import { openai } from '@ai-sdk/openai';

// Create a simple AI agent
const assistantAgent = new Agent({
  name: 'Assistant',
  instructions: 'You are a helpful AI assistant.',
  model: openai('gpt-4o-mini'),
});

// Configure Mastra with Bun deployer
export const mastra = new Mastra({
  agents: {
    assistant: assistantAgent,
  },
  deployer: new BunDeployer({
    outputName: 'assistant-bot',
    minify: true,
    env: {
      OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
    },
  }),
});