import { keywords } from '@dac/compiler';
import type { SourceRange } from '@dac/compiler';

import type { Analysis, Entry } from './analysis.js';

const lower = /^[a-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*$/;
const patterns: Record<Entry['kind'], RegExp> = {
  component: /^[A-Z][A-Za-z0-9]*$/,
  screen: /^[A-Z][A-Za-z0-9]*$/,
  variant: lower,
  state: lower,
  id: lower,
  token: lower,
  profile: new RegExp(
    `^${lower.source.slice(1, -1)}/${lower.source.slice(1, -1)}$`,
  ),
};
const reserved = new Set<string>(keywords);

export interface Place {
  file: string;
  range: SourceRange;
}

const place = (e: Entry): Place => ({ file: e.file, range: e.range });

export function definitions(analysis: Analysis, at: Entry): Place[] {
  return (analysis.byKey.get(at.key) ?? [])
    .filter((e) => e.declaration)
    .map(place);
}

export function references(
  analysis: Analysis,
  at: Entry,
  includeDeclaration: boolean,
): Place[] {
  return (analysis.byKey.get(at.key) ?? [])
    .filter((e) => includeDeclaration || !e.declaration)
    .map(place);
}

/** Why `at` cannot be renamed, or undefined when it can. */
export function renameBlocker(
  analysis: Analysis,
  at: Entry,
): string | undefined {
  if (!definitions(analysis, at).length)
    return `${at.name} has no declaration in this project, so there is nothing to rename.`;
  return undefined;
}

export function checkNewName(
  kind: Entry['kind'],
  name: string,
): string | undefined {
  if (reserved.has(name))
    return `${name} is a keyword and cannot be used as a name.`;
  if (!patterns[kind].test(name)) return `${name} is not a valid ${kind} name.`;
  return undefined;
}

/** Renames every spelling of `at` that the symbol index links to its declaration. */
export function renameEdits(analysis: Analysis, at: Entry): Place[] {
  return references(analysis, at, true);
}
