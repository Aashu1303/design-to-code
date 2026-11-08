import type { ir } from '@dac/compiler';
import type { CSSProperties } from 'react';

import { cssVar } from './tokens.js';

export type Axis = 'column' | 'row';

const align: Record<string, CSSProperties['alignItems']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
};
const justify: Record<string, CSSProperties['justifyContent']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
};

const keyword = (v: ir.Value | undefined) =>
  v?.kind === 'enum' ? v.value : undefined;
const token = (v: ir.Value | undefined) =>
  v?.kind === 'token' ? cssVar(v.category, v.name) : undefined;

export const axisOf = (type: string): Axis =>
  type === 'Row' ? 'row' : 'column';

// `width`/`height` (spec 5): `fill` grows along the parent's main axis and
// stretches across it; a size token is a fixed length; `hug` (the default) is
// `fit-content`, which keeps the intrinsic size even under `align: stretch`.
function size(
  value: ir.Value | undefined,
  dim: 'width' | 'height',
  parent: Axis,
): CSSProperties {
  const t = token(value);
  if (t) return { [dim]: t, flexShrink: 0 };
  if (keyword(value) !== 'fill') return { [dim]: 'fit-content' };
  const main = (dim === 'width') === (parent === 'row');
  return main
    ? {
        flexGrow: 1,
        flexBasis: 0,
        [dim === 'width' ? 'minWidth' : 'minHeight']: 0,
      }
    : { alignSelf: 'stretch' };
}

// Native and composed components have no layout of their own in the preview
// (their look comes from Figma, decision 0006). Without an explicit width they
// span a column parent like most library components; in a Row they hug.
export function componentSizing(el: ir.Element, parent: Axis): CSSProperties {
  const base = sizing(el, parent);
  // A filling placeholder grows from its own label width, so siblings sized by
  // their (wide) placeholder labels cannot squeeze it to nothing.
  if (keyword(el.props.width?.value) === 'fill' && parent === 'row')
    return { ...base, flexBasis: 'auto' };
  if (el.props.width !== undefined) return base;
  // In a Row the placeholder may shrink so a row never overflows the screen.
  return parent === 'column'
    ? { ...base, width: undefined, alignSelf: 'stretch' }
    : { ...base, minWidth: 0, flexShrink: 1 };
}

export function sizing(el: ir.Element, parent: Axis): CSSProperties {
  return {
    ...size(el.props.width?.value, 'width', parent),
    ...size(el.props.height?.value, 'height', parent),
  };
}

export function primitiveStyle(el: ir.Element, parent: Axis): CSSProperties {
  const p = (name: string) => el.props[name]?.value;
  if (el.type === 'Space') {
    const s = token(p('size'));
    return { flex: 'none', [parent === 'row' ? 'width' : 'height']: s };
  }
  const dir = axisOf(el.type);
  const style: CSSProperties = {
    display: 'flex',
    flexDirection: dir,
    alignItems: align[keyword(p('align')) ?? 'start'],
    justifyContent: justify[keyword(p('justify')) ?? 'start'],
    boxSizing: 'border-box',
    ...sizing(el, parent),
  };
  const gap = token(p('gap'));
  if (gap) style.gap = gap;
  const padding = token(p('padding'));
  if (padding) style.padding = padding;
  const scroll = keyword(p('scroll'));
  if (scroll === 'horizontal' || scroll === 'vertical') {
    const x = scroll === 'horizontal';
    style.overflowX = x ? 'auto' : 'hidden';
    style.overflowY = x ? 'hidden' : 'auto';
    if (snaps(el)) style.scrollSnapType = `${x ? 'x' : 'y'} mandatory`;
  }
  const overflow = keyword(p('overflow'));
  if (overflow === 'scroll' && !style.overflowY) {
    style.overflowY = 'auto';
    style.overflowX = 'hidden';
  }
  if (overflow === 'scroll' && !style.scrollSnapType && snaps(el))
    style.scrollSnapType = 'y mandatory';
  if (overflow === 'clip') style.overflow = 'hidden';
  return style;
}

export function snaps(el: ir.Element): boolean {
  const snap = el.props.snap?.value;
  const scroll = keyword(el.props.scroll?.value);
  const dir =
    scroll === 'horizontal' || scroll === 'vertical'
      ? scroll
      : keyword(el.props.overflow?.value) === 'scroll'
        ? 'vertical'
        : undefined;
  return snap?.kind === 'bool' && snap.value && !!dir;
}

// `scroll`/`snap` work on primitives and on native pagers (ImagePager) alike:
// a `scroll: horizontal|vertical` element scrolls, `snap: true` snaps children.
export function scrollStyle(el: ir.Element): CSSProperties {
  const scroll = keyword(el.props.scroll?.value);
  if (scroll !== 'horizontal' && scroll !== 'vertical') return {};
  const x = scroll === 'horizontal';
  const style: CSSProperties = {
    overflowX: x ? 'auto' : 'hidden',
    overflowY: x ? 'hidden' : 'auto',
  };
  if (snaps(el)) style.scrollSnapType = `${x ? 'x' : 'y'} mandatory`;
  return style;
}
