import type { CompileFile } from '@dac/compiler';
import { readProject } from '@dac/mcp';
import { describe, expect, test } from 'vitest';

import { connect, scripted, use } from './helpers.js';
import { listingFixture, runTask } from './run.js';
import { tasks } from './tasks.js';
import type { Task } from './tasks.js';

const original = readProject(listingFixture);

type Edit = (files: CompileFile[]) => CompileFile[];
const tweak =
  (path: string | undefined, from: string | RegExp, to: string): Edit =>
  (files) => {
    const hit = files.find((f) => f.path === (path ?? mainFile(files)));
    if (!hit) throw new Error(`no ${path}`);
    const source = hit.source.replace(from, to);
    if (source === hit.source) throw new Error(`no match for ${from}`);
    return files.map((f) => (f === hit ? { ...f, source } : f));
  };
const then =
  (...edits: Edit[]): Edit =>
  (files) =>
    edits.reduce((acc, e) => e(acc), files);

/** The file a task's reference writes: the one that is new or changed. */
let currentMain = '';
const mainFile = (files: CompileFile[]) =>
  files.find(
    (f) =>
      f.path === currentMain ||
      !original.some((o) => o.path === f.path && o.source === f.source),
  )!.path;

/** Writes whatever differs from the fixture, the way a model would with update_screen. */
const writes = (files: CompileFile[]) =>
  files
    .filter(
      (f) => !original.some((o) => o.path === f.path && o.source === f.source),
    )
    .map((f) => use('update_screen', { file: f.path, source: f.source }));

const detail = 'screens/ListingDetail.dac';
const hostBlock =
  '    HostCard\n      name: "Meera Rao"\n      since: "Host since 2021"\n\n';

/** Per task: an equivalent-correct variation, wrong results, and the reference plus an unrelated edit. */
const cases: Record<
  string,
  { equivalent: Edit; wrong: Record<string, Edit>; unrelated: Edit }
