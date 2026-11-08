import { afterEach, expect, test, vi } from 'vitest';
import { renderFidelity } from './report-ui.js';
import { fidelityMarkdown, type FidelityReport } from './fidelity.js';

class Node {
  textContent = '';
  value = '';
  children: Node[] = [];
  click?: () => Promise<void>;
  constructor(public tag: string) {}
  append(...nodes: Node[]) {
    this.children.push(...nodes);
  }
  addEventListener(_event: string, callback: () => Promise<void>) {
    this.click = callback;
  }
  select = vi.fn();
  remove = vi.fn();
}
const report: FidelityReport = {
  mode: 'actual',
  target: 0.9,
  elements: 3,
  native: 2,
  composed: 0,
  primitives: 1,
  instances: 1,
  placeholders: 1,
  share: 0.5,
  passes: false,
  screens: [
    {
      screen: '<Demo>',
      elements: 3,
      native: 2,
      composed: 0,
      primitives: 1,
      instances: 1,
      placeholders: 1,
      share: 0.5,
      passes: false,
    },
  ],
  unmapped: [
    {
      screen: '<Demo>',
      state: 'default',
      profile: 'web/desktop',
      component: 'Button',
      id: 'Demo:Button[1]',
      file: 'screens/Demo.dac',
      line: 7,
      reason: '<missing key>',
    },
  ],
};
const all = (node: Node): Node[] => [node, ...node.children.flatMap(all)];
afterEach(() => vi.unstubAllGlobals());
function setup() {
  const document = {
    body: new Node('body'),
    createElement: (tag: string) => new Node(tag),
    execCommand: vi.fn(() => true),
  };
  const writeText = vi.fn(async (text: string) => {
    void text;
  });
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const container = new Node('div');
  renderFidelity(container as unknown as HTMLElement, report);
  return {
    container,
    document,
    writeText,
    buttons: all(container).filter((n) => n.tag === 'button'),
  };
}

test('renders actual headline, screen counts and safe source text; copies Markdown and file:line', async () => {
  const { container, buttons, writeText } = setup();
  expect(all(container).map((n) => n.textContent)).toContain(
    'Actual fidelity: 50.0% — FAIL (target ≥ 90%)',
  );
  expect(
    all(container)
      .filter((n) => n.tag === 'td')
      .map((n) => n.textContent),
  ).toEqual(['<Demo>', '2', '0', '1', '1', '1', '50.0%']);
  expect(all(container).find((n) => n.tag === 'li')!.textContent).toContain(
    '<missing key>',
  );
  await buttons[0]!.click!();
  expect(writeText).toHaveBeenLastCalledWith(fidelityMarkdown(report));
  await buttons[1]!.click!();
  expect(writeText).toHaveBeenLastCalledWith('screens/Demo.dac:7');
  expect(buttons[1]!.textContent).toBe('Copied');
});

test('uses webview clipboard fallback and reports copy failure', async () => {
  const { document, buttons, writeText } = setup();
  writeText.mockRejectedValue(new Error('Clipboard unavailable'));
  await buttons[1]!.click!();
  expect(document.execCommand).toHaveBeenCalledWith('copy');
  expect(document.body.children[0]!.value).toBe('screens/Demo.dac:7');
  expect(document.body.children[0]!.remove).toHaveBeenCalled();
  document.execCommand.mockReturnValue(false);
  await buttons[0]!.click!();
  expect(buttons[0]!.textContent).toContain('Copy failed');
});
