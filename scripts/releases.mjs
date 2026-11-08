import { readFileSync } from 'node:fs';
export const components = {
  vscode: {
    title: 'VS Code / Cursor extension',
    directory: 'packages/vscode',
    versions: ['packages/vscode/package.json'],
    asset: (v) => `packages/vscode/dac-vscode-${v}.vsix`,
  },
  'figma-plugin': {
    title: 'Figma plugin',
    directory: 'packages/figma-plugin',
    versions: ['packages/figma-plugin/package.json'],
    asset: (v) => `dist/dac-figma-plugin-${v}.zip`,
  },
  zed: {
    title: 'Zed extension',
    directory: 'packages/zed',
    versions: ['packages/zed/extension.toml', 'packages/zed/Cargo.toml'],
    asset: (v) => `dist/dac-zed-${v}.tar.gz`,
  },
  cli: {
    title: 'CLI',
    directory: 'packages/dist-cli',
    versions: ['packages/dist-cli/package.json'],
    asset: (v) => `dist/dac-cli-${v}.tgz`,
  },
};
export function versionOf(file) {
  const text = readFileSync(file, 'utf8');
  return file.endsWith('.json')
    ? JSON.parse(text).version
    : text.match(/^version = "([^"]+)"/m)?.[1];
}
export function parseTag(tag) {
  const match =
    /^(vscode|figma-plugin|zed|cli)-v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(
      tag,
    );
  if (!match) throw new Error(`Invalid component release tag: ${tag}`);
  return { component: match[1], version: tag.slice(match[1].length + 2) };
}
export function validateTag(tag) {
  const { component, version } = parseTag(tag);
  for (const file of components[component].versions)
    if (versionOf(file) !== version)
      throw new Error(
        `${file}: expected version ${version}, found ${versionOf(file)}`,
      );
  if (component === 'figma-plugin') {
    const manifest = JSON.parse(
      readFileSync('packages/figma-plugin/manifest.json', 'utf8'),
    );
    if (manifest.version !== undefined && manifest.version !== version)
      throw new Error('Figma manifest version mismatch');
  }
  return { component, version, ...components[component] };
}
export function notes(component, version) {
  const text = readFileSync(
    `${components[component].directory}/CHANGELOG.md`,
    'utf8',
  );
  const section = text
    .split(/^## /m)
    .find((s) => s.startsWith(`${version} - `));
  if (!section)
    throw new Error(`Missing dated changelog section for ${version}`);
  const body = section.slice(section.indexOf('\n') + 1).trim();
  if (!body) throw new Error(`Changelog section ${version} is empty`);
  return body + '\n';
}
