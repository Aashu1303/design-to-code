import { formatDiffText, type Change, type ir } from '@dac/compiler';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ErrorOverlay } from './ErrorOverlay.js';
import type { LiveState } from './live.js';
import { presentationOf, profilesFor } from './project.js';
import {
  DeviceFrame,
  diffColor,
  Presenter,
  Screen,
  type DiffMark,
} from './Render.js';
import {
  entryOf,
  parseEntry,
  readSelection,
  validZoom,
  writeSelection,
  type Selection,
} from './selection.js';
import { themeFromTokens } from './tokens.js';

// Prototype interactions: every element with `on tap` / `on longpress` runs
// its action from the IR (spec 6). `go` pushes on the navigation stack (or
// opens a sheet/modal), `back` closes a sheet or pops the stack, `state`
// switches the current screen's state. The stack lives in the URL hash, so
// each move is a history entry and reload keeps it.
export function App({ live }: { live: LiveState | undefined }) {
  const [sel, setSel] = useState<Selection>(() =>
    readSelection(window.location.hash),
  );
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [gitAvailable, setGitAvailable] = useState<boolean>();
  const [comparison, setComparison] = useState<Comparison>();
  const doPush = useRef(false);

  useEffect(() => {
    const hash = writeSelection(sel);
    if (hash !== window.location.hash) {
      window.history[doPush.current ? 'pushState' : 'replaceState'](
        null,
        '',
        hash,
      );
    }
    doPush.current = false;
  }, [sel]);

  useEffect(() => {
    const onPop = () => setSel(readSelection(window.location.hash));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const update = (patch: Partial<Selection>, push = false) => {
    doPush.current = push;
    setSel({ ...sel, ...patch });
  };

  const project = live?.project;
  const theme = useMemo(
    () => ({
      ...themeFromTokens(project?.tokens, sel.mode),
      '--dac-text-fallback': sel.mode === 'dark' ? '#c9d1dc' : '#4a5568',
    }),
    [project, sel.mode],
  );
  const screen: ir.Screen | undefined =
    project?.screens.find((s) => s.name === sel.screen) ?? project?.screens[0];
  const profiles = project && screen ? profilesFor(project, screen) : [];
  const allDevices = sel.profile === 'all' && profiles.length > 1;
  const profile = profiles.find((p) => p.name === sel.profile) ?? profiles[0];
  const state = screen?.states.some((s) => s.name === sel.state)
    ? sel.state
    : undefined;

  const overlayScreen =
    project && sel.overlay
      ? project.screens.find((s) => s.name === sel.overlay!.name)
      : undefined;
  const overlayState = overlayScreen?.states.some(
    (s) => s.name === sel.overlay?.state,
  )
    ? sel.overlay!.state
    : undefined;
  const baseScreenName = screen?.variantOf?.base ?? screen?.name;
  const screenChoices = project?.screens.filter(
    (candidate) =>
      (candidate.variantOf?.base ?? candidate.name) === baseScreenName,
  );
  const hasScreenChoices = (screenChoices?.length ?? 0) > 1;
  const variantChoices = screenChoices?.filter((c) => c.variantOf) ?? [];
  const viewValue =
    state ?? (screen?.variantOf ? `screen:${screen.name}` : 'default');

  useEffect(() => {
    if (!screen) return;
    fetch(`/__dac/history?screen=${encodeURIComponent(screen.name)}`)
      .then((r) => (r.ok ? r.json() : { available: false, entries: [] }))
      .then((data: { available?: boolean; entries?: HistoryEntry[] }) => {
        setGitAvailable(data.available !== false);
        setHistory(data.entries ?? []);
      })
      .catch(() => setHistory([]));
  }, [screen?.name]);

  // Comparison only runs when asked for (a `before`/`after` in the URL), so
  // uncommitted or untracked changes never replace the live preview.
  const compareMode = !!(sel.before || sel.after);
  useEffect(() => {
    setComparison(undefined);
    if (!compareMode) return;
    const query = new URLSearchParams({
      before: sel.before ?? 'HEAD',
      after: sel.after ?? 'WORKTREE',
    });
    fetch(`/__dac/diff?${query}`)
      .then((r) => (r.ok ? r.json() : undefined))
      .then((data) => setComparison(normalizeComparison(data)))
      .catch(() => setComparison(normalizeComparison(undefined)));
  }, [compareMode, sel.before, sel.after]);

  const changes =
    comparison?.changes.filter((change) => change.screen === screen?.name) ??
    [];
  const afterMarks = marksFor(changes, false);
  const beforeMarks = marksFor(changes, true);

  const run = (x: ir.Interaction, inOverlay: boolean) => {
    if (!screen) return;
    const a = x.action;
    if (a.kind === 'go') {
      if (!project?.screens.some((s) => s.name === a.screen)) return;
      if (a.presentation === 'push') {
        update(
          {
            stack: [...sel.stack, entryOf(sel.screen ?? screen.name, state)],
            screen: a.screen,
            state: undefined,
            overlay: undefined,
          },
          true,
        );
      } else {
        update(
          {
            overlay: {
              name: a.screen,
              presentation: a.presentation,
              state: undefined,
            },
          },
          true,
        );
      }
    } else if (a.kind === 'back') {
      if (sel.overlay) {
        update({ overlay: undefined }, true);
      } else if (sel.stack.length > 0) {
        const prev = sel.stack[sel.stack.length - 1]!;
        update({ stack: sel.stack.slice(0, -1), ...parseEntry(prev) }, true);
      }
    } else if (inOverlay) {
      update(
        {
          overlay: {
            ...sel.overlay!,
            state: a.state === 'default' ? undefined : a.state,
          },
        },
        true,
      );
    } else {
      update({ state: a.state === 'default' ? undefined : a.state }, true);
    }
  };

  useEffect(() => {
    if (!sel.overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') update({ overlay: undefined }, true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div style={{ display: 'flex', height: '100vh', font: '14px system-ui' }}>
      <aside
        style={{
          width: 260,
          padding: 12,
          borderRight: '1px solid #ddd',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'auto',
        }}
      >
        {!live && <p>Waiting for the compiler…</p>}
        <label>
          Theme
          <select
            value={sel.mode}
            onChange={(e) =>
              update({ mode: e.target.value as Selection['mode'] })
            }
            style={{ width: '100%' }}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            checked={sel.proto}
            onChange={(e) => update({ proto: e.target.checked })}
          />
          Prototype mode
        </label>
        {project && (
          <nav aria-label="Screens">
            <strong>Screens</strong>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {project.screens.map((s) => (
                <li key={s.name}>
                  <button
                    type="button"
                    aria-current={s === screen}
                    onClick={() =>
                      update({
                        screen: s.name,
                        state: undefined,
                        stack: [],
                        overlay: undefined,
                        before: undefined,
                        after: undefined,
                      })
                    }
                    style={{ fontWeight: s === screen ? 700 : 400 }}
                  >
                    {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {screen && (screen.states.length > 0 || hasScreenChoices) && (
          <label>
            State
            <select
              value={viewValue}
              onChange={(e) => {
                const value = e.target.value;
                if (value === 'default' && screen.variantOf) {
                  update({
                    screen: screen.variantOf.base,
                    state: undefined,
                    stack: [],
                    overlay: undefined,
                  });
                } else if (value.startsWith('screen:')) {
                  update({
                    screen: value.slice('screen:'.length),
                    state: undefined,
                    stack: [],
                    overlay: undefined,
                  });
                } else {
                  update({ state: value === 'default' ? undefined : value });
                }
              }}
              style={{ width: '100%' }}
            >
              <option value="default">default</option>
              {screen.states.map((st) => (
                <option key={st.name} value={st.name}>
                  {st.name}
                </option>
              ))}
              {variantChoices.map((candidate) => (
                <option key={candidate.name} value={`screen:${candidate.name}`}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {screen && (
          <label>
            Profile
            <select
              value={allDevices ? 'all' : profile?.name}
              onChange={(e) => update({ profile: e.target.value })}
              style={{ width: '100%' }}
            >
              {profiles.length > 1 && <option value="all">All devices</option>}
              {profiles.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.viewport.width}×{p.viewport.height})
                </option>
              ))}
            </select>
          </label>
        )}
        {screen && gitAvailable !== false && (
          <section aria-label="History">
            <strong>History</strong>
            {!comparison && history.length === 0 && (
              <p>No commits changed this screen.</p>
            )}
            {history.map((entry) => (
              <button
                type="button"
                key={entry.hash}
                disabled={!entry.compiles}
                onClick={() =>
                  update(
                    { before: entry.parent ?? 'ROOT', after: entry.hash },
                    true,
                  )
                }
                style={{ display: 'block', textAlign: 'left', marginTop: 6 }}
              >
                <b>{entry.short}</b> {entry.subject}
                <small style={{ display: 'block' }}>
                  {entry.date} · {entry.author}
                </small>
                {entry.summary.map((line) => (
                  <small key={line} style={{ display: 'block' }}>
                    {line}
                  </small>
                ))}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                update({ before: 'HEAD', after: 'WORKTREE' }, true)
              }
            >
              Compare working tree
            </button>
          </section>
        )}
        {profiles.length > 0 && (
          <label>
            Zoom
            <select
              value={String(sel.zoom)}
              onChange={(e) =>
                update({ zoom: validZoom(Number(e.target.value)) })
              }
              style={{ width: '100%' }}
            >
              {[0.5, 0.75, 1, 1.25, 1.5].map((z) => (
                <option key={z} value={z}>
                  {Math.round(z * 100)}%
                </option>
              ))}
            </select>
          </label>
        )}
      </aside>
      <main
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 24,
          background: '#eef0f3',
        }}
      >
        {compareMode &&
        (!comparison || !comparison.before || !comparison.after) ? (
          <div>
            <button
              type="button"
              onClick={() =>
                update({ before: undefined, after: undefined }, true)
              }
            >
              Close comparison
            </button>
            {comparison ? (
              <p role="alert">
                {comparison.error ?? 'The selected revision does not compile.'}
              </p>
            ) : (
              <p>Loading comparison…</p>
            )}
          </div>
        ) : compareMode && comparison?.before && comparison.after && profile ? (
          <ComparisonView
            before={comparison.before}
            after={comparison.after}
            screenName={screen?.name ?? ''}
            profile={profile}
            theme={theme}
            state={state ?? ''}
            beforeMarks={beforeMarks}
            afterMarks={afterMarks}
            changes={changes}
            onClose={() =>
              update({ before: undefined, after: undefined }, true)
            }
          />
        ) : (
          screen &&
          profile && (
            <div
              style={{
                display: allDevices ? 'flex' : 'block',
                gap: 24,
                alignItems: 'flex-start',
                width: 'max-content',
              }}
            >
              {(allDevices ? profiles : [profile]).map((deviceProfile) => (
                <div
                  key={deviceProfile.name}
                  style={{ position: 'relative', width: 'max-content' }}
                >
                  <div>
                    <DeviceFrame
                      screen={screen}
                      profile={deviceProfile}
                      theme={theme}
                      state={state}
                      proto={sel.proto}
                      run={(x) => run(x, false)}
                      zoom={allDevices && sel.zoom === 1 ? 0.5 : sel.zoom}
                      inert={!!(sel.overlay && overlayScreen)}
                      presented={
                        sel.overlay
                          ? undefined
                          : presentationOf(project!, screen.name)
                      }
                      overlay={
                        sel.overlay &&
                        overlayScreen &&
                        (() => {
                          const overlayProfiles = profilesFor(
                            project!,
                            overlayScreen,
                          );
                          const overlayProfile =
                            overlayProfiles.find(
                              (candidate) =>
                                candidate.name === deviceProfile.name,
                            ) ??
                            overlayProfiles[0] ??
                            deviceProfile;
                          return (
                            <div
                              role="dialog"
                              aria-modal="true"
                              aria-label={`${overlayScreen.name} on ${deviceProfile.name}`}
                            >
                              <Presenter
                                presentation={sel.overlay.presentation}
                              >
                                <Screen
                                  screen={overlayScreen}
                                  profile={overlayProfile}
                                  theme={theme}
                                  state={overlayState}
                                  proto={sel.proto}
                                  run={(x) => run(x, true)}
                                  presented={sel.overlay.presentation}
                                />
                              </Presenter>
                            </div>
                          );
                        })()
                      }
                      diff={afterMarks}
                    />
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </main>
      {live && <ErrorOverlay diagnostics={live.diagnostics} />}
      <style>{`
        .dac-act { cursor: pointer; }
        .dac-act:hover { outline: 2px solid rgba(59, 130, 246, 0.45); outline-offset: -2px; }
        .dac-act:focus-visible { outline: 2px solid rgb(59, 130, 246); outline-offset: -2px; }
        .dac-act:active { outline-color: rgba(59, 130, 246, 0.8); filter: brightness(0.96); }
      `}</style>
    </div>
  );
}

interface HistoryEntry {
  hash: string;
  short: string;
  date: string;
  author: string;
  subject: string;
  compiles: boolean;
  summary: string[];
  parent?: string;
}

interface Comparison {
  before?: ir.Project;
  after?: ir.Project;
  changes: Change[];
  text: string;
  error?: string;
}

const isProject = (p: unknown): p is ir.Project =>
  !!p && Array.isArray((p as ir.Project).screens);

// The diff endpoint answers compile failures with `{ ok: false, diagnostics }`
// wrappers in place of projects; those and failed requests become an error.
function normalizeComparison(data: unknown): Comparison {
  const d = (data ?? {}) as Partial<Comparison>;
  if (isProject(d.before) && isProject(d.after))
    return {
      before: d.before,
      after: d.after,
      changes: d.changes ?? [],
      text: d.text ?? '',
    };
  return {
    changes: [],
    text: '',
    error: d.error ?? 'Could not compare these revisions.',
  };
}

export function marksFor(
  changes: Change[],
  before: boolean,
): ReadonlyMap<string, DiffMark> {
  const marks = new Map<string, DiffMark>();
  const priority: Record<DiffMark, number> = {
    changed: 1,
    moved: 2,
    removed: 3,
    added: 3,
  };
  for (const change of changes) {
    const id = before
      ? (change.beforeElementId ??
        (change.kind === 'element-removed' ? change.elementId : undefined))
      : change.elementId;
    if (!id) continue;
    const mark: DiffMark =
      change.kind === 'element-added'
        ? 'added'
        : change.kind === 'element-removed'
          ? 'removed'
          : change.kind === 'element-moved'
            ? 'moved'
            : 'changed';
    if ((priority[mark] ?? 0) >= (priority[marks.get(id)!] ?? 0))
      marks.set(id, mark);
  }
  return marks;
}

function ComparisonView({
  before,
  after,
  screenName,
  profile,
  theme,
  state,
  beforeMarks,
  afterMarks,
  changes,
  onClose,
}: {
  before: ir.Project;
  after: ir.Project;
  screenName?: string;
  profile: ir.Profile;
  theme: ReturnType<typeof themeFromTokens>;
  state: string;
  beforeMarks: ReadonlyMap<string, DiffMark>;
  afterMarks: ReadonlyMap<string, DiffMark>;
  changes: Change[];
  onClose: () => void;
}) {
  const beforeScreen = before.screens.find((c) => c.name === screenName);
  const afterScreen = after.screens.find((c) => c.name === screenName);
  const missing = (side: string) => (
    <p data-testid="missing-frame" style={{ margin: 0 }}>
      {screenName} did not exist in the {side} revision.
    </p>
  );
  return (
    <div>
      <button type="button" onClick={onClose}>
        Close comparison
      </button>
      <p>
        <b>Legend:</b> <span style={{ color: diffColor.added }}>added</span> ·{' '}
        <span style={{ color: diffColor.removed }}>removed</span> ·{' '}
        <span style={{ color: diffColor.changed }}>changed</span> ·{' '}
        <span style={{ color: diffColor.moved }}>moved</span>
      </p>
      {changes.length === 0 && <p>No changes</p>}
      <div style={{ display: 'flex', gap: 24 }}>
        <div>
          <strong>Before</strong>
          {beforeScreen ? (
            <DeviceFrame
              screen={beforeScreen}
              profile={profile}
              theme={theme}
              state={state}
              diff={beforeMarks}
            />
          ) : (
            missing('before')
          )}
        </div>
        <div data-testid="after-frame">
          <strong>After</strong>
          {afterScreen ? (
            <DeviceFrame
              screen={afterScreen}
              profile={profile}
              theme={theme}
              state={state}
              diff={afterMarks}
            />
          ) : (
            missing('after')
          )}
        </div>
      </div>
      <div style={{ maxHeight: 180, overflow: 'auto' }}>
        {changes
          .filter((change) => change.elementId)
          .map((change, index) => (
            <button
              type="button"
              key={`${change.path}-${index}`}
              onClick={() =>
                document
                  .querySelector<HTMLElement>('[data-testid="after-frame"]')
                  ?.querySelector<HTMLElement>(
                    `[data-id="${CSS.escape(change.elementId ?? '')}"]`,
                  )
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }
              style={{ display: 'block' }}
            >
              {formatDiffText([change])}
            </button>
          ))}
      </div>
    </div>
  );
}
