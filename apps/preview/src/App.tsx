import type { ir } from '@dac/compiler';
import { useEffect, useMemo, useState } from 'react';

import { ErrorOverlay } from './ErrorOverlay.js';
import type { LiveState } from './live.js';
import { profilesFor } from './project.js';
import { Screen } from './Render.js';
import { readSelection, writeSelection, type Selection } from './selection.js';
import { themeFromTokens } from './tokens.js';

export function App({ live }: { live: LiveState | undefined }) {
  const [sel, setSel] = useState<Selection>(() =>
    readSelection(window.location.hash),
  );
  const update = (patch: Partial<Selection>) => setSel({ ...sel, ...patch });

  const project = live?.project;
  const theme = useMemo(
    () => themeFromTokens(project?.tokens, sel.mode),
    [project, sel.mode],
  );
  const screen: ir.Screen | undefined =
    project?.screens.find((s) => s.name === sel.screen) ?? project?.screens[0];
  const profiles = project && screen ? profilesFor(project, screen) : [];
  const profile = profiles.find((p) => p.name === sel.profile) ?? profiles[0];
  const state = screen?.states.some((s) => s.name === sel.state)
    ? sel.state
    : undefined;

  useEffect(() => {
    const hash = writeSelection(sel);
    if (hash !== window.location.hash)
      window.history.replaceState(null, '', hash);
  }, [sel]);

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
        {project && (
          <nav aria-label="Screens">
            <strong>Screens</strong>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {project.screens.map((s) => (
                <li key={s.name}>
                  <button
                    type="button"
                    aria-current={s === screen}
                    onClick={() => update({ screen: s.name, state: undefined })}
                    style={{ fontWeight: s === screen ? 700 : 400 }}
                  >
                    {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {screen && screen.states.length > 0 && (
          <label>
            State
            <select
              value={state ?? 'default'}
              onChange={(e) =>
                update({
                  state:
                    e.target.value === 'default' ? undefined : e.target.value,
                })
              }
              style={{ width: '100%' }}
            >
              <option value="default">default</option>
              {screen.states.map((st) => (
                <option key={st.name} value={st.name}>
                  {st.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {profiles.length > 0 && (
          <label>
            Profile
            <select
              value={profile?.name}
              onChange={(e) => update({ profile: e.target.value })}
              style={{ width: '100%' }}
            >
              {profiles.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.viewport.width}×{p.viewport.height})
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
          <Screen
            screen={screen}
            profile={profile}
            theme={theme}
            state={state}
          />
        )}
      </main>
      {live && <ErrorOverlay diagnostics={live.diagnostics} />}
    </div>
  );
}
