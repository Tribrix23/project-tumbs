"use client";

import { useId } from "react";

type Item = { label: string; count: number };
const number = new Intl.NumberFormat("en-PH");

function axis(max: number) {
  const raw = Math.max(1, max) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map(n => n * magnitude).find(n => n >= raw)!);
  const ceiling = Math.max(step, Math.ceil(max / step) * step);
  return { ceiling, ticks: Array.from({ length: Math.round(ceiling / step) + 1 }, (_, i) => i * step) };
}

function statusColor(label: string) {
  if (/completed|returned|approved/i.test(label)) return "#16766d";
  if (/rejected|declined/i.test(label)) return "#b34e46";
  if (/pending|hold/i.test(label)) return "#a87823";
  return "#376186";
}

/** Count charts share a zero baseline; exact values remain available without hover. */
export function AnalyticsChart({ items, title, monthly = false, status = false, emptyMessage = "No records match this date range." }: {
  items: Item[]; title: string; monthly?: boolean; status?: boolean; emptyMessage?: string;
}) {
  const id = useId();
  if (!items.length) return <p className="py-12 text-center text-sm text-slate-600">{emptyMessage}</p>;
  const plotted = monthly ? items : [...items].sort((a, b) => b.count - a.count);
  const { ceiling, ticks } = axis(Math.max(...plotted.map(item => item.count)));
  const total = plotted.reduce((sum, item) => sum + item.count, 0);
  const width = monthly ? Math.max(1000, plotted.length * 64 + 72) : 680;
  const height = monthly ? 330 : Math.max(200, plotted.length * 48 + 62);
  const left = monthly ? 52 : 220;
  const right = width - 54;
  const top = 32;
  const bottom = height - (monthly ? 64 : 38);
  const plotWidth = right - left;
  const plotHeight = bottom - top;
  return (
    <figure className="min-w-0">
      <div tabIndex={0} role="region" aria-label={`${title}. Scroll horizontally to see the full chart.`} className="overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-[#376186]">
        <svg role="img" aria-labelledby={`${id}-title ${id}-description`} viewBox={`0 0 ${width} ${height}`} style={{ minWidth: monthly ? width : 480, ...(monthly ? { height: 330 } : {}) }} className="block w-full text-slate-600">
          <title id={`${id}-title`}>{title}</title>
          <desc id={`${id}-description`}>{plotted.map(item => `${item.label}: ${number.format(item.count)}`).join("; ")}. Counts start at zero.</desc>
          {ticks.map(tick => {
            const x = left + tick / ceiling * plotWidth;
            const y = bottom - tick / ceiling * plotHeight;
            return monthly ? <g key={tick}>
              <line x1={left} x2={right} y1={y} y2={y} stroke="#e2e8f0" />
              <text x={left - 12} y={y + 4} textAnchor="end" fill="currentColor" fontSize="12">{number.format(tick)}</text>
            </g> : <g key={tick}>
              <line x1={x} x2={x} y1={top - 8} y2={bottom} stroke="#e2e8f0" />
              <text x={x} y={bottom + 22} textAnchor="middle" fill="currentColor" fontSize="12">{number.format(tick)}</text>
            </g>;
          })}
          {plotted.map((item, index) => {
            const slot = plotWidth / plotted.length;
            const x = left + slot * (index + 0.5);
            const y = bottom - item.count / ceiling * plotHeight;
            const rowY = top + index * 48;
            const fill = status ? statusColor(item.label) : "#376186";
            return <g key={`${item.label}-${index}`}>
              <title>{`${item.label}: ${number.format(item.count)}`}</title>
              {monthly ? <>
                <rect x={x - Math.min(34, slot * 0.6) / 2} y={y} width={Math.min(34, slot * 0.6)} height={bottom - y} rx="3" fill={fill} />
                <text x={x} y={y - 8} textAnchor="middle" fill="#132337" fontSize="12" fontWeight="600">{number.format(item.count)}</text>
                <text x={x} y={bottom + 23} textAnchor="middle" fill="currentColor" fontSize="12">{item.label.split(" ")[0]}</text>
                <text x={x} y={bottom + 41} textAnchor="middle" fill="currentColor" fontSize="11">{item.label.split(" ").slice(1).join(" ")}</text>
              </> : <>
                <text x={left - 14} y={rowY + 17} textAnchor="end" fill="#132337" fontSize="13">{item.label.length > 29 ? `${item.label.slice(0, 27)}…` : item.label}</text>
                <rect x={left} y={rowY} width={item.count / ceiling * plotWidth} height="26" rx="3" fill={fill} />
                <text x={left + item.count / ceiling * plotWidth + 8} y={rowY + 18} fill="#132337" fontSize="13" fontWeight="600">{number.format(item.count)}</text>
              </>}
            </g>;
          })}
          <line x1={left} x2={monthly ? right : left} y1={monthly ? bottom : top - 8} y2={bottom} stroke="#94a3b8" />
        </svg>
      </div>
      <figcaption className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
        <span>{monthly ? "Monthly record count · scroll horizontally for longer timelines" : "Record count · sorted from highest to lowest"}</span>
        <span className="tabular-nums">{number.format(total)} plotted records</span>
      </figcaption>
      <details className="mt-3 text-xs text-slate-600">
        <summary className="w-fit cursor-pointer rounded py-1 font-medium focus-visible:outline-2">View exact chart data</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left tabular-nums"><caption className="sr-only">{title}</caption>
            <thead className="sticky top-0 bg-white"><tr><th className="p-2">{monthly ? "Month" : "Group"}</th><th className="p-2 text-right">Count</th></tr></thead>
            <tbody>{plotted.map(item => <tr key={item.label} className="border-t border-slate-100"><th className="p-2 font-normal">{item.label}</th><td className="p-2 text-right">{number.format(item.count)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
