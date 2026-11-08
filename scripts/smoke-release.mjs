import { Buffer } from 'node:buffer';
import { setTimeout, clearTimeout } from 'node:timers';
import { URL } from 'node:url';
import { TextDecoder } from 'node:util';
import console from 'node:console';
import process from 'node:process';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { validateTag } from './releases.mjs';
const info = validateTag(process.argv[2]);
const asset = resolve(info.asset(info.version));
const temp = mkdtempSync(join(tmpdir(), 'dac-release-'));
const run = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { stdio: 'pipe', ...options });
async function protocol(bin, messages, framed) {
  const child = spawn(
    process.execPath,
    [bin, framed ? '--stdio' : resolve('examples/rasoi')],
    {
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  );
  let output = '';
  let errors = '';
  child.stderr.on('data', (data) => {
    errors += data;
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Protocol timed out: ${output} ${errors}`)),
        15000,
      );
      child.on('error', reject);
      child.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Server exited ${code}: ${errors}`));
      });
      child.stdout.on('data', (data) => {
        output += data;
        if (output.includes(framed ? 'capabilities' : '"tools"')) {
          clearTimeout(timer);
          resolve();
        }
      });
      for (const message of messages) {
        const text = JSON.stringify(message);
        child.stdin.write(
          framed
            ? `Content-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`
            : text + '\n',
        );
      }
    });
  } finally {
    child.kill();
  }
}
try {
  if (info.component === 'vscode') {
    const files = run('unzip', ['-Z1', asset]).toString();
    for (const name of [
      'dist/server.js',
      'dist/schemas/figma.schema.json',
      'dist/schemas/enums.schema.json',
      'dist/schemas/assets.schema.json',
    ])
      if (!files.includes(`extension/${name}`))
        throw new Error(`Missing ${name}`);
  } else if (info.component === 'figma-plugin') {
    run('unzip', ['-q', asset, '-d', temp]);
    const manifest = JSON.parse(
      readFileSync(join(temp, 'manifest.json'), 'utf8'),
    );
    for (const file of [manifest.main, manifest.ui])
      if (!file || !existsSync(join(temp, file)))
        throw new Error(`Missing plugin file ${file}`);
  } else if (info.component === 'zed') {
    run('tar', ['-xzf', asset, '-C', temp]);
    const manifest = readFileSync(join(temp, 'zed/extension.toml'), 'utf8');
    if (!manifest.includes(`version = "${info.version}"`))
      throw new Error('Zed archive version mismatch');
    const rev = manifest.match(/^rev = "([^"]+)"/m)?.[1];
    if (!rev) throw new Error('Missing grammar revision');
    run('git', [
      'cat-file',
      '-e',
      `${rev}:packages/tree-sitter-dac/grammar.js`,
    ]);
  } else {
    run('npm', [
      'install',
      '--prefix',
      temp,
      '--ignore-scripts',
      '--engine-strict',
      '--cache',
      join(temp, 'cache'),
      '--no-audit',
      '--no-fund',
      asset,
    ]);
    const bin = join(temp, 'node_modules/dac-cli/dist');
    const dac = join(temp, 'node_modules/.bin/dac');
    for (const name of ['dac', 'dac-lsp', 'dac-mcp'])
      if (!existsSync(join(temp, 'node_modules/.bin', name)))
        throw new Error(`Missing installed executable: ${name}`);
    run(dac, ['check', 'examples/rasoi']);
    run(dac, ['fmt', '--check', 'fixtures/listing/screens']);
    run(dac, [
      'export',
      'figma',
      'examples/rasoi',
      '-o',
      join(temp, 'figma.json'),
    ]);
    const preview = spawn(dac, ['preview', 'examples/rasoi', '--port', '0']);
    try {
      const url = await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Preview startup timed out')),
          15000,
        );
        preview.on('error', reject);
        preview.stdout.on('data', (data) => {
          const url = data.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
          if (url) {
            clearTimeout(timer);
            resolve(url);
          }
        });
      });
      if ((await globalThis.fetch(url)).status !== 200)
        throw new Error('Preview failed');
      const controller = new globalThis.AbortController();
      const events = await globalThis.fetch(new URL('/__dac/events', url), {
        signal: controller.signal,
      });
      const reader = events.body.getReader();
      const decoder = new TextDecoder();
      let data = '';
      while (!data.includes('\n\n')) {
        const chunk = await reader.read();
        if (chunk.done) throw new Error('Preview event stream ended');
        data += decoder.decode(chunk.value, { stream: true });
      }
      controller.abort();
      const state = JSON.parse(data.slice(6).trim());
      if (!state.project?.screens?.length)
        throw new Error('Preview did not compile project');
    } finally {
      preview.kill();
    }
    await protocol(
      join(bin, 'dac-lsp.mjs'),
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { processId: null, rootUri: null, capabilities: {} },
        },
      ],
      true,
    );
    await protocol(
      join(bin, 'dac-mcp.mjs'),
      [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'release-smoke', version: '1' },
          },
        },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      ],
      false,
    );
  }
  console.log(`Smoke passed: ${info.component} ${info.version}`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
