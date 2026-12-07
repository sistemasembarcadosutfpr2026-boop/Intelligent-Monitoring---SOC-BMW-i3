import { useState } from 'react';
import { motion } from 'motion/react';
import type { InferenceResponsePayload, TreeCountOption } from '../types/telemetry';

interface AnimatedEvCanvasProps {
  tensao_V: number;
  corrente_A: number;
  temperatura_C: number;
  temperatura_ambiente_C: number;
  numTrees: TreeCountOption;
  inference: InferenceResponsePayload | null;
  isStreaming: boolean;
  isManualOverride: boolean;
}

export function AnimatedEvCanvas({
  tensao_V,
  corrente_A,
  temperatura_C,
  temperatura_ambiente_C,
  numTrees,
  inference,
  isStreaming,
  isManualOverride,
}: AnimatedEvCanvasProps) {
  const [hoveredTree, setHoveredTree] = useState<{ idx: number; val: number } | null>(null);

  const socRf = inference?.estimativa.socRandomForest ?? 50;
  const socElm = inference?.estimativa.socElm ?? 50;
  const socRef = inference?.estimativa.socReferenciaCsv ?? null;
  const erroRf = inference?.estimativa.erroAbsolutoRf ?? null;
  const votos = inference?.estimativa.votosArvores ?? [];
  const importancias = inference?.estimativa.importanciaVariaveis ?? [];
  const treeStd = inference?.estimativa.desvioPadraoArvores ?? 0;

  const isCharging = corrente_A > 0.04;
  const isDischarging = corrente_A < -0.04;
  const flowLabel = isCharging
    ? 'Carga / Regeneração'
    : isDischarging
      ? 'Descarga em Tração'
      : 'Repouso (Circuito Aberto)';

  const tempDelta = temperatura_C - temperatura_ambiente_C;
  const isThermalAlert =
    temperatura_C >= 36 || temperatura_ambiente_C <= 5 || temperatura_ambiente_C >= 36;

  const socFillColor =
    socRf >= 50 ? '#059669' : socRf >= 20 ? '#2563EB' : '#D97706';

  const thermalColor =
    temperatura_C >= 36 ? '#DC2626' : temperatura_C >= 30 ? '#D97706' : '#0284C7';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Instrumento de Estimação SoC e Comitê Random Forest
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
            {isManualOverride ? 'Modo Simulação Manual' : 'Modo Replay CSV'} ·{' '}
            {numTrees} árvores ativas · {flowLabel}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span className={isStreaming ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
            {isStreaming ? '● Telemetria Ativa (1 Hz)' : '○ Simulação Pausada'}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <span className={isThermalAlert ? 'text-amber-700 font-medium' : 'text-slate-600'}>
            {isThermalAlert ? '▲ Alerta Térmico' : '● Térmica Nominal'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            SoC Random Forest
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-slate-950">
              {socRf.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-slate-500 ml-1.5">%</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-emerald-700">
            σ árvores: ±{treeStd.toFixed(2)}%
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            SoC Referência (CSV)
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-blue-700">
              {socRef !== null ? socRef.toFixed(2) : '—'}
            </span>
            <span className="text-xs font-mono text-slate-500 ml-1.5">
              {socRef !== null ? '%' : ''}
            </span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {isManualOverride
              ? 'Override manual ativo'
              : inference?.comparacaoCsv
                ? `${inference.comparacaoCsv.celula} · t=${inference.comparacaoCsv.tempo_s}s`
                : 'Aguardando CSV'}
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            SoC Baseline (ELM)
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-amber-700">
              {socElm.toFixed(2)}
            </span>
            <span className="text-xs font-mono text-slate-500 ml-1.5">%</span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            Δ vs RF: {(socElm - socRf >= 0 ? '+' : '') + (socElm - socRf).toFixed(2)}%
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Erro Absoluto RF
          </div>
          <div className="mt-1.5 flex items-baseline">
            <span className="text-3xl font-mono font-semibold tabular-nums text-slate-900">
              {erroRf !== null ? erroRf.toFixed(2) : '—'}
            </span>
            <span className="text-xs font-mono text-slate-500 ml-1.5">
              {erroRf !== null ? '%' : ''}
            </span>
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            Latência nuvem: {inference ? `${inference.latenciaTotalMs.toFixed(2)} ms` : '—'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-mono text-slate-600 mb-3">
            <span>Célula A123 LiFePO₄ · Corte Animado</span>
            <span className="tabular-nums">
              ΔT = {tempDelta >= 0 ? '+' : ''}
              {tempDelta.toFixed(1)} °C
            </span>
          </div>

          <div className="relative flex items-center justify-center py-3">
            <svg
              viewBox="0 0 360 170"
              className="w-full max-w-[360px] h-auto"
              role="img"
              aria-label={`Visualização animada da bateria com carga em ${socRf.toFixed(1)}%`}
            >
              <rect
                x="6"
                y="6"
                width="348"
                height="158"
                rx="10"
                fill="#FFFFFF"
                stroke="#CBD5E1"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <text
                x="16"
                y="23"
                className="fill-slate-500 text-[10px]"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                T_amb: {temperatura_ambiente_C.toFixed(1)} °C
              </text>

              <path
                d="M 42 52 L 42 36 L 318 36 L 318 52"
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="3"
              />
              {(isCharging || isDischarging) && (
                <path
                  d="M 42 52 L 42 36 L 318 36 L 318 52"
                  fill="none"
                  stroke={isCharging ? '#059669' : '#2563EB'}
                  strokeWidth="3"
                  strokeDasharray="8 8"
                  className={isCharging ? 'animate-flow-reverse' : 'animate-flow-forward'}
                />
              )}

              <rect x="132" y="26" width="96" height="19" rx="4" fill="#F1F5F9" stroke="#CBD5E1" />
              <text
                x="180"
                y="39"
                textAnchor="middle"
                className="fill-slate-800 text-[10px] font-medium"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {corrente_A >= 0 ? '+' : ''}
                {corrente_A.toFixed(2)} A
              </text>

              <rect
                x="28"
                y="54"
                width="292"
                height="86"
                rx="8"
                fill="#F8FAFC"
                stroke="#334155"
                strokeWidth="2"
              />
              <rect x="320" y="77" width="12" height="40" rx="3" fill="#334155" />

              <clipPath id="batteryClip">
                <rect x="34" y="60" width="280" height="74" rx="5" />
              </clipPath>
              <g clipPath="url(#batteryClip)">
                <rect x="34" y="60" width="280" height="74" fill="#E2E8F0" />
                <motion.rect
                  x="34"
                  y="60"
                  width="280"
                  height="74"
                  fill={socFillColor}
                  fillOpacity={0.86}
                  style={{ transformOrigin: '34px 97px' }}
                  animate={{ scaleX: Math.max(0.01, Math.min(1, socRf / 100)) }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                />
                {[1, 2, 3, 4].map((seg) => (
                  <line
                    key={seg}
                    x1={34 + seg * 56}
                    y1="60"
                    x2={34 + seg * 56}
                    y2="134"
                    stroke="#FFFFFF"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                ))}
              </g>

              <rect
                x="114"
                y="74"
                width="132"
                height="46"
                rx="6"
                fill="#0F172A"
                fillOpacity="0.82"
              />
              <text
                x="180"
                y="95"
                textAnchor="middle"
                className="fill-white text-[15px] font-semibold"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {socRf.toFixed(1)}% SoC
              </text>
              <text
                x="180"
                y="111"
                textAnchor="middle"
                className="fill-slate-300 text-[10px]"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {tensao_V.toFixed(3)} V · {temperatura_C.toFixed(1)} °C
              </text>

              <rect x="28" y="148" width="292" height="6" rx="3" fill="#E2E8F0" />
              <motion.rect
                x="28"
                y="148"
                width="292"
                height="6"
                rx="3"
                fill={thermalColor}
                style={{ transformOrigin: '28px 151px' }}
                animate={{
                  scaleX: Math.max(0.05, Math.min(1, (temperatura_C - 10) / 35)),
                }}
                transition={{ duration: 0.25 }}
              />
            </svg>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-200 text-center font-mono tabular-nums">
            <div>
              <div className="text-[10px] text-slate-500">Tensão</div>
              <div className="text-xs font-semibold text-slate-900">{tensao_V.toFixed(3)} V</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Corrente</div>
              <div className="text-xs font-semibold text-slate-900">
                {corrente_A >= 0 ? '+' : ''}
                {corrente_A.toFixed(2)} A
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">T. Bat</div>
              <div className="text-xs font-semibold text-slate-900">
                {temperatura_C.toFixed(1)} °C
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">T. Amb</div>
              <div className="text-xs font-semibold text-slate-900">
                {temperatura_ambiente_C.toFixed(1)} °C
              </div>
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 bg-slate-50 border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Votação das {numTrees} Árvores de Decisão (Bagging Ensemble)
              </h3>
              <p className="text-xs text-slate-500">
                Passe o cursor sobre cada árvore para inspecionar a predição individual ŷₜ
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded">
              {hoveredTree
                ? `Árvore #${hoveredTree.idx + 1}: ${hoveredTree.val.toFixed(2)}%`
                : `Média Ensemble: ${socRf.toFixed(2)}%`}
            </div>
          </div>

          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${numTrees <= 25 ? 5 : 10}, minmax(0, 1fr))`,
            }}
          >
            {(votos.length > 0 ? votos : Array.from({ length: numTrees }, () => socRf)).map(
              (val, idx) => {
                const deviation = Math.abs(val - socRf);
                const bg =
                  deviation < 3
                    ? 'bg-emerald-600'
                    : deviation < 8
                      ? 'bg-blue-600'
                      : 'bg-amber-500';
                return (
                  <button
                    key={idx}
                    type="button"
                    onMouseEnter={() => setHoveredTree({ idx, val })}
                    onMouseLeave={() => setHoveredTree(null)}
                    onFocus={() => setHoveredTree({ idx, val })}
                    className="group relative bg-white border border-slate-200 rounded p-1.5 text-left hover:border-blue-500 transition-colors cursor-crosshair focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    aria-label={`Árvore ${idx + 1}: ${val.toFixed(1)} por cento`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                      <span>T{idx + 1}</span>
                      <span className="text-slate-900 font-medium">{val.toFixed(0)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${bg} transition-transform duration-200 origin-left`}
                        style={{ transform: `scaleX(${Math.max(0.06, val / 100)})` }}
                      />
                    </div>
                  </button>
                );
              }
            )}
          </div>

          <div className="pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-2">
              <span>Importância das Variáveis no Random Forest (Gini / Variância)</span>
              <span className="font-mono text-[11px] text-slate-500">Soma = 100%</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
              {importancias.map((item) => (
                <div key={item.chave} className="space-y-1">
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-700">{item.parametro}</span>
                    <span className="font-semibold text-slate-900">{item.peso.toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-200 rounded-sm overflow-hidden">
                    <motion.div
                      className="h-full bg-blue-600"
                      style={{ transformOrigin: 'left center' }}
                      animate={{ scaleX: Math.max(0.02, item.peso / 100) }}
                      transition={{ duration: 0.2 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
