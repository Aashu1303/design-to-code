import type { ChangeKind, CompileFile } from '@dac/compiler';

export interface Expectation {
  kind: ChangeKind;
  screen: string;
  /** Substring of the change path, matched case-insensitively. */
  path?: string;
}

export interface Task {
  name: string;
  prompt: string;
  /** Screens the model may change; changes anywhere else are unexpected. */
  screens: string[];
  /** Diff records that must appear (kind, screen, path substring). */
  expect: Expectation[];
  /** The canonical edit. The run passes only if the task's screens compile to the same IR as this result (ids aside). */
  reference: (files: CompileFile[]) => CompileFile[];
}

const source = (files: CompileFile[], path: string) => {
  const f = files.find((x) => x.path === path);
  if (!f) throw new Error(`fixture lacks ${path}`);
  return f.source;
};
const replaceIn = (
  files: CompileFile[],
  path: string,
  from: string | RegExp,
  to: string,
) => {
  const before = source(files, path);
  const after = before.replace(from, to);
  if (after === before) throw new Error(`${path} has no match for ${from}`);
  return files.map((f) => (f.path === path ? { path, source: after } : f));
};
const withFile = (files: CompileFile[], path: string, text: string) => [
  ...files.filter((f) => f.path !== path),
  { path, source: text },
];

const detail = 'screens/ListingDetail.dac';
const contact = 'screens/ContactSheet.dac';
const hostBlock =
  '    HostCard\n      name: "Meera Rao"\n      since: "Host since 2021"\n\n';

/** ListingDetail as a replacement-tree variant: no targets, no states (both inherited). */
const variantOf = (files: CompileFile[], name: string) =>
  source(files, detail)
    .replace(
      'screen ListingDetail\n',
      `screen ListingDetail.${name} extends ListingDetail\n`,
    )
    .replace(/ {2}targets:.*\n/, '')
    .replace(/\n {2}state saved[^]*$/, '\n');

export const tasks: Task[] = [
  {
    name: 'add-component',
    prompt:
      'On ListingDetail, add one more row to the attributes list, after "Available from": an AttributeRow with icon bed, label "Pets" and value "Allowed".',
    screens: ['ListingDetail'],
    expect: [{ kind: 'element-added', screen: 'ListingDetail', path: 'Pets' }],
    reference: (files) =>
      replaceIn(
        files,
        detail,
        '        value: "1 Dec"\n',
        '        value: "1 Dec"\n      AttributeRow\n        icon: bed\n        label: "Pets"\n        value: "Allowed"\n',
      ),
  },
  {
    name: 'change-variant',
    prompt:
      'On ContactSheet, make the "Cancel" button a secondary button instead of ghost.',
    screens: ['ContactSheet'],
    expect: [{ kind: 'variant-changed', screen: 'ContactSheet' }],
    reference: (files) =>
      replaceIn(files, contact, 'Button.ghost', 'Button.secondary'),
  },
  {
    name: 'add-state',
    prompt:
      'On ContactSheet, add a state called "sent" in which the primary button\'s label reads "Message sent".',
    screens: ['ContactSheet'],
    expect: [{ kind: 'state-added', screen: 'ContactSheet', path: 'sent' }],
    reference: (files) =>
      withFile(
        files,
        contact,
        source(files, contact).replace(
          '      Button.primary\n',
          '      Button.primary\n        id: send\n',
        ) + '\n  state sent\n    send\n      label: "Message sent"\n',
      ),
  },
  {
    name: 'add-navigation',
    prompt:
      'On ListingDetail, tapping the host card should open ContactSheet as a sheet.',
    screens: ['ListingDetail'],
    expect: [{ kind: 'navigation-changed', screen: 'ListingDetail' }],
    reference: (files) =>
      replaceIn(
        files,
        detail,
        '      since: "Host since 2021"\n',
        '      since: "Host since 2021"\n      on tap: go ContactSheet as sheet\n',
      ),
  },
  {
    name: 'reorder-section',
    prompt: 'On ListingDetail, move the host card above the attributes list.',
    screens: ['ListingDetail'],
    expect: [{ kind: 'element-moved', screen: 'ListingDetail' }],
    reference: (files) =>
      replaceIn(
        replaceIn(files, detail, hostBlock, ''),
        detail,
        '    List\n      id: attributes',
        `${hostBlock}    List\n      id: attributes`,
      ),
  },
  {
    name: 'variant-compact',
    prompt:
      'Create a screen variant `ListingDetail.compact` that extends ListingDetail, in the new file screens/ListingDetail.compact.dac. It is the same as ListingDetail but without the image pager.',
    screens: ['ListingDetail.compact'],
    expect: [{ kind: 'screen-added', screen: 'ListingDetail.compact' }],
    reference: (files) =>
      withFile(
        files,
        'screens/ListingDetail.compact.dac',
        variantOf(files, 'compact').replace(
          /^ {4}ImagePager\n(?: {6}.*\n)+\n/m,
          '',
        ),
      ),
  },
  {
    name: 'variant-host-first',
    prompt:
      'Create a screen variant `ListingDetail.hostfirst` that extends ListingDetail, in the new file screens/ListingDetail.hostfirst.dac. The host card comes right after the nav bar, and the primary button says "Message host".',
    screens: ['ListingDetail.hostfirst'],
    expect: [{ kind: 'screen-added', screen: 'ListingDetail.hostfirst' }],
    reference: (files) =>
      withFile(
        files,
        'screens/ListingDetail.hostfirst.dac',
        variantOf(files, 'hostfirst')
          .replace(hostBlock, '')
          .replace('    ImagePager\n', `${hostBlock}    ImagePager\n`)
          .replace('label: "Contact owner"', 'label: "Message host"'),
      ),
  },
];
