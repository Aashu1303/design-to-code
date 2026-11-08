import type { ir } from '@dac/compiler';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ErrorOverlay } from './ErrorOverlay.js';
import type { LiveState } from './live.js';
import { profilesFor } from './project.js';
import { DeviceFrame, Screen } from './Render.js';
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
    () => themeFromTokens(project?.tokens, sel.mode),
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
  const viewValue =
    state ?? (screen?.variantOf ? `screen:${screen.name}` : 'default');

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
                if (value.startsWith('screen:')) {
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
              {screenChoices?.map((candidate) => (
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
        {screen && profile && (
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
                            style={{
                              position: 'absolute',
                              inset: 0,
                              zIndex: 1,
                            }}
                          >
                            <div
                              data-testid="scrim"
                              style={{
                                position: 'absolute',
                                inset: 0,
                                background: 'rgba(0, 0, 0, 0.42)',
                              }}
                            />
                            <div
                              style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems:
                                  sel.overlay.presentation === 'sheet'
                                    ? 'flex-end'
                                    : 'center',
                              }}
                            >
                              <Screen
                                screen={overlayScreen}
                                profile={overlayProfile}
                                theme={theme}
                                state={overlayState}
                                proto={sel.proto}
                                run={(x) => run(x, true)}
                              />
                            </div>
                          </div>
                        );
                      })()
                    }
                  />
                </div>
              </div>
            ))}
          </div>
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
