import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

import { runAgent } from './agent.js';
import type { Progress } from './agent.js';
import { readProject } from '@dac/mcp';

import { compileDir, judge } from './check.js';
import type { Task } from './tasks.js';
import type { Model, ToolClient } from './types.js';

const here = dirname(fileURLToPath(import.meta.url));
export const listingFixture = join(here, '../../../fixtures/listing');
const mcpBin = join(here, '../../mcp/bin/dac-mcp.mjs');

/** Starts dac-mcp over stdio on `root`; the model sees exactly the tools it lists. */
export async function connectStdio(root: string): Promise<ToolClient> {
  const client = new Client({ name: 'dac-evals', version: '0.0.0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [mcpBin, root],
      stderr: 'ignore',
    }),
  );
  let tools;
  try {
    ({ tools } = await client.listTools());
  } catch (e) {
    await client.close();
    throw e;
  }
  return {
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description ?? '',
      inputSchema: t.inputSchema,
    })),
    async call(name, input) {
      const r = await client.callTool({ name, arguments: input });
      const text = (r.content as { type: string; text?: string }[])
        .map((b) => b.text ?? '')
        .join('\n');
      return { text, isError: r.isError === true };
    },
    close: () => client.close(),
  };
}

export interface RunOptions {
  model: Model;
  maxSteps: number;
  fixture?: string;
  connect?: (root: string) => Promise<ToolClient>;
}

export interface RunResult {
  task: string;
  pass: boolean;
  reasons: string[];
  steps: number;
  toolCalls: number;
}

export async function runTask(
  task: Task,
  {
    model,
    maxSteps,
    fixture = listingFixture,
    connect = connectStdio,
  }: RunOptions,
): Promise<RunResult> {
  const dir = mkdtempSync(join(tmpdir(), 'dac-eval-'));
  const progress: Progress = { steps: 0, toolCalls: 0 };
  try {
    cpSync(fixture, dir, { recursive: true });
    const beforeFiles = readProject(dir);
    const before = compileDir(dir);
    if (typeof before === 'string') throw new Error(`fixture ${before}`);
    const client = await connect(dir);
    let agent;
    try {
      agent = await runAgent(model, client, task.prompt, maxSteps, progress);
    } finally {
      await client.close();
    }
    const verdict = judge(task, before, beforeFiles, dir);
    return {
      task: task.name,
      pass: verdict.pass && agent.finished,
      reasons: agent.failure
        ? [agent.failure, ...verdict.reasons]
        : verdict.reasons,
      ...progress,
    };
  } catch (e) {
    return {
      task: task.name,
      pass: false,
      reasons: [`error: ${e instanceof Error ? e.message : String(e)}`],
      ...progress,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
