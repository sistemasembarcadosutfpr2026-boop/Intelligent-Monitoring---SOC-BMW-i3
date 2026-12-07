import { useState } from 'react';
import type { EvaluatedSeriesPoint } from '../types/telemetry';

interface TelemetryChartsProps {
  series: EvaluatedSeriesPoint[];
  currentTime_s: number;
}

export function TelemetryCharts({ series, currentTime_s }: TelemetryChartsProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 h-64 flex items-center justify-center text-sm text-slate-500">
        Carregando série temporal do ciclo de condução...
      </div>
    );
  }

  const width = 920;
  const socH = 220;
  const errH = 140;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;

  const maxT = series[series.length - 1].tempo_s || 1;
  const xOf = (t: number) => padL + (t / maxT) * plotW;
  const ySocOf = (soc: number) =>
    padT + (1 - Math.max(0, Math.min(100, soc)) / 100) * (socH - padT - padB);
  const yErrOf = (err: number) => {
    const clamped = Math.max(-30, Math.min(30, err));
    return padT + ((30 - clamped) / 60) * (errH - padT - padB);
  };

  const pathRef = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.tempo_s).toFixed(1)} ${ySocOf(p.SOC_ref).toFixed(1)}`)
    .join(' ');
  const pathRf = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.tempo_s).toFixed(1)} ${ySocOf(p.SOC_RF).toFixed(1)}`)
    .join(' ');
  const pathElm = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.tempo_s).toFixed(1)} ${ySocOf(p.SOC_ELM).toFixed(1)}`)
    .join(' ');

  const pathErrRf = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.tempo_s).toFixed(1)} ${yErrOf(p.erro_RF).toFixed(1)}`)
    .join(' ');
  const pathErrElm = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.tempo_s).toFixed(1)} ${yErrOf(p.erro_ELM).toFixed(1)}`)
    .join(' ');

  const cursorX = xOf(Math.min(maxT, Math.max(0, currentTime_s)));
  const activePoint =
    hoverIdx !== null
      ? series[hoverIdx]
      : series.reduce((prev, curr) =>
          Math.abs(curr.tempo_s - currentTime_s) < Math.abs(prev.tempo_s - currentTime_s)
            ? curr
            : prev
        );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Curvas SOC vs Tempo &amp; Erro Residual em Tempo Real
          </h3>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            t = {activePoint.tempo_s.toFixed(0)} s · CSV: {activePoint.SOC_ref.toFixed(2)}% · RF:{' '}
            {activePoint.SOC_RF.toFixed(2)}% (Δ {activePoint.erro_RF >= 0 ? '+' : ''}
            {activePoint.erro_RF.toFixed(2)}%) · ELM: {activePoint.SOC_ELM.toFixed(2)}%
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-blue-600 inline-block" aria-hidden="true" />
            SOC_ref (CSV)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-emerald-600 inline-block" aria-hidden="true" />
            RF Predito
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-0.5 border-t-2 border-dashed border-amber-600 inline-block"
              aria-hidden="true"
            />
            ELM Baseline
          </span>
        </div>
      </div>

      <div
        className="space-y-1 cursor-crosshair select-none"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
          setHoverIdx(Math.round(ratio * (series.length - 1)));
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <svg viewBox={`0 0 ${width} ${socH}`} className="w-full h-auto">
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = ySocOf(tick);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#E2E8F0" />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                >
                  {tick}%
                </text>
              </g>
            );
          })}
          <path d={pathElm} fill="none" stroke="#D97706" strokeWidth="1.3" strokeDasharray="4 3" />
          <path d={pathRef} fill="none" stroke="#2563EB" strokeWidth="2" />
          <path d={pathRf} fill="none" stroke="#059669" strokeWidth="1.7" />
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={socH - padB}
            stroke="#0F172A"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          {hoverIdx !== null && (
            <g>
              <line
                x1={xOf(series[hoverIdx].tempo_s)}
                y1={padT}
                x2={xOf(series[hoverIdx].tempo_s)}
                y2={socH - padB}
                stroke="#64748B"
                strokeWidth="1"
              />
              <circle
                cx={xOf(series[hoverIdx].tempo_s)}
                cy={ySocOf(series[hoverIdx].SOC_ref)}
                r="3.5"
                fill="#2563EB"
              />
              <circle
                cx={xOf(series[hoverIdx].tempo_s)}
                cy={ySocOf(series[hoverIdx].SOC_RF)}
                r="3.5"
                fill="#059669"
              />
            </g>
          )}
        </svg>

        <svg viewBox={`0 0 ${width} ${errH}`} className="w-full h-auto">
          {[-20, 0, 20].map((tick) => {
            const y = yErrOf(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={tick === 0 ? '#94A3B8' : '#E2E8F0'}
                  strokeDasharray={tick === 0 ? '4 4' : undefined}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                >
                  {tick > 0 ? `+${tick}%` : `${tick}%`}
                </text>
              </g>
            );
          })}
          {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
            const tVal = frac * maxT;
            return (
              <text
                key={frac}
                x={xOf(tVal)}
                y={errH - 5}
                textAnchor="middle"
                className="fill-slate-400 text-[10px]"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {tVal.toFixed(0)}s
              </text>
            );
          })}
          <path d={pathErrElm} fill="none" stroke="#D97706" strokeWidth="1.2" strokeDasharray="3 3" />
          <path d={pathErrRf} fill="none" stroke="#059669" strokeWidth="1.5" />
          <line
            x1={cursorX}
            y1={padT}
            x2={cursorX}
            y2={errH - padB}
            stroke="#0F172A"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        </svg>
      </div>
    </div>
  );
}
