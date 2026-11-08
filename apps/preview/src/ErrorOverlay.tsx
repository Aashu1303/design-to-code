import type { Diagnostic } from '@dac/compiler';

export function ErrorOverlay({ diagnostics }: { diagnostics: Diagnostic[] }) {
  const errors = diagnostics.filter((d) => d.severity === 'error');
  if (errors.length === 0) return null;
  return (
    <div
      role="alert"
      aria-label="Compile errors"
      style={{
        position: 'fixed',
        inset: 'auto 16px 16px auto',
        maxWidth: 560,
        maxHeight: '60vh',
        overflow: 'auto',
        padding: 12,
        borderRadius: 8,
        background: '#2b0d0d',
        color: '#ffe3e3',
        font: '13px ui-monospace, monospace',
        boxShadow: '0 4px 24px rgba(0, 0, 0, 0.35)',
      }}
    >
      <strong>
        {errors.length} compile error{errors.length === 1 ? '' : 's'}. Showing
        the last good render.
      </strong>
      {errors.map((d, i) => (
        <section key={i} style={{ marginTop: 10 }}>
          <div>
            {d.file}:{d.line}:{d.column} <b>{d.code}</b>
          </div>
          <div>{d.message}</div>
          <div style={{ opacity: 0.8 }}>Hint: {d.hint}</div>
        </section>
      ))}
    </div>
  );
}
