import type { ir } from '@dac/compiler';
import { useMemo, useState, type ChangeEvent } from 'react';

import { loadProject, profilesFor } from './project.js';
import { Screen } from './Render.js';
import type { Source } from './sources.js';
import { themeFromTokens } from './tokens.js';

const readJson = async (files: FileList | null) =>
  Promise.all(
    [...(files ?? [])].map(async (f) => JSON.parse(await f.text()) as unknown),
  );

export function App({ sources }: { sources: Source[] }) {
  const [source, setSource] = useState<Source | undefined>(sources[0]);
  const [screenName, setScreenName] = useState<string>();
  const [profileName, setProfileName] = useState<string>();
  const [readError, setReadError] = useState<string>();

  const loaded = useMemo(() => source && loadProject(source.ir), [source]);
  const theme = useMemo(() => themeFromTokens(source?.tokens ?? []), [source]);
  const project = loaded?.ok ? loaded.project : undefined;
  const screen: ir.Screen | undefined =
    project?.screens.find((s) => s.name === screenName) ?? project?.screens[0];
  const profiles = project && screen ? profilesFor(project, screen) : [];
  const profile = profiles.find((p) => p.name === profileName) ?? profiles[0];

  const pick = (s: Source | undefined) => {
    setSource(s);
    setScreenName(undefined);
    setReadError(undefined);
  };
  const onIr = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const [json] = await readJson(e.target.files);
      pick({ name: file.name, ir: json, tokens: source?.tokens ?? [] });
    } catch (err) {
      setReadError(`${file.name}: ${String(err)}`);
    }
  };
  const onTokens = async (e: ChangeEvent<HTMLInputElement>) => {
    try {
      const tokens = await readJson(e.target.files);
      if (source) setSource({ ...source, tokens });
    } catch (err) {
      setReadError(`tokens: ${String(err)}`);
    }
  };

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
        <label>
          Project
          <select
            value={source?.name ?? ''}
            onChange={(e) =>
              pick(sources.find((s) => s.name === e.target.value))
            }
            style={{ width: '100%' }}
          >
            {source && !sources.includes(source) && (
              <option value={source.name}>{source.name}</option>
            )}
            {sources.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Open IR file <input type="file" accept=".json" onChange={onIr} />
        </label>
        <label>
          Token files{' '}
          <input type="file" accept=".json" multiple onChange={onTokens} />
        </label>
        {readError && <p role="alert">{readError}</p>}
        {loaded && !loaded.ok && (
          <div role="alert">
            <strong>Invalid IR</strong>
            <ul>
              {loaded.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        {project && (
          <nav aria-label="Screens">
            <strong>Screens</strong>
            <ul style={{ listStyle: 'none', padding: 0 }}>
              {project.screens.map((s) => (
                <li key={s.name}>
                  <button
                    type="button"
                    aria-current={s === screen}
                    onClick={() => setScreenName(s.name)}
                    style={{ fontWeight: s === screen ? 700 : 400 }}
                  >
                    {s.name}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {profiles.length > 0 && (
          <label>
            Profile
            <select
              value={profile?.name}
              onChange={(e) => setProfileName(e.target.value)}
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
          <Screen screen={screen} profile={profile} theme={theme} />
        )}
      </main>
    </div>
  );
}
