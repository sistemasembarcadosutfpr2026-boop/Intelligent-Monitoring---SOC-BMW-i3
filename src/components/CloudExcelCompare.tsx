import { useMemo, useState } from 'react';
import { Check, Copy, Send } from 'lucide-react';
import type {
  CellId,
  DatasetSummaryResponse,
  DrivingProfile,
  InferenceRequestPayload,
  InferenceResponsePayload,
  ProfileEvaluationResponse,
} from '../types/telemetry';

interface CloudExcelCompareProps {
  requestPayload: InferenceRequestPayload;
  responsePayload: InferenceResponsePayload | null;
  history: InferenceResponsePayload[];
  isStreaming: boolean;
  onTriggerManualInfer: () => void;
  evaluation: ProfileEvaluationResponse | null;
  summary: DatasetSummaryResponse | null;
  selectedCell: CellId;
  selectedProfile: DrivingProfile;
  onSelectCell: (cell: CellId) => void;
  onSelectProfile: (profile: DrivingProfile) => void;
  onJumpToPoint: (csvIndex: number) => void;
}

export function CloudExcelCompare({
  requestPayload,
  responsePayload,
  history,
  isStreaming,
  onTriggerManualInfer,
  evaluation,
  summary,
  selectedCell,
  selectedProfile,
  onSelectCell,
  onSelectProfile,
  onJumpToPoint,
}: CloudExcelCompareProps) {
  const [copiedTarget, setCopiedTarget] = useState<'req' | 'res' | null>(null);
  const [errorFilter, setErrorFilter] = useState<'all' | 'gt5' | 'gt10'>('all');
  const [page, setPage] = useState(0);

  const stages = responsePayload?.estagiosNuvem ?? [
    {
      id: 'ingestao',
      nome: 'Ingestão Telemetria OBD-II / JSON',
      duracaoMs: 0.12,
      status: 'ok' as const,
      detalhe: '4 variáveis normalizadas (1 Hz)',
    },
    {
      id: 'limpeza',
      nome: 'Pré-processamento & Filtro NaN',
      duracaoMs: 0.08,
      status: 'ok' as const,
      detalhe: 'Faixa operacional nominal',
    },
    {
      id: 'rf_cluster',
      nome: `Inferência Ensemble RF (${requestPayload.numTrees} árvores)`,
      duracaoMs: 0.45,
      status: 'ok' as const,
      detalhe: 'Agregação Bootstrap',
    },
    {
      id: 'comparacao',
      nome: 'Comparativo ELM + Validação CSV',
      duracaoMs: 0.15,
      status: 'ok' as const,
      detalhe: 'Cálculo residual em tempo real',
    },
  ];

  const requestJsonText = JSON.stringify(requestPayload, null, 2);
  const displayResponse = responsePayload
    ? {
        ...responsePayload,
        estimativa: {
          ...responsePayload.estimativa,
          votosArvores:
            responsePayload.estimativa.votosArvores.length > 8
              ? [
                  ...responsePayload.estimativa.votosArvores.slice(0, 5),
                  `... (+${responsePayload.estimativa.votosArvores.length - 5} árvores)`,
                ]
              : responsePayload.estimativa.votosArvores,
        },
      }
    : null;

  const responseJsonText = displayResponse
    ? JSON.stringify(displayResponse, null, 2)
    : '// Aguardando primeira resposta da nuvem...';

  const handleCopy = async (text: string, target: 'req' | 'res') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 1600);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const series = evaluation?.series ?? [];
  const filteredRows = useMemo(() => {
    if (errorFilter === 'gt5') return series.filter((r) => Math.abs(r.erro_RF) >= 5);
    if (errorFilter === 'gt10') return series.filter((r) => Math.abs(r.erro_RF) >= 10);
    return series;
  }, [series, errorFilter]);

  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = filteredRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  return (
    <section id="nuvem" className="space-y-8 pt-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Processamento em Nuvem (JSON) vs Base CSV/Excel
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Simulação do pipeline Edge-to-Cloud com serialização JSON em tempo real e validação
            cruzada contra os {summary ? summary.totalLinhas.toLocaleString('pt-BR') : '43.950'}{' '}
            registros experimentais de <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{summary?.arquivo ?? 'A123_25C_DST_US06_FUDS.csv'}</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={onTriggerManualInfer}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          Enviar Pacote JSON para Nuvem
        </button>
      </div>

      {/* Animated 4-Stage Cloud Pipeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200 text-xs font-mono text-slate-600">
          <span>
            Endpoint: <strong className="text-slate-900">POST /api/cloud/infer</strong> · Região:{' '}
            {responsePayload?.cloudRegion ?? 'sa-east-1 (Edge-to-Cloud BMS)'}
          </span>
          <span className="tabular-nums">
            Latência Round-Trip:{' '}
            <strong className="text-slate-900">
              {responsePayload ? `${responsePayload.latenciaTotalMs.toFixed(3)} ms` : '—'}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {stages.map((stage, idx) => {
            const isAlert = stage.status === 'alerta';
            return (
              <div key={stage.id} className="flex flex-col">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>Estágio 0{idx + 1}</span>
                      <span
                        className={
                          isAlert
                            ? 'text-amber-700 font-semibold'
                            : 'text-emerald-700 font-semibold'
                        }
                      >
                        {isAlert ? '▲ Alerta' : '● Nominal'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-slate-900 leading-snug">
                      {stage.nome}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">{stage.detalhe}</p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-mono tabular-nums text-slate-700">
                    <span>Tempo CPU</span>
                    <span className="font-semibold">{stage.duracaoMs.toFixed(2)} ms</span>
                  </div>
                </div>

                {idx < stages.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="hidden md:block relative h-1.5 mt-2 mx-2 bg-slate-200 rounded-full overflow-hidden"
                  >
                    <div
                      className={`absolute top-0 left-0 h-full w-1/3 rounded-full bg-blue-600 ${
                        isStreaming ? 'animate-packet-transmit' : 'opacity-40'
                      }`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live JSON Request & Response Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="text-xs font-mono text-slate-300">
              Payload de Entrada (Requisição JSON · Sensores EV)
            </div>
            <button
              type="button"
              onClick={() => handleCopy(requestJsonText, 'req')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono text-slate-200 bg-slate-800 hover:bg-slate-700 rounded cursor-pointer"
            >
              {copiedTarget === 'req' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" aria-hidden="true" />
                  Copiar
                </>
              )}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono leading-relaxed text-sky-200 overflow-x-auto max-h-72">
            {requestJsonText}
          </pre>
        </div>

        <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="text-xs font-mono text-slate-300">
              Resposta da Nuvem (Inferência RF + Comparativo CSV)
            </div>
            <button
              type="button"
              onClick={() => handleCopy(responseJsonText, 'res')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono text-slate-200 bg-slate-800 hover:bg-slate-700 rounded cursor-pointer"
            >
              {copiedTarget === 'res' ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" aria-hidden="true" />
                  Copiar
                </>
              )}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono leading-relaxed text-emerald-200 overflow-x-auto max-h-72">
            {responseJsonText}
          </pre>
        </div>
      </div>

      {/* Evaluation Metrics Summary + Filterable CSV Comparison Table */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="text-lg font-semibold text-slate-900">
            Validação Cruzada na Base CSV ({selectedCell} · {selectedProfile})
          </h3>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              {(['A1-007', 'A1-008'] as CellId[]).map((cell) => (
                <button
                  key={cell}
                  type="button"
                  onClick={() => {
                    onSelectCell(cell);
                    setPage(0);
                  }}
                  className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                    selectedCell === cell
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {cell}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              {(['DST', 'US06', 'FUDS'] as DrivingProfile[]).map((prof) => (
                <button
                  key={prof}
                  type="button"
                  onClick={() => {
                    onSelectProfile(prof);
                    setPage(0);
                  }}
                  className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                    selectedProfile === prof
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {prof}
                </button>
              ))}
            </div>
          </div>
        </div>

        {evaluation && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-medium uppercase text-slate-500">
                RMSE (RF {evaluation.numTrees} árev.)
              </div>
              <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-emerald-700">
                {evaluation.metricsRF.rmse.toFixed(3)}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                ELM: {evaluation.metricsELM.rmse.toFixed(3)}%
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-medium uppercase text-slate-500">MAE (RF)</div>
              <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
                {evaluation.metricsRF.mae.toFixed(3)}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                ELM: {evaluation.metricsELM.mae.toFixed(3)}%
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-medium uppercase text-slate-500">Erro Máximo</div>
              <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
                {evaluation.metricsRF.maxError.toFixed(2)}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                Instância #{evaluation.metricsRF.maxErrorInstance}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-medium uppercase text-slate-500">Desvio Padrão</div>
              <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
                {evaluation.metricsRF.stdDev.toFixed(3)}%
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                ELM: {evaluation.metricsELM.stdDev.toFixed(3)}%
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-medium uppercase text-slate-500">
                Registros do Ciclo
              </div>
              <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-blue-700">
                {evaluation.totalRowsInProfile.toLocaleString('pt-BR')}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                Tempo RF: {evaluation.metricsRF.computeTimeMs.toFixed(1)} ms
              </div>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                Comparação Linha a Linha (CSV vs Random Forest vs ELM)
              </h4>
              <p className="text-xs text-slate-500">
                Clique em qualquer linha para carregar as medições no simulador
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              {[
                { id: 'all' as const, label: 'Todos os Registros' },
                { id: 'gt5' as const, label: 'Erro ≥ 5%' },
                { id: 'gt10' as const, label: 'Erro ≥ 10%' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setErrorFilter(f.id);
                    setPage(0);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    errorFilter === f.id
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-mono uppercase text-slate-500">
                  <th className="py-2.5 px-4">Índice CSV</th>
                  <th className="py-2.5 px-4">Tempo (s)</th>
                  <th className="py-2.5 px-4">Tensão (V)</th>
                  <th className="py-2.5 px-4">Corrente (A)</th>
                  <th className="py-2.5 px-4">Temp. Bat (°C)</th>
                  <th className="py-2.5 px-4">SOC_ref (CSV)</th>
                  <th className="py-2.5 px-4">SoC RF</th>
                  <th className="py-2.5 px-4">SoC ELM</th>
                  <th className="py-2.5 px-4">Erro RF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs font-mono tabular-nums text-slate-800">
                {pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-slate-500">
                      Nenhum registro encontrado para este filtro de erro.
                    </td>
                  </tr>
                ) : (
                  pagedRows.map((row) => (
                    <tr
                      key={row.index}
                      onClick={() => onJumpToPoint(row.index)}
                      className="hover:bg-blue-50/60 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 text-slate-500">#{row.index}</td>
                      <td className="py-2.5 px-4">{row.tempo_s.toFixed(1)} s</td>
                      <td className="py-2.5 px-4">{row.tensao_V.toFixed(3)} V</td>
                      <td className="py-2.5 px-4">
                        {row.corrente_A >= 0 ? '+' : ''}
                        {row.corrente_A.toFixed(3)} A
                      </td>
                      <td className="py-2.5 px-4">{row.temperatura_C.toFixed(2)} °C</td>
                      <td className="py-2.5 px-4 font-semibold text-blue-700">
                        {row.SOC_ref.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-emerald-700">
                        {row.SOC_RF.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 text-amber-700">{row.SOC_ELM.toFixed(2)}%</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={
                            Math.abs(row.erro_RF) >= 10
                              ? 'text-rose-700 font-semibold'
                              : 'text-slate-700'
                          }
                        >
                          {row.erro_RF >= 0 ? '+' : ''}
                          {row.erro_RF.toFixed(2)}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs font-mono text-slate-600">
            <span>
              Página {safePage + 1} de {totalPages} · {filteredRows.length} pontos amostrados
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-3 py-1 bg-white border border-slate-200 rounded disabled:opacity-40 hover:border-slate-300 cursor-pointer"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="px-3 py-1 bg-white border border-slate-200 rounded disabled:opacity-40 hover:border-slate-300 cursor-pointer"
              >
                Próxima
              </button>
            </div>
          </div>
        </div>

        {history.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-900">
                Últimas Requisições Reais Processadas na Nuvem
              </h4>
              <span className="text-[11px] font-mono text-slate-500">
                {history.length} transações
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-mono uppercase text-slate-500">
                    <th className="py-2 px-4">ID</th>
                    <th className="py-2 px-4">Tensão</th>
                    <th className="py-2 px-4">Corrente</th>
                    <th className="py-2 px-4">T. Bat / Amb</th>
                    <th className="py-2 px-4">SoC RF</th>
                    <th className="py-2 px-4">Latência</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs font-mono tabular-nums text-slate-800">
                  {history.map((item) => (
                    <tr key={item.requestId}>
                      <td className="py-2 px-4 text-slate-500">{item.requestId}</td>
                      <td className="py-2 px-4">{item.parametrosEntrada.tensao_V.toFixed(3)} V</td>
                      <td className="py-2 px-4">
                        {item.parametrosEntrada.corrente_A >= 0 ? '+' : ''}
                        {item.parametrosEntrada.corrente_A.toFixed(2)} A
                      </td>
                      <td className="py-2 px-4">
                        {item.parametrosEntrada.temperatura_C.toFixed(1)} /{' '}
                        {item.parametrosEntrada.temperatura_ambiente_C.toFixed(1)} °C
                      </td>
                      <td className="py-2 px-4 font-semibold text-emerald-700">
                        {item.estimativa.socRandomForest.toFixed(2)}%
                      </td>
                      <td className="py-2 px-4">{item.latenciaTotalMs.toFixed(2)} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
