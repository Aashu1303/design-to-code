// Bundled fixtures. A project's theme comes from the DTCG files next to its
// IR: fixtures/<name>/ir/*.ir.json reads fixtures/<name>/ds/tokens/*.json.
// Vite hot-reloads these, so editing a token file re-themes the preview.
const irFiles = import.meta.glob<unknown>('../../../fixtures/*/ir/*.ir.json', {
  eager: true,
  import: 'default',
});
const tokenFiles = import.meta.glob<unknown>(
  '../../../fixtures/*/ds/tokens/*.json',
  { eager: true, import: 'default' },
);

export interface Source {
  name: string;
  ir: unknown;
  tokens: unknown[];
}

const fixtureOf = (path: string) => path.split('/fixtures/')[1]?.split('/')[0];

export const bundled: Source[] = Object.entries(irFiles).map(([path, ir]) => {
  const fixture = fixtureOf(path);
  return {
    name: path.slice(path.indexOf('fixtures/')),
    ir,
    tokens: Object.entries(tokenFiles)
      .filter(([p]) => fixtureOf(p) === fixture)
      .map(([, t]) => t),
  };
});
