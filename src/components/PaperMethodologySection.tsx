import { useState } from 'react';
import { PAPER_8_STEPS, PAPER_METADATA, PAPER_TABLE_2 } from '../data/paperBenchmark';
import type { ProfileEvaluationResponse, TreeCountOption } from '../types/telemetry';

interface PaperMethodologySectionProps {
  evaluation: ProfileEvaluationResponse | null;
  selectedTrees: TreeCountOption;
  onSelectTrees: (n: TreeCountOption) => void;
}

export function PaperMethodologySection({
  evaluation,
  selectedTrees,
  onSelectTrees,
}: PaperMethodologySectionProps) {
  const [activeStep, setActiveStep] = useState<string>('05');
  const [chartSource, setChartSource] = useState<'csv' | 'paper'>('csv');

  const csvSweep = evaluation?.treeSweepComparison ?? [];
  const elmCsv = evaluation?.metricsELM;

  // Build unified grouped bar chart items for RMSE, MAE, MAX, STD_DEV
  const barGroups =
    chartSource === 'csv' && csvSweep.length > 0 && elmCsv
      ? [
          ...csvSweep.map((item) => ({
            label: `RF ${item.numTrees} árev.`,
            rmse: item.rmse,
            mae: item.mae,
            max: item.maxError,
            std: item.stdDev,
            isSelected: item.numTrees === selectedTrees,
          })),
          {
            label: 'ELM',
            rmse: elmCsv.rmse,
            mae: elmCsv.mae,
            max: elmCsv.maxError,
            std: elmCsv.stdDev,
            isSelected: false,
          },
        ]
      : PAPER_TABLE_2.map((row) => ({
          label: row.modelo.replace(' (Baseline)', '').replace(' árvores', ' árev.'),
          rmse: row.best.rmse,
          mae: row.best.mae,
          max: row.best.max,
          std: row.best.stdDev,
          isSelected: row.numTrees === selectedTrees,
        }));

  const maxBarValue = Math.max(
    30,
    ...barGroups.flatMap((g) => [g.rmse, g.mae, g.max, g.std])
  );

  return (
    <section id="artigo" className="space-y-6 pt-4 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Referencial Científico &amp; Benchmark (Sulaiman &amp; Mustaffa, 2024)
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            {PAPER_METADATA.titulo} — {PAPER_METADATA.autores} ({PAPER_METADATA.periodico}).
            Comparativo entre a configuração ótima de 25 árvores e o método Extreme Learning
            Machine (ELM).
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
          <button
            type="button"
            onClick={() => setChartSource('csv')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              chartSource === 'csv'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Métricas Ao Vivo (CSV A123)
          </button>
          <button
            type="button"
            onClick={() => setChartSource('paper')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              chartSource === 'paper'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            Tabela 2 do Artigo (BMW i3)
          </button>
        </div>
      </div>

      {/* Grouped Bar Chart (analogous to Fig. 2 of the paper) + k-Fold Cross Validation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Sensibilidade do Número de Árvores (25, 50, 75, 100) vs ELM
              </h3>
              <p className="text-xs text-slate-500">
                {chartSource === 'csv'
                  ? `Resultados computados em tempo real sobre ${evaluation?.celula ?? 'A1-008'} (${evaluation?.perfil ?? 'DST'})`
                  : 'Valores experimentais publicados na Tabela 2 (BMW i3, 70 viagens reais)'}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-blue-600 inline-block rounded-xs" /> RMSE
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-emerald-600 inline-block rounded-xs" /> MAE
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-amber-500 inline-block rounded-xs" /> MAX
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 bg-slate-500 inline-block rounded-xs" /> STD DEV
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-2">
            {barGroups.map((g) => (
              <div
                key={g.label}
                className={`p-3 rounded-lg border ${
                  g.isSelected
                    ? 'bg-blue-50/40 border-blue-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="h-36 flex items-end justify-around gap-1.5 pb-2 border-b border-slate-200">
                  {[
                    { val: g.rmse, color: 'bg-blue-600', label: 'RMSE' },
                    { val: g.mae, color: 'bg-emerald-600', label: 'MAE' },
                    { val: g.max, color: 'bg-amber-500', label: 'MAX' },
                    { val: g.std, color: 'bg-slate-500', label: 'STD' },
                  ].map((bar) => (
                    <div
                      key={bar.label}
                      className="flex-1 h-full flex flex-col justify-end items-center group"
                      title={`${bar.label}: ${bar.val.toFixed(2)}%`}
                    >
                      <span className="text-[9px] font-mono tabular-nums text-slate-500 mb-1">
                        {bar.val.toFixed(1)}
                      </span>
                      <div
                        className={`w-full rounded-t-xs ${bar.color} transition-all duration-300`}
                        style={{
                          height: `${Math.max(4, (bar.val / maxBarValue) * 100)}%`,
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-center text-xs font-mono font-semibold text-slate-800">
                  {g.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 5-Fold Cross Validation & Formulas */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Validação Cruzada k-fold (k = 5)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Desempenho do Random Forest (25 árvores) nas 5 dobras de treinamento (A1-007)
            </p>

            <div className="mt-4 space-y-2">
              {(evaluation?.crossValidationK5 ?? []).map((fold) => (
                <div
                  key={fold.fold}
                  className="flex items-center justify-between text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded px-3 py-2"
                >
                  <span className="text-slate-600">Fold {fold.fold} / 5</span>
                  <span className="text-slate-900">
                    RMSE <strong>{fold.rmse.toFixed(2)}%</strong> · MAE{' '}
                    <strong>{fold.mae.toFixed(2)}%</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 text-xs font-mono text-slate-600 space-y-1.5">
            <div className="font-sans font-semibold text-slate-800">
              Equações de Avaliação (Seção 3)
            </div>
            <div>RMSE = √( (1/n) · Σ (ŷᵢ − yᵢ)² )</div>
            <div>MAE = (1/n) · Σ |yᵢ − ŷᵢ|</div>
          </div>
        </div>
      </div>

      {/* Table 2 Reference Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Tabela 2 do Artigo Original — Comparativo RF vs ELM (BMW i3 · 118.974 instâncias de
              teste)
            </h3>
            <p className="text-xs text-slate-500">
              Clique em uma configuração de árvores para aplicá-la imediatamente ao simulador e à
              nuvem
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            DOI: {PAPER_METADATA.doi}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-mono uppercase text-slate-500">
                <th className="py-2.5 px-4">Modelo</th>
                <th className="py-2.5 px-4">Best RMSE (%)</th>
                <th className="py-2.5 px-4">Best MAE (%)</th>
                <th className="py-2.5 px-4">Best MAX (%)</th>
                <th className="py-2.5 px-4">STD DEV (%)</th>
                <th className="py-2.5 px-4">Avg RMSE (%)</th>
                <th className="py-2.5 px-4">Tempo Comp. (s)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs font-mono tabular-nums text-slate-800">
              {PAPER_TABLE_2.map((row) => {
                const isSelected = row.numTrees !== null && row.numTrees === selectedTrees;
                return (
                  <tr
                    key={row.modelo}
                    onClick={() => {
                      if (row.numTrees) onSelectTrees(row.numTrees);
                    }}
                    className={`${row.numTrees ? 'cursor-pointer hover:bg-blue-50/50' : ''} ${
                      isSelected ? 'bg-blue-50/70' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-sans font-semibold text-slate-900">
                      {row.modelo}
                      {row.otimo ? ' · Ótimo' : ''}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-700">
                      {row.best.rmse.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-4">{row.best.mae.toFixed(4)}</td>
                    <td className="py-2.5 px-4">{row.best.max.toFixed(4)}</td>
                    <td className="py-2.5 px-4">{row.best.stdDev.toFixed(4)}</td>
                    <td className="py-2.5 px-4 text-slate-600">{row.average.rmse.toFixed(4)}</td>
                    <td className="py-2.5 px-4">{row.best.computeTimeS.toFixed(2)} s</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive 8-Step Methodology Workflow */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Fluxo Metodológico em 8 Etapas (Seção 3 do Artigo)
          </h3>
          <p className="text-xs text-slate-500">
            Selecione qualquer etapa para detalhar o procedimento implementado no framework
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mb-4">
          {PAPER_8_STEPS.map((st) => (
            <button
              key={st.passo}
              type="button"
              onClick={() => setActiveStep(st.passo)}
              className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                activeStep === st.passo
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-[10px] font-mono opacity-75">Etapa {st.passo}</div>
              <div className="text-xs font-medium truncate mt-0.5">{st.titulo}</div>
            </button>
          ))}
        </div>

        {(() => {
          const current =
            PAPER_8_STEPS.find((s) => s.passo === activeStep) ?? PAPER_8_STEPS[0];
          return (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-mono text-blue-700 font-semibold">
                Etapa {current.passo} · Metodologia Random Forest para Estimação de SoC
              </div>
              <div className="text-base font-semibold text-slate-900 mt-1">
                {current.titulo}
              </div>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{current.resumo}</p>
            </div>
          );
        })()}
      </div>
    </section>
  );
}
