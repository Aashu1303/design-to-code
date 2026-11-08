import type { ChangeKind } from '@dac/compiler';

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
  expect: Expectation[];
  /** Extra check on the compiled screens after the run; return a failure reason. */
  verify?: (screens: Record<string, string>) => string | undefined;
}

const has = (screens: Record<string, string>, screen: string, needle: string) =>
  (screens[screen] ?? '').includes(needle);

export const tasks: Task[] = [
  {
    name: 'add-component',
    prompt:
      'On ListingDetail, add one more row to the attributes list, after "Available from": an AttributeRow with icon bed, label "Pets" and value "Allowed".',
    screens: ['ListingDetail'],
    expect: [{ kind: 'element-added', screen: 'ListingDetail', path: 'Pets' }],
  },
  {
    name: 'change-variant',
    prompt:
      'On ContactSheet, make the "Cancel" button a secondary button instead of ghost.',
    screens: ['ContactSheet'],
    expect: [
      { kind: 'variant-changed', screen: 'ContactSheet', path: 'Cancel' },
    ],
  },
  {
    name: 'add-state',
    prompt:
      'On ContactSheet, add a state called "sent" in which the primary button\'s label reads "Message sent".',
    screens: ['ContactSheet'],
    expect: [{ kind: 'state-added', screen: 'ContactSheet', path: 'sent' }],
  },
  {
    name: 'add-navigation',
    prompt:
      'On ListingDetail, tapping the host card should open ContactSheet as a sheet.',
    screens: ['ListingDetail'],
    expect: [
      {
        kind: 'navigation-changed',
        screen: 'ListingDetail',
        path: 'HostCard',
      },
    ],
  },
  {
    name: 'reorder-section',
    prompt: 'On ListingDetail, move the host card above the attributes list.',
    screens: ['ListingDetail'],
    expect: [
      { kind: 'element-moved', screen: 'ListingDetail', path: 'HostCard' },
    ],
  },
  {
    name: 'variant-compact',
    prompt:
      'Create a screen variant `ListingDetail.compact` that extends ListingDetail, in the new file screens/ListingDetail.compact.dac. It is the same as ListingDetail but without the image pager.',
    screens: ['ListingDetail.compact'],
    expect: [{ kind: 'screen-added', screen: 'ListingDetail.compact' }],
    verify: (s) =>
      s['ListingDetail.compact'] === undefined
        ? 'screen ListingDetail.compact missing'
        : has(s, 'ListingDetail.compact', '"ImagePager"')
          ? 'compact variant still has the ImagePager'
          : has(s, 'ListingDetail.compact', '"HostCard"')
            ? undefined
            : 'compact variant lost the rest of the screen',
  },
  {
    name: 'variant-host-first',
    prompt:
      'Create a screen variant `ListingDetail.hostfirst` that extends ListingDetail, in the new file screens/ListingDetail.hostfirst.dac. The host card comes right after the nav bar, and the primary button says "Message host".',
    screens: ['ListingDetail.hostfirst'],
    expect: [{ kind: 'screen-added', screen: 'ListingDetail.hostfirst' }],
    verify: (s) =>
      s['ListingDetail.hostfirst'] === undefined
        ? 'screen ListingDetail.hostfirst missing'
        : has(s, 'ListingDetail.hostfirst', 'Message host')
          ? undefined
          : 'primary button label not changed to "Message host"',
  },
];
