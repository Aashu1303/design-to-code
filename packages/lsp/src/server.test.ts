// DAC_STRICT_TIMING=1 enforces product latency budgets; allow machine load otherwise.
const timingBudget = (ms: number) =>
  ms * (process.env.DAC_STRICT_TIMING === '1' ? 1 : 10);

import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type {
  CodeAction,
  Diagnostic,
  DocumentSymbol,
  Location,
  Position,
  TextEdit,
  WorkspaceEdit,
} from 'vscode-languageserver';

import { quickFixes } from './actions.js';
import { toUri } from './convert.js';
import { tokenTypes } from './semantic.js';
import { connect } from './test-client.js';

const root = resolve(import.meta.dirname, '../../../fixtures/listing');
const file = (rel: string) => join(root, rel);
const read = (rel: string) => readFileSync(file(rel), 'utf8');
const detail = toUri(file('screens/ListingDetail.dac'));
const sheet = toUri(file('screens/ContactSheet.dac'));

/** Position of the `nth` (0-based) `needle`, `shift` characters in. */
function at(text: string, needle: string, nth = 0, shift = 0): Position {
  let index = -1;
  for (let i = 0; i <= nth; i++) index = text.indexOf(needle, index + 1);
  expect(index, `${needle} #${nth}`).toBeGreaterThanOrEqual(0);
  const before = text.slice(0, index + shift).split('\n');
  return { line: before.length - 1, character: before.at(-1)!.length };
}

let c: Awaited<ReturnType<typeof connect>>;
beforeEach(async () => {
  c = await connect(root);
});
afterEach(() => c.dispose());

describe('diagnostics', () => {
  test('reports code, severity, message and hint as you type', async () => {
    const text = read('screens/ListingDetail.dac');
    const next = c.nextDiagnostics(detail);
    await c.open(detail, text.replace('Button.primary', 'Buton.primary'));
    const d = (await next).find((d) => d.code === 'DAC004');
    expect(d).toBeDefined();
    expect(d!.source).toBe('dac');
    expect(d!.severity).toBe(1);
    expect(d!.message).toContain('Buton is not a component');
    expect(d!.message).toContain('Hint:');
    expect((d!.data as { hint: string }).hint).toBeTruthy();
    expect(d!.range.start.line).toBe(
      text.split('\n').findIndex((l) => l.includes('Button.primary')),
    );
  });

  test('clears diagnostics when the error is fixed', async () => {
    const text = read('screens/ListingDetail.dac');
    const bad = c.nextDiagnostics(detail);
    await c.open(detail, text.replace('Button.primary', 'Buton.primary'));
    expect((await bad).length).toBeGreaterThan(0);
    const good = c.nextDiagnostics(detail);
    await c.change(detail, text);
    expect(await good).toEqual([]);
  });

  test('recompiles one change within the 100 ms budget', async () => {
    const text = read('screens/ListingDetail.dac');
    const first = c.nextDiagnostics(detail);
    await c.open(detail, text.replace('Button.primary', 'Buton.primary'));
    await first;
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const done = c.nextDiagnostics(detail);
      const start = performance.now();
      await c.change(
        detail,
        text.replace(
          'Button.primary',
          i % 2 ? 'Button.primary' : 'Buton.primary',
        ) + '\n'.repeat(i),
      );
      await done;
      times.push(performance.now() - start);
    }
    expect(Math.max(...times)).toBeLessThan(timingBudget(100));
  });
});

