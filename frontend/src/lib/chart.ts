/** Shared Recharts axis styling: recessive hairline axes, ticks in the secondary text ink. */
export const axisProps = {
  stroke: 'var(--chart-axis)',
  tick: { fill: 'var(--nx-fg-muted)', fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: 'var(--chart-axis)' },
} as const
