import { URL } from 'node:url';
import process from 'node:process';
import { createServer } from 'node:http';
import { readFileSync, statSync, watch } from 'node:fs';
import { resolve, extname } from 'node:path';
import { parseArgs } from 'node:util';
import { EventEmitter } from 'node:events';
import { dacLive, isLocalRequest } from '../cli/src/live.ts';

export function preview(args, io) {
  const { values, positionals } = parseArgs({
    args,
    options: { port: { type: 'string' } },
    allowPositionals: true,
  });
  if (positionals.length > 1) throw new Error('give at most one project path.');
  const root = resolve(positionals[0] ?? '.');
  if (!statSync(root).isDirectory())
    throw new Error(`${root} is not a directory.`);
  const port = Number(values.port ?? 5173);
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error('invalid port.');
  const clients = new Set();
  const watcher = new EventEmitter();
  const ws = new EventEmitter();
  ws.send = (_event, data) => {
    for (const client of clients)
      client.write(`data: ${JSON.stringify(data)}\n\n`);
  };
  let middleware;
  const app = resolve(import.meta.dirname, 'app');
  const server = createServer((req, res) => {
    if (!isLocalRequest(req.headers)) {
      res.writeHead(403).end();
      return;
    }
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/__dac/events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
      });
      clients.add(res);
      ws.emit(
        'dac:ready',
        {},
        {
          send: (_event, data) =>
            res.write(`data: ${JSON.stringify(data)}\n\n`),
        },
      );
      req.on('close', () => clients.delete(res));
      return;
    }
    middleware(req, res, () => {
      const file = resolve(
        app,
        `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`,
      );
      if (!file.startsWith(app + '/')) {
        res.writeHead(403).end();
        return;
      }
      try {
        const types = {
          '.html': 'text/html',
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.svg': 'image/svg+xml',
        };
        res.setHeader(
          'content-type',
          types[extname(file)] ?? 'application/octet-stream',
        );
        res.end(readFileSync(file));
      } catch {
        res.writeHead(404).end();
      }
    });
  });
  watcher.add = () => {};
  dacLive(root).configureServer({
    watcher,
    ws,
    httpServer: server,
    middlewares: {
      use: (handler) => {
        middleware = handler;
      },
    },
  });
  const files = watch(root, { recursive: true }, (_event, file) => {
    if (file) watcher.emit('change', resolve(root, file));
  });
  server.on('close', () => {
    files.close();
    for (const client of clients) client.end();
  });
  server.on('error', (error) => {
    io.err(error.message);
    process.exitCode = 2;
    files.close();
  });
  server.listen(port, '127.0.0.1', () =>
    io.out(`http://127.0.0.1:${server.address().port}/`),
  );
  return 0;
}
