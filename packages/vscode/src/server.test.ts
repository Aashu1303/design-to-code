import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { beforeAll, afterAll, expect, test } from 'vitest';

const root = resolve(process.cwd());
let server: ReturnType<typeof spawn>;
interface InitializeResponse {
  result: { capabilities: { hoverProvider?: boolean } };
}

function request(
  method: string,
  params: object,
  id: number,
): Promise<InitializeResponse> {
  return new Promise((resolvePromise, reject) => {
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    server.stdin!.write(
      `Content-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`,
    );
    let buffer = '';
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString();
      const separator = buffer.indexOf('\r\n\r\n');
      if (separator < 0) return;
      const length = Number(
        buffer.slice(0, separator).match(/Content-Length: (\d+)/i)?.[1],
      );
      const start = separator + 4;
      if (buffer.length - start < length) return;
      server.stdout!.off('data', onData);
      try {
        resolvePromise(
          JSON.parse(buffer.slice(start, start + length)) as InitializeResponse,
        );
      } catch (error) {
        reject(error);
      }
    };
    server.stdout!.on('data', onData);
  });
}

beforeAll(() => {
  server = spawn(
    process.execPath,
    [resolve(root, 'dist/server.js'), '--stdio'],
    {
      cwd: root,
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  );
});

afterAll(() => {
  server.kill();
});

test('bundled server answers initialize with capabilities', async () => {
  const response = await request(
    'initialize',
    {
      processId: null,
      rootUri: null,
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    },
    1,
  );
  expect(response.result.capabilities.hoverProvider).toBe(true);
  server.stdin!.write(
    `Content-Length: 43\r\n\r\n{"jsonrpc":"2.0","method":"initialized","params":{}}`,
  );
});