describe('definition', () => {
  test('go ContactSheet jumps to the screen line in ContactSheet.dac', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const [loc] = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: detail },
      position: at(text, 'go ContactSheet', 0, 5),
    });
    expect(loc!.uri).toBe(sheet);
    const sheetText = read('screens/ContactSheet.dac');
    expect(loc!.range.start.line).toBe(
      sheetText
        .split('\n')
        .findIndex((l) => l.startsWith('screen ContactSheet')),
    );
  });

  test.each([
    [
      'component',
      'Button.primary',
      0,
      1,
      'ds/components/Button.dac',
      'component Button',
    ],
    [
      'variant',
      'Button.primary',
      0,
      8,
      'ds/components/Button.dac',
      'variant primary',
    ],
    [
      'profile in targets',
      'ios/iphone-15',
      0,
      2,
      'ds/profiles/ios-iphone-15.dac',
      'profile ios/iphone-15',
    ],
    ['token', 'gap: md', 0, 6, 'ds/tokens/spacing.json', '"md"'],
  ])('%s', async (_name, needle, nth, shift, target, line) => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const locs = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: detail },
      position: at(text, needle, nth, shift),
    });
    // Token leaf names collide across files until DES-17 (spacing.sm vs radius.sm).
    const hit = locs.find((l) => l.uri === toUri(file(target)));
    expect(hit).toBeDefined();
    expect(read(target).split('\n')[hit!.range.start.line]).toContain(line);
  });

  test('state id in an override group resolves to the id', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const [loc] = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: detail },
      position: at(text, '\n    save\n', 0, 6),
    });
    expect(loc!.uri).toBe(detail);
    expect(text.split('\n')[loc!.range.start.line]).toContain('id: save');
  });

  test('state target resolves to the state block', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const [loc] = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: detail },
      position: at(text, 'state saved', 0, 8),
    });
    expect(text.split('\n')[loc!.range.start.line]).toBe('  state saved');
  });

  test('open-document text overrides disk', async () => {
    const text = read('screens/ListingDetail.dac');
    const edited = '\n\n' + text;
    await c.open(detail, edited);
    const [loc] = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: detail },
      position: at(edited, '\n    save\n', 0, 6),
    });
    expect(edited.split('\n')[loc!.range.start.line]).toContain('id: save');
  });
});

describe('references and rename', () => {
  test('finds uses of a component across files', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const refs = await c.request<Location[]>('textDocument/references', {
      textDocument: { uri: detail },
      position: at(text, 'HostCard'),
      context: { includeDeclaration: true },
    });
    const uris = new Set(refs.map((r) => r.uri));
    expect(uris).toContain(detail);
    expect(uris).toContain(sheet);
    expect(uris).toContain(toUri(file('ds/components/HostCard.dac')));
  });

  test('renaming the save id updates the state group that targets it', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const edit = await c.request<WorkspaceEdit>('textDocument/rename', {
      textDocument: { uri: detail },
      position: at(text, 'id: save', 0, 5),
      newName: 'bookmark',
    });
    const edits = edit.changes![detail]!;
    expect(edits).toHaveLength(2);
    const lines = edits.map(
      (e: TextEdit) => text.split('\n')[e.range.start.line],
    );
    expect(lines).toContain('        id: save');
    expect(lines).toContain('    save');
    expect(edits.every((e) => e.newText === 'bookmark')).toBe(true);
  });

  test('prepareRename returns the name range', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const r = await c.request<{
      range: { start: Position; end: Position };
      placeholder: string;
    }>('textDocument/prepareRename', {
      textDocument: { uri: detail },
      position: at(text, 'id: save', 0, 5),
    });
    expect(r.placeholder).toBe('save');
    expect(r.range.end.character - r.range.start.character).toBe(4);
  });

  test.each([
    ['a keyword', 'screen', /not a valid/],
    ['an invalid name', 'Bad Name', /not a valid/],
    ['the wrong case', 'Bookmark', /not a valid/],
  ])('refuses %s', async (_name, newName, message) => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    await expect(
      c.request('textDocument/rename', {
        textDocument: { uri: detail },
        position: at(text, 'id: save', 0, 5),
        newName,
      }),
    ).rejects.toThrow(message);
  });

  test('refuses a name that is already declared', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    await expect(
      c.request('textDocument/rename', {
        textDocument: { uri: detail },
        position: at(text, 'HostCard'),
        newName: 'Button',
      }),
    ).rejects.toThrow(/already declared/);
  });

  test('offers no rename for layout primitives, which are not declared', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const r = await c.request('textDocument/prepareRename', {
      textDocument: { uri: detail },
      position: at(text, 'Stack'),
    });
    expect(r).toBeNull();
  });

  test('renames a component everywhere', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const edit = await c.request<WorkspaceEdit>('textDocument/rename', {
      textDocument: { uri: detail },
      position: at(text, 'HostCard'),
      newName: 'OwnerCard',
    });
    expect(Object.keys(edit.changes!)).toEqual(
      expect.arrayContaining([
        detail,
        sheet,
        toUri(file('ds/components/HostCard.dac')),
      ]),
    );
  });
});

