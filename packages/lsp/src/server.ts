import { join } from 'node:path';

import { format } from '@dac/compiler';
import type { Diagnostic as DacDiagnostic } from '@dac/compiler';
import {
  CodeActionKind,
  CompletionItemKind,
  DiagnosticSeverity,
  DidChangeWatchedFilesNotification,
  LSPErrorCodes,
  ResponseError,
  TextDocuments,
  TextDocumentSyncKind,
  TextEdit,
} from 'vscode-languageserver';
import type {
  Connection,
  Diagnostic,
  InitializeParams,
  Location,
} from 'vscode-languageserver';
import { TextDocument } from 'vscode-languageserver-textdocument';

import { entryAt } from './analysis.js';
import type { Entry } from './analysis.js';
import { quickFixes } from './actions.js';
import { colorsIn, presentations } from './color.js';
import { complete } from './complete.js';
import { hover } from './hover.js';
import { toPath, toRange, toUri } from './convert.js';
import {
  checkNewName,
  definitions,
  dryRun,
  references,
  renameBlocker,
  renameEdits,
} from './navigation.js';
import type { Place } from './navigation.js';
import { outline } from './outline.js';
import { semanticTokens, tokenModifiers, tokenTypes } from './semantic.js';
import { Loose, Project, findRoot, hasProjectDirs } from './workspace.js';

export interface ServerOptions {
  /** Quiet period after the last edit before diagnostics are recomputed. */
  debounceMs?: number;
}

/** Kinds every client must support (Text..Reference); anything newer needs a fallback. */
const baseKinds: ReadonlySet<number> = new Set(
  Array.from({ length: 18 }, (_, i) => i + 1),
);
const kindFallbacks: Partial<Record<number, CompletionItemKind[]>> = {
  [CompletionItemKind.EnumMember]: [
    CompletionItemKind.Value,
    CompletionItemKind.Constant,
    CompletionItemKind.Text,
  ],
  [CompletionItemKind.Struct]: [
    CompletionItemKind.Class,
    CompletionItemKind.Reference,
    CompletionItemKind.Text,
  ],
  [CompletionItemKind.Event]: [
    CompletionItemKind.Property,
    CompletionItemKind.Keyword,
    CompletionItemKind.Text,
  ],
};

/** The item's kind if the client has it, else the first fallback it has; none if nothing fits. */
function pickKind(
  kind: CompletionItemKind,
  supported: ReadonlySet<number>,
): CompletionItemKind | undefined {
  return [kind, ...(kindFallbacks[kind] ?? [CompletionItemKind.Text])].find(
    (k) => supported.has(k),
  );
}

