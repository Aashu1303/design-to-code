import { renderFidelity } from './report-ui.js';
import type { FidelityReport } from './fidelity.js';
import { listScreens, parseBundle } from './index.js';

const source = document.querySelector<HTMLTextAreaElement>('#source')!;
const file = document.querySelector<HTMLInputElement>('#file')!;
const output = document.querySelector<HTMLDivElement>('#output')!;

function showBundle() {
  output.replaceChildren();
  const result = parseBundle(source.value);
  if (!result.success) {
    const errors = document.createElement('pre');
    errors.textContent = result.errors.join('\n');
    output.append(errors);
    return;
  }
  const screens = listScreens(result.bundle);
  const heading = document.createElement('h2');
  heading.textContent = `${screens.length} screens`;
  output.append(heading);
  for (const screen of screens) {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = screen.profiles.length > 0;
    checkbox.disabled = !screen.profiles.length;
    checkbox.value = screen.name;
    checkbox.name = 'screen';
    const item = document.createElement('section');
    const title = document.createElement('h3');
    title.textContent = screen.name;
    const targets = document.createElement('p');
    targets.textContent = `Targets: ${screen.targets.join(', ')}`;
    const profiles = document.createElement('p');
    profiles.textContent = screen.profiles.length
      ? screen.profiles
          .map(
            (profile) =>
              `${profile.name} (${profile.platform}, ${profile.viewport.width} × ${profile.viewport.height})`,
          )
          .join('; ')
      : 'No selected export profiles match this screen.';
    item.append(checkbox, title, targets, profiles);
    output.append(item);
  }
  if (!screens.length) output.append('This bundle has no screens.');
}

document.querySelector('#validate')!.addEventListener('click', showBundle);
file.addEventListener('change', async () => {
  const selected = file.files?.[0];
  if (!selected) return;
  try {
    source.value = await selected.text();
    showBundle();
  } catch {
    output.textContent = 'Could not read the selected file.';
  }
});

const status = document.querySelector<HTMLPreElement>('#status')!;
document.querySelector('#build')!.addEventListener('click', () => {
  const result = parseBundle(source.value);
  if (!result.success) {
    status.textContent = result.errors.join('\n');
    return;
  }
  const screens = [
    ...output.querySelectorAll<HTMLInputElement>(
      'input[name="screen"]:checked',
    ),
  ].map((input) => input.value);
  const page = document.querySelector<HTMLInputElement>('#page')!.value;
  document.querySelector('#fidelity')!.replaceChildren();
  status.textContent = 'Building…';
  parent.postMessage(
    { pluginMessage: { type: 'build', bundle: result.bundle, screens, page } },
    '*',
  );
});
document.querySelector('#flow')!.addEventListener('click', () => {
  const result = parseBundle(source.value);
  if (!result.success) {
    status.textContent = result.errors.join('\n');
    return;
  }
  const page = document.querySelector<HTMLInputElement>('#page')!.value;
  const start = document.querySelector<HTMLInputElement>('#start')!.value;
  document.querySelector('#fidelity')!.replaceChildren();
  status.textContent = 'Exporting flow…';
  parent.postMessage(
    {
      pluginMessage: {
        type: 'flow',
        bundle: result.bundle,
        page,
        start: start.trim() || undefined,
      },
    },
    '*',
  );
});
window.onmessage = (event: MessageEvent) => {
  if (event.source !== parent) return;
  const message: unknown = event.data?.pluginMessage;
  if (
    message &&
    typeof message === 'object' &&
    'type' in message &&
    message.type === 'result' &&
    'message' in message &&
    typeof message.message === 'string'
  ) {
    status.textContent = message.message;
    const container = document.querySelector<HTMLDivElement>('#fidelity')!;
    container.replaceChildren();
    if ('fidelity' in message && message.fidelity)
      renderFidelity(container, message.fidelity as FidelityReport);
  }
};