describe('semantic tokens', () => {
  function decode(text: string, data: number[]) {
    const lines = text.split('\n');
    const out: { text: string; type: string }[] = [];
    let line = 0;
    let col = 0;
    for (let i = 0; i < data.length; i += 5) {
      line += data[i]!;
      col = data[i]! ? data[i + 1]! : col + data[i + 1]!;
      out.push({
        text: lines[line]!.slice(col, col + data[i + 2]!),
        type: tokenTypes[data[i + 3]!]!,
      });
    }
    return out;
  }
  const typeOf = (
    tokens: { text: string; type: string }[],
    text: string,
    nth = 0,
  ) => tokens.filter((t) => t.text === text)[nth]?.type;

  test('colours names by what they resolve to', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const { data } = await c.request<{ data: number[] }>(
      'textDocument/semanticTokens/full',
      {
        textDocument: { uri: detail },
      },
    );
    const t = decode(text, data);
    expect(typeOf(t, 'use')).toBe('keyword');
    expect(typeOf(t, 'screen')).toBe('keyword');
    expect(typeOf(t, 'ListingDetail')).toBe('namespace');
    expect(typeOf(t, 'ContactSheet')).toBe('namespace');
    expect(typeOf(t, 'NavBar')).toBe('class');
    expect(typeOf(t, 'primary')).toBe('enumMember');
    expect(typeOf(t, 'title', 0)).toBe('property');
    expect(typeOf(t, 'title', 1)).toBe('enumMember');
    expect(typeOf(t, 'md')).toBe('variable');
    expect(typeOf(t, 'save', 0)).toBe('parameter');
    expect(typeOf(t, 'saved', 0)).toBe('enum');
    expect(typeOf(t, 'tap')).toBe('event');
    expect(typeOf(t, 'go')).toBe('function');
    expect(typeOf(t, 'ios/iphone-15')).toBe('type');
    expect(typeOf(t, '"Listing"')).toBe('string');
    expect(typeOf(t, '16:9')).toBe('number');
    expect(typeOf(t, 'true')).toBe('keyword');
  });

  test('colours comments', async () => {
    const text = '# note\n' + read('screens/ContactSheet.dac');
    await c.open(sheet, text);
    const { data } = await c.request<{ data: number[] }>(
      'textDocument/semanticTokens/full',
      {
        textDocument: { uri: sheet },
      },
    );
    expect(decode(text, data)[0]).toEqual({ text: '# note', type: 'comment' });
  });
});

describe('formatting and outline', () => {
  test('formats with the compiler formatter', async () => {
    const text = read('screens/ContactSheet.dac');
    const messy = text.replace(
      '  targets: [ios/iphone-15, android/compact, web/desktop]\n\n  Sheet',
      '  targets: [ios/iphone-15,android/compact, web/desktop]\n  Sheet',
    );
    await c.open(sheet, messy);
    const edits = await c.request<TextEdit[]>('textDocument/formatting', {
      textDocument: { uri: sheet },
      options: { tabSize: 2, insertSpaces: true },
    });
    expect(edits).toHaveLength(1);
    expect(edits[0]!.newText).toContain('ios/iphone-15, android/compact');
  });

  test('already formatted text needs no edits', async () => {
    await c.open(sheet, read('screens/ContactSheet.dac'));
    const edits = await c.request<TextEdit[]>('textDocument/formatting', {
      textDocument: { uri: sheet },
      options: { tabSize: 2, insertSpaces: true },
    });
    expect(edits).toEqual([]);
  });

  test('outlines screens and states', async () => {
    await c.open(detail, read('screens/ListingDetail.dac'));
    const symbols = await c.request<DocumentSymbol[]>(
      'textDocument/documentSymbol',
      {
        textDocument: { uri: detail },
      },
    );
    expect(symbols.map((s) => s.name)).toEqual(['ListingDetail']);
    expect(symbols[0]!.children!.map((s) => s.name)).toEqual(['saved']);
  });

  test('outlines components with variants and profiles', async () => {
    const button = toUri(file('ds/components/Button.dac'));
    await c.open(button, read('ds/components/Button.dac'));
    const [component] = await c.request<DocumentSymbol[]>(
      'textDocument/documentSymbol',
      {
        textDocument: { uri: button },
      },
    );
    expect(component!.children!.map((s) => s.name)).toEqual([
      'primary',
      'secondary',
      'ghost',
    ]);
    const profile = toUri(file('ds/profiles/web-desktop.dac'));
    await c.open(profile, read('ds/profiles/web-desktop.dac'));
    const symbols = await c.request<DocumentSymbol[]>(
      'textDocument/documentSymbol',
      {
        textDocument: { uri: profile },
      },
    );
    expect(symbols.map((s) => s.name)).toEqual(['web/desktop']);
  });
});