> = {
  'add-component': {
    equivalent: tweak(
      detail,
      '        icon: bed\n        label: "Pets"',
      '        id: pets\n        icon: bed\n        label: "Pets"',
    ),
    wrong: {
      value: tweak(detail, 'value: "Allowed"', 'value: "Forbidden"'),
      icon: tweak(
        detail,
        'icon: bed\n        label: "Pets"',
        'icon: heart\n        label: "Pets"',
      ),
      'outside the list': then(
        tweak(
          detail,
          '      AttributeRow\n        icon: bed\n        label: "Pets"\n        value: "Allowed"\n',
          '',
        ),
        tweak(
          detail,
          '    Button.primary\n',
          '    AttributeRow\n      icon: bed\n      label: "Pets"\n      value: "Allowed"\n\n    Button.primary\n',
        ),
      ),
    },
    unrelated: tweak(detail, '₹28,000', '₹29,000'),
  },
  'change-variant': {
    equivalent: tweak(
      'screens/ContactSheet.dac',
      'Button.secondary\n',
      'Button.secondary\n        id: cancel\n',
    ),
    wrong: {
      'wrong variant': tweak(
        'screens/ContactSheet.dac',
        'Button.secondary',
        'Button.primary',
      ),
      'other button': then(
        tweak('screens/ContactSheet.dac', 'Button.secondary', 'Button.ghost'),
        tweak('screens/ContactSheet.dac', 'Button.primary', 'Button.secondary'),
      ),
    },
    unrelated: tweak('screens/ContactSheet.dac', '"Meera Rao"', '"Someone"'),
  },
  'add-state': {
    equivalent: then(
      tweak('screens/ContactSheet.dac', 'id: send', 'id: msg'),
      tweak('screens/ContactSheet.dac', /\n {4}send\n/, '\n    msg\n'),
    ),
    wrong: {
      label: tweak(
        'screens/ContactSheet.dac',
        'label: "Message sent"',
        'label: "Wrong text"',
      ),
      'other element': then(
        tweak(
          'screens/ContactSheet.dac',
          'Button.ghost\n',
          'Button.ghost\n        id: other\n',
        ),
        tweak('screens/ContactSheet.dac', /\n {4}send\n/, '\n    other\n'),
      ),
    },
    unrelated: tweak('screens/ContactSheet.dac', '"Meera Rao"', '"Someone"'),
  },
  'add-navigation': {
    equivalent: tweak(
      detail,
      '    HostCard\n      name',
      '    HostCard\n      id: host\n      name',
    ),
    wrong: {
      'wrong action': tweak(
        detail,
        'since: "Host since 2021"\n      on tap: go ContactSheet as sheet',
        'since: "Host since 2021"\n      on tap: back',
      ),
      'wrong presentation': tweak(
        detail,
        'since: "Host since 2021"\n      on tap: go ContactSheet as sheet',
        'since: "Host since 2021"\n      on tap: go ContactSheet',
      ),
    },
    unrelated: tweak(detail, '₹28,000', '₹29,000'),
  },
  'reorder-section': {
    equivalent: tweak(
      detail,
      '    HostCard\n      name',
      '    HostCard\n      id: host\n      name',
    ),
    wrong: {
      'before the nav bar': then(
        tweak(detail, hostBlock, ''),
        tweak(detail, '    NavBar\n', `${hostBlock}    NavBar\n`),
      ),
      unmoved: then(
        tweak(detail, hostBlock, ''),
        tweak(
          detail,
          '    Button.primary\n',
          `${hostBlock}    Button.primary\n`,
        ),
      ),
    },
    unrelated: tweak(detail, '₹28,000', '₹29,000'),
  },
  'variant-compact': {
    equivalent: tweak(
      undefined,
      '    Text.title\n',
      '    Text.title\n      id: price\n',
    ),
    wrong: {
      'also drops the attributes': tweak(
        undefined,
        /^ {4}List\n(?: {6}.*\n)+\n/m,
        '',
      ),
      'keeps the pager': tweak(
        undefined,
        '    Text.title\n',
        '    ImagePager\n      images: [photo-1]\n      ratio: 16:9\n      scroll: horizontal\n      snap: true\n\n    Text.title\n',
      ),
    },
    unrelated: tweak(undefined, '₹28,000', '₹29,000'),
  },
  'variant-host-first': {
    equivalent: tweak(
      undefined,
      '    HostCard\n      name',
      '    HostCard\n      id: host\n      name',
    ),
    wrong: {
      'host stays last': then(
        tweak(undefined, hostBlock, ''),
        tweak(
          undefined,
          '    Button.primary\n',
          `${hostBlock}    Button.primary\n`,
        ),
      ),
      'label unchanged': tweak(
        undefined,
        'label: "Message host"',
        'label: "Contact owner"',
      ),
    },
    unrelated: tweak(undefined, '₹28,000', '₹29,000'),
  },
};

const run = (task: Task, files: CompileFile[]) => {
  currentMain = '';
  return runTask(task, {
    model: scripted([writes(files)]),
    maxSteps: 5,
    connect,
  });
};

test('every task has a case table', () => {
  expect(Object.keys(cases).sort()).toEqual(tasks.map((t) => t.name).sort());
});

for (const task of tasks) {
  describe(task.name, () => {
    const reference = task.reference(original);
    const c = cases[task.name]!;
    const mainPath = reference.find(
      (f) => !original.some((o) => o.path === f.path && o.source === f.source),
    )!.path;
    const on = (edit: Edit) => (files: CompileFile[]) => {
      currentMain = mainPath;
      return edit(files);
    };

    test('the reference result passes', async () => {
      const r = await run(task, reference);
      expect(r.reasons).toEqual([]);
      expect(r.pass).toBe(true);
    });

    test('an equivalent result passes', async () => {
      const r = await run(task, on(c.equivalent)(reference));
      expect(r.reasons).toEqual([]);
      expect(r.pass).toBe(true);
    });

    for (const [label, edit] of Object.entries(c.wrong))
      test(`wrong result fails: ${label}`, async () => {
        const r = await run(task, on(edit)(reference));
        expect(r.reasons.join('\n')).not.toContain('does not compile');
        expect(r.reasons.join('\n')).not.toContain('step limit');
        expect(r.pass).toBe(false);
      });

    test('an unrelated edit on the target screen fails', async () => {
      const r = await run(task, on(c.unrelated)(reference));
      expect(r.reasons.join('\n')).toContain(
        'differs from the expected result',
      );
      expect(r.pass).toBe(false);
    });
  });
}