/** The hover text without markdown markers, for clients that only render plain text. */
const plain = (md: string) => md.replace(/\*\*/g, '').replace(/`/g, '');

const isDac = (path: string) => path.endsWith('.dac');
const supported = (path: string) => /\.(dac|json)$/.test(path);

function lspDiagnostic(d: DacDiagnostic): Diagnostic {
  return {
    range: toRange(d.range),
    severity:
      d.severity === 'error'
        ? DiagnosticSeverity.Error
        : DiagnosticSeverity.Warning,
    code: d.code,
    source: 'dac',
    message: `${d.message}\nHint: ${d.hint}`,
    data: {
      hint: d.hint,
      suggestion: d.suggestion && {
        replacement: d.suggestion.replacement,
        range: toRange(d.suggestion.range),
      },
    },
  };
}

/** Token names are canonical paths (`spacing.md`); only the last segment is written at the use. */
const spelling = (e: Entry) =>
  e.kind === 'token' ? e.name.split('.').at(-1)! : e.name;

export function startServer(
  connection: Connection,
  options: ServerOptions = {},
): () => void {
  const documents = new TextDocuments(TextDocument);
  const projects = new Map<string, Project>();
  const published = new Map<Project, Set<string>>();
  const timers = new Map<Project, ReturnType<typeof setTimeout>>();
  let debounceMs = options.debounceMs ?? 75;
  let watchesFiles = false;
  let markdown = false;
  let itemKinds: ReadonlySet<number> = baseKinds;

  function projectFor(path: string): Project | undefined {
    for (const p of projects.values()) if (p.owns(path)) return p;
    if (!supported(path)) return undefined;
    const root = findRoot(path);
    if (root) {
      const project = new Project(root);
      projects.set(root, project);
      return project;
    }
    if (!isDac(path)) return undefined;
    const loose = new Loose(path, documents.get(toUri(path))?.getText() ?? '');
    projects.set(`loose:${path}`, loose);
    return loose;
  }

  /** The URI the client used, so edits and diagnostics land on its buffers. */
  function uriOf(path: string): string {
    const open = documents.all().find((d) => toPath(d.uri) === path);
    return open?.uri ?? toUri(path);
  }

  // A closed stream during shutdown must not surface as an unhandled rejection.
  const send = (uri: string, diagnostics: Diagnostic[]) =>
    void connection
      .sendDiagnostics({ uri, diagnostics })
      .catch(() => undefined);

  function publish(project: Project): void {
    const byFile = new Map<string, Diagnostic[]>();
    for (const d of project.analysis.diagnostics)
      byFile.set(d.file, [...(byFile.get(d.file) ?? []), lspDiagnostic(d)]);
    const before = published.get(project) ?? new Set<string>();
    const now = new Set<string>();
    for (const [file, diagnostics] of byFile) {
      const uri = uriOf(join(project.root, file));
      now.add(uri);
      send(uri, diagnostics);
    }
    for (const uri of before) if (!now.has(uri)) send(uri, []);
    published.set(project, now);
  }

  function schedule(project: Project): void {
    clearTimeout(timers.get(project));
    timers.set(
      project,
      setTimeout(() => {
        timers.delete(project);
        try {
          publish(project);
        } catch (e) {
          connection.console.error(`dac-lsp: diagnostics failed: ${e}`);
        }
      }, debounceMs),
    );
  }

  function locate(uri: string) {
    const path = toPath(uri);
    const project = path && projectFor(path);
    if (!project) return undefined;
    return {
      project,
      analysis: project.analysis,
      file: project.relative(path),
    };
  }

  const location =
    (project: Project) =>
    (p: Place): Location => ({
      uri: uriOf(join(project.root, p.file)),
      range: toRange(p.range),
    });

  connection.onInitialize((params: InitializeParams) => {
    const opts = params.initializationOptions as ServerOptions | undefined;
    if (typeof opts?.debounceMs === 'number') debounceMs = opts.debounceMs;
    const text = params.capabilities.textDocument;
    markdown = !!text?.hover?.contentFormat?.includes('markdown');
    itemKinds = new Set(
      text?.completion?.completionItemKind?.valueSet ?? [...baseKinds],
    );
    watchesFiles =
      !!params.capabilities.workspace?.didChangeWatchedFiles
        ?.dynamicRegistration;
    const folders = (params.workspaceFolders ?? []).flatMap(
      (f) => toPath(f.uri) ?? [],
    );
    const rootPath = params.rootUri ? toPath(params.rootUri) : undefined;
    if (!folders.length && rootPath) folders.push(rootPath);
    for (const dir of folders)
      if (hasProjectDirs(dir)) projects.set(dir, new Project(dir));
    return {
      capabilities: {
        textDocumentSync: TextDocumentSyncKind.Incremental,
        hoverProvider: true,
        completionProvider: { triggerCharacters: ['.', ' ', ':', '[', ','] },
        colorProvider: true,
        definitionProvider: true,
        referencesProvider: true,
        renameProvider: { prepareProvider: true },
        documentSymbolProvider: true,
        documentFormattingProvider: true,
        codeActionProvider: { codeActionKinds: [CodeActionKind.QuickFix] },
        semanticTokensProvider: {
          legend: {
            tokenTypes: [...tokenTypes],
            tokenModifiers: [...tokenModifiers],
          },
          full: true,
        },
      },
    };
  });

  connection.onInitialized(() => {
    for (const p of projects.values()) schedule(p);
    if (!watchesFiles) return;
    void connection.client
      .register(DidChangeWatchedFilesNotification.type, {
        watchers: [{ globPattern: '**/*.{dac,json}' }],
      })
      .catch(() => undefined);
  });

  connection.onDidChangeWatchedFiles(({ changes }) => {
    for (const { uri } of changes) {
      const path = toPath(uri);
      const project = path && projectFor(path);
      if (!project) continue;
      project.reload();
      schedule(project);
    }
  });

  documents.onDidChangeContent(({ document }) => {
    const path = toPath(document.uri);
    const project = path && projectFor(path);
    if (!path || !project) return;
    project.setOpen(path, document.getText());
    schedule(project);
  });

  documents.onDidClose(({ document }) => {
    const path = toPath(document.uri);
    const project = path && projectFor(path);
    if (!path || !project) return;
    if (project instanceof Loose) {
      clearTimeout(timers.get(project));
      timers.delete(project);
      published.delete(project);
      projects.delete(`loose:${path}`);
      send(document.uri, []);
      return;
    }
    project.closeDocument(path);
    schedule(project);
  });

  connection.onHover(({ textDocument, position }) => {
    const at = locate(textDocument.uri);
    const h = at && hover(at.analysis, at.file, position);
    if (!h) return null;
    const value = (h.contents as { value: string }).value;
    return markdown
      ? h
      : { ...h, contents: { kind: 'plaintext', value: plain(value) } };
  });

  connection.onCompletion(({ textDocument, position }) => {
    const at = locate(textDocument.uri);
    const doc = documents.get(textDocument.uri);
    if (!at || !doc) return [];
    return complete(at.analysis, at.file, doc.getText(), position).map(
      ({ kind, ...item }) => {
        const picked = kind && pickKind(kind, itemKinds);
        return picked ? { ...item, kind: picked } : item;
      },
    );
  });

  connection.onDocumentColor(({ textDocument }) => {
    const at = locate(textDocument.uri);
    return at ? colorsIn(at.analysis, at.file) : [];
  });

  connection.onColorPresentation(({ textDocument, color, range }) => {
    const doc = documents.get(textDocument.uri);
    const at = locate(textDocument.uri);
    if (!at) return [];
    // The picker works on the text under the range: a token name, or a JSON key.
    const current = doc?.getText(range) ?? '';
    if (!isDac(at.file)) return [{ label: current }];
    return presentations(at.analysis, current, color).map((label) => ({
      label,
      textEdit: TextEdit.replace(range, label),
    }));
  });

  connection.onDefinition(({ textDocument, position }) => {
    const at = locate(textDocument.uri);
    const entry = at && entryAt(at.analysis, at.file, position);
    if (!at || !entry) return null;
    return definitions(at.analysis, entry).map(location(at.project));
  });

  connection.onReferences(({ textDocument, position, context }) => {
    const at = locate(textDocument.uri);
    const entry = at && entryAt(at.analysis, at.file, position);
    if (!at || !entry) return null;
    return references(at.analysis, entry, context.includeDeclaration).map(
      location(at.project),
    );
  });

  connection.onPrepareRename(({ textDocument, position }) => {
    const at = locate(textDocument.uri);
    const entry = at && entryAt(at.analysis, at.file, position);
    if (!entry) return null;
    const blocker = renameBlocker(at.analysis, entry);
    if (blocker) throw new ResponseError(LSPErrorCodes.RequestFailed, blocker);
    return { range: toRange(entry.range), placeholder: spelling(entry) };
  });

  connection.onRenameRequest(({ textDocument, position, newName }) => {
    const at = locate(textDocument.uri);
    const entry = at && entryAt(at.analysis, at.file, position);
    if (!at || !entry) return null;
    const refuse = (message: string) => {
      throw new ResponseError(LSPErrorCodes.RequestFailed, message);
    };
    const blocker =
      renameBlocker(at.analysis, entry) ?? checkNewName(entry.kind, newName);
    if (blocker) refuse(blocker);
    const taken = at.analysis.byKey.get(entry.key.replace(/[^:.]*$/, newName));
    if (newName !== spelling(entry) && taken?.some((e) => e.declaration))
      refuse(`${newName} is already declared.`);
    const places = renameEdits(at.analysis, entry);
    const broken =
      newName === spelling(entry)
        ? undefined
        : dryRun(at.analysis, places, newName);
    if (broken) refuse(broken);
    const changes: Record<string, TextEdit[]> = {};
    for (const p of places) {
      const l = location(at.project)(p);
      (changes[l.uri] ??= []).push(TextEdit.replace(l.range, newName));
    }
    return { changes };
  });

  connection.languages.semanticTokens.on(({ textDocument }) => {
    const at = locate(textDocument.uri);
    const file = at?.analysis.files.get(at.file);
    if (!at || !file) return { data: [] };
    return semanticTokens(file, at.analysis.byFile.get(at.file));
  });

  connection.onDocumentSymbol(({ textDocument }) => {
    const at = locate(textDocument.uri);
    const tree = at?.analysis.files.get(at.file)?.ast;
    return tree ? outline(tree) : [];
  });

  connection.onDocumentFormatting(({ textDocument }) => {
    const doc = documents.get(textDocument.uri);
    const at = locate(textDocument.uri);
    if (!doc || !at) return [];
    const text = doc.getText();
    const result = format(text, at.file);
    if (result.diagnostics.some((d) => d.severity === 'error')) return [];
    if (result.text === text) return [];
    return [
      TextEdit.replace(
        { start: { line: 0, character: 0 }, end: doc.positionAt(text.length) },
        result.text,
      ),
    ];
  });

  connection.onCodeAction(({ textDocument, context }) => {
    const doc = documents.get(textDocument.uri);
    if (!doc) return [];
    return quickFixes(
      textDocument.uri,
      context.diagnostics.filter((d) => d.source === 'dac'),
      doc.getText().split(/\r?\n/),
    );
  });

  documents.listen(connection);
  connection.listen();
  return () => {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  };
}