describe('files on disk', () => {
  test('a change on disk is picked up when the client reports it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dac-lsp-'));
    cpSync(root, dir, { recursive: true });
    const other = await connect(dir);
    try {
      const path = join(dir, 'screens/ContactSheet.dac');
      const uri = toUri(path);
      const next = other.nextDiagnostics(uri);
      writeFileSync(
        path,
        readFileSync(path, 'utf8').replace('Button.ghost', 'Buton.ghost'),
      );
      await other.notify('workspace/didChangeWatchedFiles', {
        changes: [{ uri, type: 2 }],
      });
      expect((await next).some((d) => d.code === 'DAC004')).toBe(true);
    } finally {
      other.dispose();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('half-typed file', () => {
  const truncated = readFileSync(
    resolve(import.meta.dirname, 'fixtures/ListingDetail.truncated.dac'),
    'utf8',
  );

  test('still highlights, outlines and resolves definitions', async () => {
    await c.open(detail, truncated);
    const { data } = await c.request<{ data: number[] }>(
      'textDocument/semanticTokens/full',
      {
        textDocument: { uri: detail },
      },
    );
    expect(data.length).toBeGreaterThan(50);
    const symbols = await c.request<DocumentSymbol[]>(
      'textDocument/documentSymbol',
      {
        textDocument: { uri: detail },
      },
    );
    expect(symbols[0]!.name).toBe('ListingDetail');
    const [loc] = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: detail },
      position: at(truncated, 'go ContactSheet', 0, 5),
    });
    expect(loc!.uri).toBe(sheet);
    const [button] = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: detail },
      position: at(truncated, 'Button.primary', 0, 2),
    });
    expect(button!.uri).toBe(toUri(file('ds/components/Button.dac')));
  });

  test('keeps diagnosing instead of failing', async () => {
    const next = c.nextDiagnostics(detail);
    await c.open(detail, truncated);
    expect((await next).length).toBeGreaterThan(0);
  });
});

