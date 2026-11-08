import {
  fidelityHeadline,
  fidelityMarkdown,
  groupFidelityEntries,
  fidelityGroupText,
  type FidelityReport,
} from './fidelity.js';

// Clipboard API is unavailable in some Figma webviews; retain the user-gesture copy path.
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    document.body.append(input);
    input.select();
    try {
      if (!document.execCommand('copy')) throw new Error('Copy failed');
    } finally {
      input.remove();
    }
  }
}
export function renderFidelity(container: HTMLElement, report: FidelityReport) {
  const element = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text: string,
  ) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const copyButton = (label: string, value: string) => {
    const button = element('button', label);
    button.type = 'button';
    button.addEventListener('click', async () => {
      try {
        await copy(value);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Copy failed — select text to copy';
      }
    });
    return button;
  };
  container.append(element('h2', fidelityHeadline(report)));
  container.append(
    element(
      'p',
      `${report.elements} elements: ${report.native} native, ${report.composed} composed, ${report.primitives} primitives. ${report.instances} instances; ${report.placeholders} placeholders. Component share excludes primitives. Unmapped props can remain on real instances; see gaps below.`,
    ),
  );
  container.append(
    copyButton('Copy report as Markdown', fidelityMarkdown(report)),
  );
  const table = document.createElement('table');
  const head = document.createElement('thead');
  const headers = document.createElement('tr');
  for (const name of [
    'Screen',
    'Native',
    'Composed',
    'Primitives',
    'Instances',
    'Placeholders',
    'Share',
  ]) {
    const th = element('th', name);
    th.scope = 'col';
    headers.append(th);
  }
  head.append(headers);
  table.append(head);
  const body = document.createElement('tbody');
  for (const screen of report.screens) {
    const row = document.createElement('tr');
    for (const value of [
      screen.screen,
      screen.native,
      screen.composed,
      screen.primitives,
      screen.instances,
      screen.placeholders,
      screen.share === null ? 'N/A' : `${(screen.share * 100).toFixed(1)}%`,
    ])
      row.append(element('td', String(value)));
    body.append(row);
  }
  table.append(body);
  container.append(table);
  for (const kind of ['blocking', 'property-gap'] as const) {
    container.append(
      element(
        'h3',
        kind === 'blocking' ? 'Unmapped elements (blocking)' : 'Property gaps',
      ),
    );
    const groups = groupFidelityEntries(
      report.unmapped.filter((u) => u.kind === kind),
    );
    const list = document.createElement('ul');
    for (const group of groups) {
      const location = `${group.file}:${group.line}`;
      const li = element('li', fidelityGroupText(group));
      li.append(copyButton(location, location));
      list.append(li);
    }
    container.append(groups.length ? list : element('p', 'None.'));
  }
}
