/**
 * Categorical series colors, in fixed order (never by rank). Validated on the
 * panel surface for lightness band, colorblind separation and contrast; the
 * status colors (ok / warn / bad) are reserved for states and never used here.
 */
export const SERIES = ['rgb(var(--chart-1))', 'rgb(var(--chart-2))', 'rgb(var(--chart-3))'] as const;

export const CHART_INK = {
  grid: 'rgb(var(--border))',
  axis: 'rgb(var(--muted-foreground))',
  surface: 'rgb(var(--card))',
} as const;