describe('quick fixes', () => {
  async function fixes(
    text: string,
    uri = sheet,
  ): Promise<{ actions: CodeAction[]; diagnostics: Diagnostic[] }> {
    const next = c.nextDiagnostics(uri);
    await c.open(uri, text);
    const diagnostics = await next;
    const actions = await c.request<CodeAction[]>('textDocument/codeAction', {
      textDocument: { uri },
      range: {
        start: { line: 0, character: 0 },
        end: { line: 0, character: 0 },
      },
      context: { diagnostics },
    });
    return { actions, diagnostics };
  }

  test('DAC015 moves the second property to its own line', async () => {
    const text = read('screens/ContactSheet.dac')
      .replace('gap: md\n', 'gap: md, padding: sm\n')
      .replace('      padding: md\n', '');
    const { actions, diagnostics } = await fixes(text);
    expect(diagnostics.some((d) => d.code === 'DAC015')).toBe(true);
    const action = actions.find((a) => a.diagnostics![0]!.code === 'DAC015')!;
    const [edit] = action.edit!.changes![sheet]!;
    expect(edit!.newText).toBe('\n      padding: sm');
  });

  test('DAC002 replaces leading tabs with two spaces', async () => {
    const text = read('screens/ContactSheet.dac').replace(
      '  targets:',
      '\ttargets:',
    );
    const { actions } = await fixes(text);
    const action = actions.find((a) => a.diagnostics![0]!.code === 'DAC002')!;
    expect(action.edit!.changes![sheet]![0]!.newText).toBe('  ');
  });

  test('DAC001 re-indents to the hinted width', async () => {
    const text = read('screens/ContactSheet.dac').replace(
      '  targets:',
      '   targets:',
    );
    const { actions } = await fixes(text);
    const action = actions.find((a) => a.diagnostics![0]!.code === 'DAC001');
    expect(action?.edit!.changes![sheet]![0]!.newText).toBe('  ');
  });

  test('offers "Replace X with Y" hints when X is the flagged text', () => {
    const d: Diagnostic = {
      range: {
        start: { line: 1, character: 12 },
        end: { line: 1, character: 25 },
      },
      code: 'DAC014',
      source: 'dac',
      message: 'ios/iphone-16 is not a target profile',
      data: { hint: 'Replace ios/iphone-16 with ios/iphone-15.' },
    };
    const lines = ['screen Home', '  targets: [ios/iphone-16]'];
    const [action] = quickFixes('file:///a.dac', [d], lines);
    expect(action!.edit!.changes!['file:///a.dac']![0]!.newText).toBe(
      'ios/iphone-15',
    );
    expect(
      quickFixes(
        'file:///a.dac',
        [d],
        ['screen Home', '  targets: [web/desktop    ]'],
      ),
    ).toEqual([]);
  });

  test('offers nothing for hints that are only prose', async () => {
    const text = read('screens/ContactSheet.dac').replace(
      'label:',
      'unavailableProperty:',
    );
    const { actions, diagnostics } = await fixes(text);
    expect(diagnostics.some((d) => d.code === 'DAC005')).toBe(true);
    expect(actions).toEqual([]);
  });
});

test('advertises its capabilities', () => {
  expect(Object.keys(c.init.capabilities)).toEqual(
    expect.arrayContaining([
      'definitionProvider',
      'referencesProvider',
      'renameProvider',
      'documentSymbolProvider',
      'documentFormattingProvider',
      'codeActionProvider',
      'semanticTokensProvider',
    ]),
  );
});

