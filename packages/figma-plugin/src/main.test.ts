import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { forecastFidelity, Bundle } from './index.js';

const frames = vi.hoisted(() => ({
  buildLibraryFrames: vi.fn(),
  placeholderFont: { family: 'Inter', style: 'Regular' },
}));
vi.mock('./frames.js', () => frames);
const flowApi = vi.hoisted(() => ({ buildFlow: vi.fn() }));
vi.mock('./flow.js', async (original) => ({
  ...(await original<typeof import('./flow.js')>()),
  buildFlow: flowApi.buildFlow,
}));
const bundle: unknown = JSON.parse(
  readFileSync(
    new URL('../fixtures/listing.bundle.json', import.meta.url),
    'utf8',
  ),
);
const fidelity = {
  ...forecastFidelity(Bundle.parse(bundle)),
  mode: 'actual' as const,
};
let api: ReturnType<typeof fake>;
function fake() {
  const page = {
    name: 'Existing',
    loadAsync: vi.fn(async () => {}),
    selection: [] as unknown[],
  };
  return {
    showUI: vi.fn(),
    ui: {
      onmessage: undefined as undefined | ((message: unknown) => Promise<void>),
      postMessage: vi.fn(),
    },
    root: { children: [page] },
    currentPage: page,
    loadFontAsync: vi.fn(async () => {}),
    variables: { getLocalVariablesAsync: vi.fn(async () => []) },
    createPage: vi.fn(() => ({ ...page, name: 'New' })),
    setCurrentPageAsync: vi.fn(async () => {}),
    viewport: { scrollAndZoomIntoView: vi.fn() },
  };
}
beforeEach(async () => {
  vi.resetModules();
  api = fake();
  frames.buildLibraryFrames.mockReset().mockReturnValue({
    fidelity,
    frames: ['frame'],
    bound: ['spacing.md'],
    warnings: [],
    instances: 4,
    placeholders: 1,
    fallbacks: [],
  });
  vi.stubGlobal('figma', api);
  vi.stubGlobal('__html__', 'ui');
  await import('./main.js');
});
afterEach(() => vi.unstubAllGlobals());
const request = () => ({
  type: 'build',
  bundle,
  screens: ['ListingDetail'],
  page: 'Existing',
});
test('main revalidates untrusted bundles and selections before any document mutation', async () => {
  for (const message of [
    null,
    { ...request(), bundle: {} },
    { ...request(), screens: ['Unknown'] },
    { ...request(), screens: [] },
    { ...request(), page: '' },
  ])
    await api.ui.onmessage!(message);
  expect(api.ui.postMessage).toHaveBeenCalledTimes(5);
  expect(api.createPage).not.toHaveBeenCalled();
  expect(api.loadFontAsync).not.toHaveBeenCalled();
  expect(frames.buildLibraryFrames).not.toHaveBeenCalled();
});
test('loads an existing dynamic page and reports bindings', async () => {
  await api.ui.onmessage!({ ...request(), page: '  Existing  ' });
  expect(api.root.children[0]!.loadAsync).toHaveBeenCalled();
  expect(api.createPage).not.toHaveBeenCalled();
  expect(frames.buildLibraryFrames).toHaveBeenCalledWith(
    api,
    api.currentPage,
    bundle,
    ['ListingDetail'],
    [],
  );
  expect(api.currentPage.selection).toEqual(['frame']);
  expect(api.ui.postMessage).toHaveBeenCalledWith({
    type: 'result',
    fidelity,
    message: expect.stringContaining('spacing.md'),
  });
});
test('creates named pages and serializes requests while fonts load', async () => {
  let release!: () => void;
  api.loadFontAsync.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  const first = api.ui.onmessage!({ ...request(), page: '  New export  ' });
  await api.ui.onmessage!(request());
  expect(api.ui.postMessage).toHaveBeenCalledWith({
    type: 'result',
    message: expect.stringContaining('already running'),
  });
  release();
  await first;
  expect(api.createPage).toHaveBeenCalledTimes(1);
  expect(frames.buildLibraryFrames).toHaveBeenCalledTimes(1);
  expect(api.setCurrentPageAsync).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'New export' }),
  );
});
test('flow requests need no screen list, validate the start screen and report counts', async () => {
  flowApi.buildFlow.mockResolvedValue({
    fidelity,
    frames: ['frame'],
    created: ['a'],
    updated: [],
    unchanged: ['b'],
    removed: ['old'],
    reactions: 3,
    overlays: [
      {
        frame: 'ContactSheet · web',
        kind: 'sheet',
        position: 'Bottom center',
        current: 'CENTER',
      },
    ],
    start: 'ListingList',
    instances: 1,
    placeholders: 0,
    fallbacks: [],
    warnings: [],
  });
  const flow = { type: 'flow', bundle, page: 'Existing' };
  await api.ui.onmessage!({ ...flow, start: 'Nope' });
  expect(flowApi.buildFlow).not.toHaveBeenCalled();
  await api.ui.onmessage!({ ...flow, start: 'ContactSheet' });
  expect(flowApi.buildFlow).toHaveBeenCalledWith(
    api,
    api.currentPage,
    bundle,
    { start: 'ContactSheet' },
    [],
  );
  expect(frames.buildLibraryFrames).not.toHaveBeenCalled();
  expect(api.ui.postMessage).toHaveBeenLastCalledWith({
    type: 'result',
    fidelity,
    message: expect.stringMatching(
      /1 created, 0 updated, 1 unchanged, 1 removed; 3 links set[^]*Set Overlay position of "ContactSheet · web" to Bottom center \(sheet\)/,
    ),
  });
});
