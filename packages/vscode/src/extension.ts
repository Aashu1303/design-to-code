import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';
import {
  CloseAction,
  ErrorAction,
  LanguageClient,
  type LanguageClientOptions,
  type ServerOptions,
  State,
} from 'vscode-languageclient/node';
import { resolveServer, type ServerResolution } from './server-path.js';

let client: LanguageClient | undefined;
let intentionalStop = false;
let restartCount = 0;

function serverOptions(extensionPath: string): ServerResolution {
  const configured = vscode.workspace
    .getConfiguration('dac')
    .get<string>('serverPath', '');
  const folders = (vscode.workspace.workspaceFolders ?? []).map(
    (folder) => folder.uri.fsPath,
  );
  return resolveServer(
    configured,
    folders,
    existsSync,
    process.execPath,
    join(extensionPath, 'dist', 'server.js'),
    vscode.workspace.isTrusted,
  );
}

function start(extensionPath: string): void {
  const resolution = serverOptions(extensionPath);
  const launch: ServerOptions =
    resolution.command === process.execPath
      ? {
          command: resolution.command,
          args: resolution.args,
          options: {
            env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
          },
        }
      : resolution;
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ language: 'dac' }],
    initializationOptions: {
      debounceMs: vscode.workspace
        .getConfiguration('dac')
        .get<number>('debounceMs', 75),
    },
    errorHandler: {
      error: () => ({ action: ErrorAction.Continue }),
      closed: () => {
        if (intentionalStop) return { action: CloseAction.DoNotRestart };
        if (restartCount++ < 3) return { action: CloseAction.Restart };
        void vscode.window.showErrorMessage(
          `dac language server stopped (${resolution.label}). Set dac.serverPath or use “dac: Restart language server”.`,
        );
        return { action: CloseAction.DoNotRestart };
      },
    },
  };
  const next = new LanguageClient(
    'dac',
    'dac language server',
    launch,
    clientOptions,
  );
  next.onDidChangeState((event) => {
    if (event.newState === State.Stopped && intentionalStop)
      intentionalStop = false;
  });
  client = next;
  next.outputChannel.appendLine(`dac server: ${resolution.label}`);
  void next.start().catch((error: unknown) => {
    void vscode.window.showErrorMessage(
      `Unable to start dac language server (${resolution.label}): ${String(error)}. Set dac.serverPath.`,
    );
  });
}

export function activate(context: vscode.ExtensionContext): void {
  const restart = vscode.commands.registerCommand(
    'dac.restartLanguageServer',
    async () => {
      const old = client;
      intentionalStop = true;
      if (old) {
        await old.stop().catch(() => undefined);
        old.dispose();
      }
      client = undefined;
      intentionalStop = false;
      restartCount = 0;
      start(context.extensionPath);
    },
  );
  const settings = vscode.workspace.onDidChangeConfiguration((event) => {
    if (
      event.affectsConfiguration('dac.serverPath') ||
      event.affectsConfiguration('dac.debounceMs')
    )
      void vscode.commands.executeCommand('dac.restartLanguageServer');
  });
  const trust = vscode.workspace.onDidGrantWorkspaceTrust(() => {
    void vscode.commands.executeCommand('dac.restartLanguageServer');
  });
  context.subscriptions.push(restart, settings, trust);
  start(context.extensionPath);
}

export function deactivate(): Thenable<void> | undefined {
  intentionalStop = true;
  return client?.stop();
}
