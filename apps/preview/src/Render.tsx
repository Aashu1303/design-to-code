import { ir } from '@dac/compiler';
import { Fragment, type CSSProperties } from 'react';

import { axisOf, primitiveStyle, sizing, snaps, type Axis } from './layout.js';
import type { Theme } from './tokens.js';

interface NodeProps {
  el: ir.Element;
  parent: Axis;
  snapChild?: boolean;
}

const divider: CSSProperties = {
  alignSelf: 'stretch',
  flex: 'none',
  borderTop: '1px solid var(--dac-color-border, rgba(0, 0, 0, 0.12))',
};

function Children({ el }: { el: ir.Element }) {
  const axis = axisOf(el.type);
  const snap = snaps(el);
  const list = el.type === 'List';
  const empty = el.props.empty?.value;
  if (list && el.children.length === 0 && empty?.kind === 'component')
    return <Node el={empty.element} parent={axis} />;
  const d = el.props.divider?.value;
  const lines = list && d?.kind === 'bool' && d.value;
  return el.children.map((c, i) => (
    <Fragment key={c.id}>
      {lines && i > 0 && <div role="separator" style={divider} />}
      <Node el={c} parent={axis} snapChild={snap} />
    </Fragment>
  ));
}

const label = (el: ir.Element) =>
  el.variant ? `${el.type}.${el.variant}` : el.type;

function hint(el: ir.Element): string | undefined {
  for (const p of Object.values(el.props))
    if (p.value.kind === 'string') return p.value.value;
  return undefined;
}

function Placeholder({ el, parent, snapChild }: NodeProps) {
  const text = hint(el);
  return (
    <div
      data-id={el.id}
      data-component={label(el)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: 6,
        border: '1px dashed #8a94a6',
        borderRadius: 4,
        boxSizing: 'border-box',
        font: '11px/1.3 ui-monospace, monospace',
        color: '#4a5568',
        ...(snapChild && { scrollSnapAlign: 'start' }),
        ...sizing(el, parent),
      }}
    >
      <span>
        {label(el)}
        {text !== undefined && ` "${text}"`}
      </span>
      {el.children.map((c) => (
        <Node key={c.id} el={c} parent="column" />
      ))}
    </div>
  );
}

export function Node(props: NodeProps) {
  const { el, parent, snapChild } = props;
  if (el.kind !== 'primitive') return <Placeholder {...props} />;
  const style = primitiveStyle(el, parent);
  if (snapChild) style.scrollSnapAlign = 'start';
  return (
    <div data-id={el.id} data-primitive={el.type} style={style}>
      {el.type !== 'Space' && <Children el={el} />}
    </div>
  );
}

interface ScreenProps {
  screen: ir.Screen;
  profile: ir.Profile;
  theme: Theme;
  state?: string | undefined;
}

// The device frame: the profile's viewport, safe areas as padding, theme
// variables in scope. Top-level elements stack;
// like any element they hug unless they say `width: fill`.
export function Screen({ screen, profile, theme, state }: ScreenProps) {
  const { viewport, safeArea } = profile;
  return (
    <div
      data-testid="viewport"
      data-profile={profile.name}
      style={{
        ...theme,
        width: viewport.width,
        height: viewport.height,
        paddingTop: safeArea.top,
        paddingBottom: safeArea.bottom,
        paddingLeft: safeArea.leading,
        paddingRight: safeArea.trailing,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        overflow: 'auto',
        background: 'var(--dac-color-background, #fff)',
        font: 'var(--dac-type-body, 16px/1.5 system-ui, sans-serif)',
      }}
    >
      {(state ? ir.applyState(screen, state) : screen.elements).map((el) => (
        <Node key={el.id} el={el} parent="column" />
      ))}
    </div>
  );
}
