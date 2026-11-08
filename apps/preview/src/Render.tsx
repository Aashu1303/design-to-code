import { ir } from '@dac/compiler';
import {
  Fragment,
  type CSSProperties,
  type KeyboardEvent,
  type SyntheticEvent,
  useEffect,
  useRef,
} from 'react';

import {
  axisOf,
  primitiveStyle,
  sizing,
  snaps,
  scrollStyle,
  type Axis,
} from './layout.js';
import type { Theme } from './tokens.js';

type Run = (x: ir.Interaction) => void;

interface NodeProps {
  el: ir.Element;
  parent: Axis;
  snapChild?: boolean | undefined;
  proto?: boolean | undefined;
  run?: Run | undefined;
}

const divider: CSSProperties = {
  alignSelf: 'stretch',
  flex: 'none',
  borderTop: '1px solid var(--dac-color-border, rgba(0, 0, 0, 0.12))',
};

function Children({ el, proto, run }: Omit<NodeProps, 'parent' | 'snapChild'>) {
  const axis = axisOf(el.type);
  const snap = snaps(el);
  const list = el.type === 'List';
  const empty = el.props.empty?.value;
  if (list && el.children.length === 0 && empty?.kind === 'component')
    return <Node el={empty.element} parent={axis} proto={proto} run={run} />;
  const d = el.props.divider?.value;
  const lines = list && d?.kind === 'bool' && d.value;
  return el.children.map((c, i) => (
    <Fragment key={c.id}>
      {lines && i > 0 && <div role="separator" style={divider} />}
      <Node el={c} parent={axis} snapChild={snap} proto={proto} run={run} />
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

const LONGPRESS_MS = 500;

// `on tap` fires on click; `on longpress` after 500 ms pressed, and also on
// contextmenu (right-click on desktop, long-press on touch) when the timer
// has not fired first, so tests and trackpads can drive it too.
function useInteractions(
  el: ir.Element,
  proto: boolean | undefined,
  run: Run | undefined,
) {
  const fired = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const trigger = (t: ir.Interaction['trigger']) =>
    proto && run ? el.interactions.find((i) => i.trigger === t) : undefined;
  const tap = trigger('tap');
  const long = trigger('longpress');
  if (!tap && !long) return {};
  const stop = () => window.clearTimeout(timer.current);
  return {
    role: 'button',
    tabIndex: 0,
    className: 'dac-act',
    ...(tap && {
      onClick: (e: SyntheticEvent) => {
        // the innermost element with a tap wins; outer ones do not also fire
        e.stopPropagation();
        if (fired.current) {
          fired.current = false;
          return;
        }
        run!(tap);
      },
      onKeyDown: (e: KeyboardEvent) => {
        if (e.target !== e.currentTarget) return;
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        run!(tap);
      },
    }),
    ...(long && {
      onPointerDown: (e: SyntheticEvent) => {
        e.stopPropagation();
        fired.current = false;
        stop();
        timer.current = window.setTimeout(() => {
          fired.current = true;
          run!(long);
        }, LONGPRESS_MS);
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onContextMenu: (e: SyntheticEvent) => {
        e.preventDefault();
        e.stopPropagation();
        stop();
        if (!fired.current) run!(long);
        fired.current = false;
      },
    }),
  };
}

function Placeholder({ el, parent, snapChild, proto, run }: NodeProps) {
  const text = hint(el);
  const handlers = useInteractions(el, proto, run);
  const snap = snaps(el);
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
        ...scrollStyle(el),
      }}
      {...handlers}
    >
      <span>
        {label(el)}
        {text !== undefined && ` "${text}"`}
      </span>
      {el.children.map((c) => (
        <Node
          key={c.id}
          el={c}
          parent="column"
          snapChild={snap}
          proto={proto}
          run={run}
        />
      ))}
    </div>
  );
}

export function Node(props: NodeProps) {
  const { el, parent, snapChild, proto, run } = props;
  const handlers = useInteractions(el, proto, run);
  if (el.kind !== 'primitive') return <Placeholder {...props} />;
  const style = primitiveStyle(el, parent);
  if (snapChild) style.scrollSnapAlign = 'start';
  return (
    <div data-id={el.id} data-primitive={el.type} style={style} {...handlers}>
      {el.type !== 'Space' && <Children el={el} proto={proto} run={run} />}
    </div>
  );
}

interface ScreenProps {
  screen: ir.Screen;
  profile: ir.Profile;
  theme: Theme;
  state?: string | undefined;
  proto?: boolean | undefined;
  run?: Run | undefined;
}

export function DeviceFrame({
  screen,
  profile,
  theme,
  state,
  proto,
  run,
  zoom = 1,
  inert = false,
}: ScreenProps & { zoom?: number; inert?: boolean }) {
  const rounded = profile.platform !== 'web';
  return (
    <div
      data-testid="device-frame"
      data-platform={profile.platform}
      data-profile={profile.name}
      style={{
        width: profile.viewport.width * zoom,
        maxWidth: '100%',
        overflow: 'auto',
        padding: profile.platform === 'web' ? 8 : 10,
        border: '1px solid #9aa3b2',
        borderRadius: rounded ? 24 : 4,
        background: profile.platform === 'web' ? '#d9dde5' : '#202631',
        boxSizing: 'border-box',
      }}
    >
      <div
        inert={inert}
        style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
      >
        <Screen
          screen={screen}
          profile={profile}
          theme={theme}
          state={state}
          proto={proto}
          run={run}
        />
      </div>
    </div>
  );
}

// The device frame: the profile's viewport, safe areas as padding, theme
// variables in scope. Top-level elements stack;
// like any element they hug unless they say `width: fill`.
export function Screen({
  screen,
  profile,
  theme,
  state,
  proto,
  run,
}: ScreenProps) {
  const { viewport, safeArea } = profile;
  return (
    <div
      data-testid="viewport"
      data-profile={profile.name}
      data-screen={screen.name}
      data-state={state}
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
        <Node key={el.id} el={el} parent="column" proto={proto} run={run} />
      ))}
    </div>
  );
}
