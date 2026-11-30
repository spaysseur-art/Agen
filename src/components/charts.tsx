/** Petits graphiques SVG sans dépendance. */
export function BarChart({ data, height = 140, color = "#1f7a5c", format = (v: number) => String(v) }: { data: { label: string; value: number }[]; height?: number; color?: string; format?: (v: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 100 / data.length;
  return (
    <div>
      <svg viewBox={`0 0 100 ${height / 3}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
        {data.map((d, i) => {
          const h = (d.value / max) * (height / 3 - 6);
          return (
            <g key={i}>
              <rect x={i * w + w * 0.18} y={height / 3 - h} width={w * 0.64} height={Math.max(h, d.value ? 0.6 : 0)} rx={1} fill={color} opacity={i === data.length - 1 ? 1 : 0.55}>
                <title>{`${d.label} : ${format(d.value)}`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex text-[10px] text-zinc-400">
        {data.map((d, i) => <span key={i} className="flex-1 truncate text-center">{d.label}</span>)}
      </div>
    </div>
  );
}

export function Sparkline({ values, color = "#1f7a5c", height = 36 }: { values: number[]; color?: string; height?: number }) {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${30 - (v / max) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="w-full" style={{ height }}>
      <polyline points={`0,32 ${pts} 100,32`} fill={color} opacity={0.08} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Funnel({ steps }: { steps: { label: string; value: number; color: string }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <div className="space-y-2">
      {steps.map((s) => (
        <div key={s.label} className="flex items-center gap-3 text-xs">
          <span className="w-24 shrink-0 text-zinc-500">{s.label}</span>
          <div className="h-5 flex-1 overflow-hidden rounded bg-zinc-100">
            <div className="flex h-full items-center rounded px-2 font-medium text-white transition-all" style={{ width: `${Math.max(6, (s.value / max) * 100)}%`, background: s.color }}>{s.value}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