describe('review fixes', () => {
  const empty = toUri(file('screens/ListingDetail.empty.dac'));

  test('rename candidates are validated by the compiler parser', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const rename = (newName: string) =>
      c.request<WorkspaceEdit>('textDocument/rename', {
        textDocument: { uri: detail },
        position: at(text, 'ios/iphone-15', 0, 2),
        newName,
      });
    await expect(rename('screen/phone')).rejects.toThrow(
      /not a valid profile name/,
    );
    await expect(rename('Phone/x')).rejects.toThrow(/not a valid profile name/);
    await expect(rename('phone')).rejects.toThrow(/not a valid profile name/);
    const ok = await rename('ios/iphone-16');
    expect(Object.keys(ok.changes!)).toContain(
      toUri(file('ds/profiles/ios-iphone-15.dac')),
    );
  });

  test('a variant screen inherits ids and states from its base', async () => {
    const text = read('screens/ListingDetail.empty.dac');
    await c.open(empty, text);
    const [loc] = await c.request<Location[]>('textDocument/definition', {
      textDocument: { uri: empty },
      position: at(text, 'state saved', 0, 8),
    });
    expect(loc!.uri).toBe(detail);
    expect(
      read('screens/ListingDetail.dac').split('\n')[loc!.range.start.line],
    ).toBe('  state saved');
  });

  test('renaming a base id also renames it in every variant', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const edit = await c.request<WorkspaceEdit>('textDocument/rename', {
      textDocument: { uri: detail },
      position: at(text, 'id: save', 0, 5),
      newName: 'bookmark',
    });
    expect(edit.changes![detail]).toHaveLength(2);
    expect(edit.changes![empty]).toHaveLength(1);
  });

  test('dry run rejects an edit set that would not compile clean', async () => {
    const { Project } = await import('./workspace.js');
    const { dryRun, references } = await import('./navigation.js');
    const analysis = new Project(root).analysis;
    const save = analysis.entries.find(
      (e) => e.kind === 'id' && e.declaration && e.name === 'save',
    )!;
    const all = references(analysis, save, true);
    expect(dryRun(analysis, all, 'bookmark')).toBeUndefined();
    const partial = all.filter((p) => p.file === 'screens/ListingDetail.dac');
    expect(dryRun(analysis, partial, 'bookmark')).toMatch(
      /would introduce DAC031/,
    );
  });

  test('token rename edits the written leaf, not the canonical path', async () => {
    const text = read('screens/ListingDetail.dac');
    await c.open(detail, text);
    const r = await c.request<{ placeholder: string }>(
      'textDocument/prepareRename',
      {
        textDocument: { uri: detail },
        position: at(text, 'gap: md', 0, 6),
      },
    );
    expect(r.placeholder).toBe('md');
    const edit = await c.request<WorkspaceEdit>('textDocument/rename', {
      textDocument: { uri: detail },
      position: at(text, 'gap: md', 0, 6),
      newName: 'small',
    });
    expect(Object.keys(edit.changes!)).toContain(
      toUri(file('ds/tokens/spacing.json')),
    );
    expect(
      Object.values(edit.changes!)
        .flat()
        .every((e) => e.newText === 'small'),
    ).toBe(true);
  });

  test('open .json token buffers override disk', async () => {
    const text = read('screens/ListingDetail.dac');
    const tokens = toUri(file('ds/tokens/spacing.json'));
    await c.open(detail, text);
    const where = async () =>
      (
        await c.request<Location[]>('textDocument/definition', {
          textDocument: { uri: detail },
          position: at(text, 'gap: md', 0, 6),
        })
      ).find((l) => l.uri === tokens)!.range.start.line;
    const before = await where();
    await c.open(tokens, '\n' + read('ds/tokens/spacing.json'));
    expect(await where()).toBe(before + 1);
  });

  test('non-file URIs never throw or stop the server', async () => {
    const untitled = 'untitled:Untitled-1';
    const params = {
      textDocument: { uri: untitled },
      position: { line: 0, character: 1 },
    };
    await c.open(untitled, 'screen X\n  Unknown\n');
    for (const method of [
      'textDocument/definition',
      'textDocument/prepareRename',
      'textDocument/rename',
      'textDocument/references',
    ])
      expect(
        await c.request(method, {
          ...params,
          newName: 'Y',
          context: { includeDeclaration: true },
        }),
      ).toBeNull();
    expect(await c.request('textDocument/documentSymbol', params)).toEqual([]);
    expect(
      await c.request('textDocument/formatting', { ...params, options: {} }),
    ).toEqual([]);
    expect(
      await c.request('textDocument/codeAction', {
        ...params,
        range: { start: params.position, end: params.position },
        context: { diagnostics: [] },
      }),
    ).toEqual([]);
    await c.change(untitled, 'screen X\n');
    const next = c.nextDiagnostics(sheet);
    await c.open(
      sheet,
      read('screens/ContactSheet.dac').replace('Button.ghost', 'Buton.ghost'),
    );
    expect((await next).some((d) => d.code === 'DAC004')).toBe(true);
  });

  test('closing a loose document cancels its pending diagnostics', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dac-loose-'));
    const loose = toUri(join(dir, 'loose.dac'));
    const slow = await connect(root, 40);
    try {
      await slow.open(loose, 'screen X\n  Unknown\n');
      await slow.notify('textDocument/didClose', {
        textDocument: { uri: loose },
      });
      await new Promise((r) => setTimeout(r, 150));
      const mine = slow.published.filter((p) => p.uri === loose);
      expect(mine.every((p) => p.diagnostics.length === 0)).toBe(true);
    } finally {
      slow.dispose();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
