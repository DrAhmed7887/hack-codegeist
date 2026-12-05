// Design tokens copied from web/demo.html :root (see DESIGN_SPEC.md).
export const T = {
  ink: '#111827',
  muted: '#374151',
  bg: '#f8fafc',
  card: '#ffffff',
  line: '#1f2937',
  accent: '#0b4f9c',
  bad: '#9b1c1c',
  badbg: '#fde8e8',
  ok: '#14532d',
  okbg: '#dcfce7',
  warn: '#7c2d12',
  warnbg: '#ffedd5',
  font: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
} as const;

/** Evidence must stay above this y so the caption plate never covers it. */
export const SAFE_BOTTOM = 880;
