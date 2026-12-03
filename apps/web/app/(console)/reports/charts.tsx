"use client";

import { useEffect, useState } from "react";

export const CHART_PALETTE = [
  "#FF6600",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
  "#64748B",
];

export interface ChartDatum {
  label: string;
  value: number;
  /** Pre-formatted value shown to the reader, e.g. "Rs. 12,500" or "42 t". */
  display: string;
}

function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 40);
    return () => window.clearTimeout(t);
  }, []);
  return mounted;
}

/* ------------------------------------------------------------------ */
/* Horizontal bar chart                                                */
/* ------------------------------------------------------------------ */

export function BarChart({ data, hint }: { data: ChartDatum[]; hint?: string }) {
  const mounted = useMounted();
  const max = data.reduce((m, d) => Math.max(m, d.value), 0);

  return (
    <div>
      {data.length === 0 || max <= 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">No data in this period yet.</p>
      ) : (
        <div className="space-y-3">
          {data.map((d, i) => {
            const pct = max > 0 ? Math.max(2, (d.value / max) * 100) : 0;
            return (
              <div key={`${d.label}-${i}`} title={`${d.label}: ${d.display}`}>
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <span className="text-xs font-semibold text-gray-700 truncate">{d.label}</span>
                  <span className="text-xs font-bold text-gray-900 whitespace-nowrap">{d.display}</span>
                </div>
                <div className="h-3.5 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: mounted ? `${pct}%` : "0%",
                      backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length],
                    }}
                  >
                    <title>{`${d.label}: ${d.display}`}</title>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {hint && <p className="text-[11px] text-gray-400 mt-3">How to read this: {hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Donut chart (SVG stroke-dasharray segments)                         */
/* ------------------------------------------------------------------ */

export function DonutChart({
  data,
  centreLabel,
  hint,
}: {
  data: ChartDatum[];
  centreLabel: string;
  hint?: string;
}) {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  const size = 180;
  const stroke = 26;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  let acc = 0;
  const segments = data
    .filter((d) => d.value > 0)
    .map((d, i) => {
      const frac = total > 0 ? d.value / total : 0;
      const seg = { datum: d, frac, start: acc, color: CHART_PALETTE[i % CHART_PALETTE.length] };
      acc += frac;
      return seg;
    });

  return (
    <div>
      {total <= 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">No data in this period yet.</p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Donut chart">
              <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F1F2F5" strokeWidth={stroke} />
              {segments.map((s, i) => {
                const gap = segments.length > 1 ? 2 : 0;
                const len = Math.max(0, s.frac * c - gap);
                return (
                  <circle
                    key={`${s.datum.label}-${i}`}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={stroke}
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={-s.start * c}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  >
                    <title>{`${s.datum.label}: ${s.datum.display} (${Math.round(s.frac * 100)}%)`}</title>
                  </circle>
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Total</span>
              <span className="text-base font-extrabold text-gray-900 leading-tight">{centreLabel}</span>
            </div>
          </div>
          <ul className="space-y-1.5 w-full min-w-0">
            {segments.map((s, i) => (
              <li key={`${s.datum.label}-legend-${i}`} className="flex items-center gap-2 text-xs">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="font-medium text-gray-700 truncate">{s.datum.label}</span>
                <span className="ml-auto font-bold text-gray-900 whitespace-nowrap">{s.datum.display}</span>
                <span className="text-gray-400 whitespace-nowrap">({Math.round(s.frac * 100)}%)</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {hint && <p className="text-[11px] text-gray-400 mt-3">How to read this: {hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Line chart (SVG polyline of daily buckets)                          */
/* ------------------------------------------------------------------ */

export function LineChart({ data, hint }: { data: ChartDatum[]; hint?: string }) {
  const width = 640;
  const height = 210;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const max = data.reduce((m, d) => Math.max(m, d.value), 0);

  const points = data.map((d, i) => {
    const x = data.length <= 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW;
    const y = max > 0 ? padT + innerH - (d.value / max) * innerH : padT + innerH;
    return { d, x, y };
  });
  const polyline = points.map((p) => `${p.x},${p.y}`).join(" ");
  const labelEvery = Math.max(1, Math.ceil(data.length / 6));

  return (
    <div>
      {data.length === 0 || max <= 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">No dated records in this period yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[420px]"
            role="img"
            aria-label="Line chart"
          >
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <line
                key={f}
                x1={padL}
                x2={width - padR}
                y1={padT + innerH * (1 - f)}
                y2={padT + innerH * (1 - f)}
                stroke="#EEF0F3"
                strokeWidth={1}
              />
            ))}
            {points.length > 1 && (
              <polyline points={polyline} fill="none" stroke="#FF6600" strokeWidth={2.5} strokeLinejoin="round" />
            )}
            {points.map((p, i) => (
              <g key={`${p.d.label}-${i}`}>
                <circle cx={p.x} cy={p.y} r={4} fill="#FF6600" stroke="#fff" strokeWidth={1.5}>
                  <title>{`${p.d.label}: ${p.d.display}`}</title>
                </circle>
                {i % labelEvery === 0 && (
                  <text
                    x={p.x}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize={10}
                    fill="#9CA3AF"
                  >
                    {p.d.label}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      )}
      {hint && <p className="text-[11px] text-gray-400 mt-3">How to read this: {hint}</p>}
    </div>
  );
}
