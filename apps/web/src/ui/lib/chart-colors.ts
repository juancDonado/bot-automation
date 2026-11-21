/**
 * Categorical series colors, in fixed order (never by rank). Validated on the
 * panel surface for lightness band, colorblind separation and contrast; the
 * status colors (ok / warn / bad) are reserved for states and never used here.
 */
export const SERIES = ['rgb(var(--chart-1))', 'rgb(var(--chart-2))', 'rgb(var(--chart-3))'] as const;

/** Bottom stop of the bar gradients of the first two series (the mockup's violet→indigo, cyan→blue). */
export const SERIES_END = ['rgb(var(--chart-1-end))', 'rgb(var(--chart-2-end))'] as const;

export const CHART_INK = {
  grid: 'rgb(var(--line))',
  axis: 'rgb(var(--muted))',
  surface: 'rgb(var(--panel))',
} as const;
