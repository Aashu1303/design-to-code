import { ir } from '@dac/compiler';
import {
  Fragment,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useRef,
} from 'react';

import type { Presentation } from './project.js';
import {
  axisOf,
  componentSizing,
  primitiveStyle,
  snaps,
  scrollStyle,
  type Axis,
} from './layout.js';
import { surface, type Theme } from './tokens.js';

type Run = (x: ir.Interaction) => void;
export type DiffMark = 'added' | 'removed' | 'changed' | 'moved';
export const diffColor: Record<DiffMark, string> = {
  added: '#16a34a',
  removed: '#dc2626',
  changed: '#d97706',
  moved: '#2563eb',
};

interface NodeProps {
  el: ir.Element;
  parent: Axis;
  snapChild?: boolean | undefined;
  proto?: boolean | undefined;
  run?: Run | undefined;
  diff?: ReadonlyMap<string, DiffMark> | undefined;
}

const divider: CSSProperties = {
  alignSelf: 'stretch',
  flex: 'none',
  borderTop: `1px solid ${surface.border}`,
};

function Children({
  el,
  proto,
  run,
  diff,
}: Omit<NodeProps, 'parent' | 'snapChild'>) {
  const axis = axisOf(el.type);
  const snap = snaps(el);
  const list = el.type === 'List';
  const empty = el.props.empty?.value;
  if (list && el.children.length === 0 && empty?.kind === 'component')
    return (
      <Node
        el={empty.element}
        parent={axis}
        proto={proto}
        run={run}
        diff={diff}
      />
    );
  const d = el.props.divider?.value;
  const lines = list && d?.kind === 'bool' && d.value;
  return el.children.map((c, i) => (
    <Fragment key={c.id}>
      {lines && i > 0 && <div role="separator" style={divider} />}
      <Node
        el={c}
        parent={axis}
        snapChild={snap}
        proto={proto}
        run={run}
        diff={diff}
      />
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
    proto && run
      ? el.interactions.find((i) => i.trigger === t && !i.part)
      : undefined;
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
    ...(!tap &&
      long && {
        onKeyDown: (e: KeyboardEvent) => {
          if (e.target !== e.currentTarget || !['Enter', ' '].includes(e.key))
            return;
          e.preventDefault();
          e.stopPropagation();
          run!(long);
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

function PartButton({
  el,
  part,
  proto,
  run,
}: {
  el: ir.Element;
  part: string;
  proto: boolean | undefined;
  run: Run | undefined;
}) {
  const handlers = useInteractions(
    {
      ...el,
      interactions: el.interactions
        .filter((i) => i.part === part)
        .map((i) => ({ trigger: i.trigger, action: i.action, span: i.span })),
    },
    proto,
    run ? (i) => run({ ...i, part }) : undefined,
  );
  return (
    <button
      type="button"
      disabled={!proto}
      // A part never lets a press reach the component's own bare action.
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      {...handlers}
    >
      {part}
    </button>
  );
}

function Placeholder({ el, parent, snapChild, proto, run, diff }: NodeProps) {
  const text = hint(el);
  const handlers = useInteractions(el, proto, run);
  const snap = snaps(el);
  return (
    <div
      data-id={el.id}
      data-component={label(el)}
      data-diff={diff?.get(el.id)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: 6,
        border: `1px dashed ${surface.border}`,
        borderRadius: 4,
        boxSizing: 'border-box',
        font: '11px/1.3 ui-monospace, monospace',
        color: surface.text,
        ...(snapChild && { scrollSnapAlign: 'start' }),
        ...componentSizing(el, parent),
        ...scrollStyle(el),
        ...(diff?.has(el.id) && {
          outline: `3px solid ${diffColor[diff.get(el.id)!]}`,
          outlineOffset: -3,
        }),
      }}
      {...handlers}
    >
      <span style={{ display: 'block', overflowWrap: 'break-word' }}>
        {label(el)
          .split('.')
          .map((part, i) => (
            <Fragment key={i}>
              {i > 0 && (
                <>
                  .<wbr />
                </>
              )}
              {part}
            </Fragment>
          ))}
      </span>
      {text !== undefined && (
        <>
          {' '}
          <span style={{ display: 'block', overflowWrap: 'break-word' }}>
            "{text}"
          </span>
        </>
      )}
      {[
        ...new Set(el.interactions.flatMap((i) => (i.part ? [i.part] : []))),
      ].map((part) => (
        <PartButton key={part} el={el} part={part} proto={proto} run={run} />
      ))}
      {el.children.map((c) => (
        <Node
          key={c.id}
          el={c}
          parent="column"
          snapChild={snap}
          proto={proto}
          run={run}
          diff={diff}
        />
      ))}
    </div>
  );
}

export function Node(props: NodeProps) {
  const { el, parent, snapChild, proto, run, diff } = props;
  const handlers = useInteractions(el, proto, run);
  if (el.kind !== 'primitive') return <Placeholder {...props} />;
  const style = primitiveStyle(el, parent);
  if (snapChild) style.scrollSnapAlign = 'start';
  return (
    <div
      data-id={el.id}
      data-primitive={el.type}
      data-diff={diff?.get(el.id)}
      style={{
        ...style,
        ...(diff?.has(el.id) && {
          outline: `3px solid ${diffColor[diff.get(el.id)!]}`,
          outlineOffset: -3,
        }),
      }}
      {...handlers}
    >
      {el.type !== 'Space' && (
        <Children el={el} proto={proto} run={run} diff={diff} />
      )}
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
  /** Drawn as the flow presents it: a bottom sheet or a centred modal, sized to its content. */
  presented?: Presentation | undefined;
  diff?: ReadonlyMap<string, DiffMark> | undefined;
}

/** A dimmed device-sized backdrop with `content` anchored like a sheet or modal. */
export function Presenter({
  presentation,
  children,
}: {
  presentation: Presentation;
  children: ReactNode;
}) {
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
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
          alignItems: presentation === 'sheet' ? 'flex-end' : 'center',
        }}
      >
        {children}
      </div>
    </div>
  );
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
  overlay,
  presented,
  diff,
}: ScreenProps & {
  zoom?: number;
  inert?: boolean;
  overlay?: ReactNode;
}) {
  const rounded = profile.platform !== 'web';
  const chrome = profile.platform === 'web' ? 28 : 0;
  const frameWidth = profile.viewport.width * zoom;
  const frameHeight = profile.viewport.height * zoom;
  const framePadding = profile.platform === 'web' ? 8 : 10;
  return (
    <div
      data-testid="device-frame"
      data-platform={profile.platform}
      data-profile={profile.name}
      role="group"
      aria-label={`${profile.name} preview`}
      tabIndex={0}
      style={{
        width: frameWidth + framePadding * 2 + 2,
        overflow: 'auto',
        padding: framePadding,
        border: '1px solid #9aa3b2',
        borderRadius: rounded ? 24 : 4,
        background: profile.platform === 'web' ? '#d9dde5' : '#202631',
        boxSizing: 'border-box',
      }}
    >
      {profile.platform === 'web' && (
        <div
          data-testid="browser-chrome"
          style={{
            height: chrome,
            boxSizing: 'border-box',
            padding: '6px 10px',
            marginBottom: 6,
            borderRadius: 4,
            background: '#f7f8fa',
            color: '#667085',
            fontSize: 11,
          }}
        >
          dac://preview/{screen.name}
        </div>
      )}
      <div
        data-testid="screen-scale"
        inert={inert}
        tabIndex={0}
        aria-label={`${screen.name} scroll region`}
        style={{
          position: 'relative',
          width: frameWidth,
          height: frameHeight,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: profile.viewport.width,
            height: profile.viewport.height,
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            ...theme,
            background: surface.background,
          }}
        >
          <div inert={inert}>
            {presented ? (
              <Presenter presentation={presented}>
                <Screen
                  screen={screen}
                  profile={profile}
                  theme={theme}
                  state={state}
                  proto={proto}
                  run={run}
                  diff={diff}
                  presented={presented}
                />
              </Presenter>
            ) : (
              <Screen
                screen={screen}
                profile={profile}
                theme={theme}
                state={state}
                proto={proto}
                run={run}
                diff={diff}
              />
            )}
          </div>
          {profile.platform !== 'web' && profile.safeArea.top > 0 && (
            <div
              data-testid="status-bar"
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: '0 0 auto',
                height: profile.safeArea.top,
                width: profile.viewport.width,
                background: 'rgba(0, 0, 0, 0.06)',
              }}
            />
          )}
          {profile.platform !== 'web' && profile.safeArea.bottom > 0 && (
            <div
              data-testid="home-indicator"
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 'auto 0 0',
                height: profile.safeArea.bottom,
                width: profile.viewport.width,
                background: 'rgba(0, 0, 0, 0.06)',
              }}
            />
          )}
          {overlay}
        </div>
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
  presented,
  diff,
}: ScreenProps) {
  const { viewport, safeArea } = profile;
  const box: CSSProperties = presented
    ? {
        width:
          presented === 'sheet'
            ? viewport.width
            : Math.round(viewport.width * 0.85),
        maxHeight: Math.round(viewport.height * 0.9),
        paddingTop: 0,
        paddingBottom: presented === 'sheet' ? safeArea.bottom : 0,
        borderRadius: presented === 'sheet' ? '16px 16px 0 0' : 16,
      }
    : {
        width: viewport.width,
        height: viewport.height,
        paddingTop: safeArea.top,
        paddingBottom: safeArea.bottom,
      };
  return (
    <div
      data-testid="viewport"
      data-profile={profile.name}
      data-screen={screen.name}
      data-state={state}
      data-presented={presented}
      style={{
        ...theme,
        ...box,
        paddingLeft: safeArea.leading,
        paddingRight: safeArea.trailing,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        overflow: 'auto',
        position: 'relative',
        background: surface.background,
        font: 'var(--dac-type-body, 16px/1.5 system-ui, sans-serif)',
      }}
    >
      {(state ? ir.applyState(screen, state) : screen.elements).map((el) => (
        <Node
          key={el.id}
          el={el}
          parent="column"
          proto={proto}
          run={run}
          diff={diff}
        />
      ))}
    </div>
  );
}
