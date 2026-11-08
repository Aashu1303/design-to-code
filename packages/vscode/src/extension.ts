import * as path from 'node:path';
import { existsSync } from 'node:fs';
import * as vscode from 'vscode';
import {
  CloseAction,
  ErrorAction,
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  State,
} from 'vscode-languageclient/node';

let client: LanguageClient | undefined;

function serverOptions(): ServerOptions {
  const configured = vscode.workspace
    .getConfiguration('dac')
    .get<string>('serverPath', '');
  const workspace = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const bundled =
    workspace && path.join(workspace, 'packages', 'lsp', 'bin', 'dac-lsp.mjs');
  const command =
    configured || (bundled && requirePath(bundled) ? bundled : 'dac-lsp');
  return { command, args: command === 'dac-lsp' ? ['--stdio'] : ['--stdio'] };
}

function requirePath(file: string): boolean {
  return existsSync(file);
}

function start(): void {
  const options = {
    debounceMs: vscode.workspace
      .getConfiguration('dac')
      .get<number>('debounceMs', 75),
  };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: 'file', language: 'dac' }],
    initializationOptions: options,
    errorHandler: {
      error: () => ({ action: ErrorAction.Continue }),
      closed: () => ({ action: CloseAction.Restart }),
    },
  };
  client = new LanguageClient(
    'dac',
    'dac language server',
    serverOptions(),
    clientOptions,
  );
  client.onDidChangeState((event) => {
    if (event.newState === State.Stopped)
      void vscode.window.showErrorMessage(
        'dac language server stopped. Use “dac: Restart language server” to retry.',
      );
  });
  void client.start();
}

export function activate(context: vscode.ExtensionContext): void {
  const restart = vscode.commands.registerCommand(
    'dac.restartLanguageServer',
    async () => {
      if (client) await client.stop();
      start();
    },
  );
  context.subscriptions.push(restart);
  start();
}

export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}
