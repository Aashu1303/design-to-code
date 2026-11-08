import {
  StreamMessageReader,
  StreamMessageWriter,
  createConnection,
} from 'vscode-languageserver/node.js';

import { startServer } from './server.js';

// Stdout carries the protocol, so nothing else may write to it.
startServer(
  createConnection(
    new StreamMessageReader(process.stdin),
    new StreamMessageWriter(process.stdout),
  ),
);
