import { PassThrough } from 'node:stream';

import {
  StreamMessageReader,
  StreamMessageWriter,
  createConnection,
} from 'vscode-languageserver/node.js';
import type { Diagnostic } from 'vscode-languageserver';

import { toUri } from './convert.js';
import { startServer } from './server.js';

export interface Published {
  uri: string;
  diagnostics: Diagnostic[];
}

/** Drives the server over real JSON-RPC streams, in-process. */
export async function connect(
  root: string,
  debounceMs = 0,
  capabilities: Record<string, unknown> = {
    textDocument: {
      hover: { contentFormat: ['markdown', 'plaintext'] },
      completion: {
        completionItem: {},
        completionItemKind: {
          valueSet: Array.from({ length: 25 }, (_, i) => i + 1),
        },
      },
    },
  },
) {
  const toServer = new PassThrough();
  const toClient = new PassThrough();
  const stop = startServer(
    createConnection(
      new StreamMessageReader(toServer),
      new StreamMessageWriter(toClient),
    ),
  );
  const client = createConnection(
    new StreamMessageReader(toClient),
    new StreamMessageWriter(toServer),
  );
  const published: Published[] = [];
  const waiting: (() => void)[] = [];
  client.onNotification('textDocument/publishDiagnostics', (p: Published) => {
    published.push(p);
    for (const w of waiting.splice(0)) w();
  });
  client.onRequest('client/registerCapability', () => null);
  client.listen();
  const init = await client.sendRequest('initialize', {
    processId: null,
    rootUri: toUri(root),
    workspaceFolders: [{ uri: toUri(root), name: 'p' }],
    capabilities,
    initializationOptions: { debounceMs },
  });
  await client.sendNotification('initialized', {});
  const versions = new Map<string, number>();
  return {
    init: init as { capabilities: Record<string, unknown> },
    published,
    request: <T>(method: string, params: unknown) =>
      client.sendRequest(method, params) as Promise<T>,
    notify: (method: string, params: unknown) =>
      client.sendNotification(method, params),
    open(uri: string, text: string) {
      versions.set(uri, 1);
      return client.sendNotification('textDocument/didOpen', {
        textDocument: { uri, languageId: 'dac', version: 1, text },
      });
    },
    change(uri: string, text: string) {
      const version = (versions.get(uri) ?? 1) + 1;
      versions.set(uri, version);
      return client.sendNotification('textDocument/didChange', {
        textDocument: { uri, version },
        contentChanges: [{ text }],
      });
    },
    /** Resolves with the next diagnostics published for `uri` after this call. */
    nextDiagnostics(uri: string): Promise<Diagnostic[]> {
      return new Promise((resolve) => {
        const check = () => {
          const last = published.at(-1);
          if (last?.uri === uri && published.length > start)
            resolve(last.diagnostics);
          else waiting.push(check);
        };
        const start = published.length;
        waiting.push(check);
      });
    },
    dispose() {
      stop();
      client.dispose();
      toServer.destroy();
      toClient.destroy();
    },
  };
}
