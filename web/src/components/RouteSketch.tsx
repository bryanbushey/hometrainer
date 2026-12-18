import { useMemo } from 'react';
import { decodePolyline, projectRoute } from '@/lib/polyline';

/** Route drawn as a single line from an encoded polyline. No map tiles, no API keys. */
export function RouteSketch({ polyline, height = 150, title = 'Route' }: { polyline: string; height?: number; title?: string }) {
  const width = 320;
  const { path, start, end } = useMemo(() => projectRoute(decodePolyline(polyline), width, height, 12), [polyline, height]);
  if (!path) return null;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ height }} role="img" aria-label={title} preserveAspectRatio="xMidYMid meet">
      <path d={path} fill="none" stroke="var(--chart-muted)" strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
      <path d={path} fill="none" stroke="var(--chart-ink)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {start && <circle cx={start[0]} cy={start[1]} r={5} fill="var(--accent)" stroke="var(--card-bg)" strokeWidth={2} />}
      {end && <circle cx={end[0]} cy={end[1]} r={3} fill="var(--chart-ink)" />}
    </svg>
  );
}
