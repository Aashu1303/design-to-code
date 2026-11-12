import console from 'node:console';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { components, parseTag, versionOf } from './releases.mjs';
const [component, version, ...extra] = process.argv.slice(2);
const tag = `${component}-v${version}`;
parseTag(tag);
if (extra.length) throw new Error('Usage: pnpm release <component> <version>');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
if (git('status', '--porcelain'))
  throw new Error('Release requires a clean working tree.');
if (git('tag', '--list', tag)) throw new Error(`${tag} already exists.`);
const config = components[component];
const changelog = `${config.directory}/CHANGELOG.md`;
const old = readFileSync(changelog, 'utf8');
if (!/^## Unreleased\s*$/m.test(old))
  throw new Error('Missing Unreleased section.');
if (config.versions.some((file) => versionOf(file) === version))
  throw new Error('Choose a new version.');
const updates = config.versions.map((file) => {
  const text = readFileSync(file, 'utf8');
  return [
    file,
    file.endsWith('.json')
      ? JSON.stringify({ ...JSON.parse(text), version }, null, 2) + '\n'
      : text.replace(/^version = "[^"]+"/m, `version = "${version}"`),
  ];
});
updates.push([
  changelog,
  old.replace(
    /^## Unreleased[ \t]*$/m,
    `## Unreleased\n\n## ${version} - ${new Date().toISOString().slice(0, 10)}`,
  ),
]);
if (component === 'zed') {
  const lock = 'packages/zed/Cargo.lock';
  updates.push([
    lock,
    readFileSync(lock, 'utf8').replace(
      /(name = "dac"\nversion = )"[^"]+"/,
      `$1"${version}"`,
    ),
  ]);
}
// Figma's plugin manifest schema has no version field; package.json is authoritative.
const originals = updates.map(([file]) => [file, readFileSync(file, 'utf8')]);
for (const [file, text] of updates) writeFileSync(file, text);
// Run the suite on the bumped versions before anything is committed or tagged.
try {
  execFileSync('pnpm', ['test'], { stdio: 'inherit' });
} catch {
  for (const [file, text] of originals) writeFileSync(file, text);
  throw new Error('Tests failed on the bumped version; nothing was committed.');
}
git('add', '--', ...updates.map(([file]) => file));
git('commit', '-m', `release(${component}): v${version}`);
git('tag', '-a', tag, '-m', `${config.title} v${version}`);
console.log(
  `Created ${tag}. To publish: git push origin HEAD refs/tags/${tag}`,
);
