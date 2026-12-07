import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { AnimatedEvCanvas } from './components/AnimatedEvCanvas';
import { CloudExcelCompare } from './components/CloudExcelCompare';
import { DeliverablesHub } from './components/DeliverablesHub';
import { PaperMethodologySection } from './components/PaperMethodologySection';
import { TelemetryCharts } from './components/TelemetryCharts';
import { TopBar } from './components/TopBar';
import { PAPER_METADATA, PAPER_TABLE_2 } from './data/paperBenchmark';
import type {
  CellId,
  CsvDataPoint,
  DatasetSummaryResponse,
  DrivingProfile,
  InferenceRequestPayload,
  InferenceResponsePayload,
  ProfileEvaluationResponse,
  TreeCountOption,
} from './types/telemetry';

export default function App() {
  const [summary, setSummary] = useState<DatasetSummaryResponse | null>(null);
  const [selectedCell, setSelectedCell] = useState<CellId>('A1-008');
  const [selectedProfile, setSelectedProfile] = useState<DrivingProfile>('DST');
  const [numTrees, setNumTrees] = useState<TreeCountOption>(25);

  const [csvSeries, setCsvSeries] = useState<CsvDataPoint[]>([]);
  const [cursorIdx, setCursorIdx] = useState<number>(0);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 5 | 20>(5);
  const [isManualOverride, setIsManualOverride] = useState<boolean>(false);

  // 4 Parameters from Sulaiman & Mustaffa (2024)
  const [temperaturaBat, setTemperaturaBat] = useState<number>(27.1);
  const [temperaturaAmb, setTemperaturaAmb] = useState<number>(25.0);
  const [tensaoV, setTensaoV] = useState<number>(3.35);
  const [correnteA, setCorrenteA] = useState<number>(-0.48);

  const [inference, setInference] = useState<InferenceResponsePayload | null>(null);
  const [inferenceHistory, setInferenceHistory] = useState<InferenceResponsePayload[]>([]);
  const [evaluation, setEvaluation] = useState<ProfileEvaluationResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const activeCsvPoint = useMemo(() => {
    if (csvSeries.length === 0) return null;
    const safe = Math.max(0, Math.min(csvSeries.length - 1, cursorIdx));
    return csvSeries[safe];
  }, [csvSeries, cursorIdx]);

  useEffect(() => {
    fetch('/api/dataset/summary')
      .then((res) => {
        if (!res.ok) throw new Error('Falha ao carregar resumo do CSV');
        return res.json() as Promise<DatasetSummaryResponse>;
      })
      .then((data) => setSummary(data))
      .catch((err) => setLoadError(err.message));
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/dataset/series?celula=${encodeURIComponent(selectedCell)}&perfil=${encodeURIComponent(selectedProfile)}&maxPoints=360`
    )
      .then((res) => {
        if (!res.ok) throw new Error('Falha ao carregar série CSV');
        return res.json() as Promise<{ points: CsvDataPoint[] }>;
      })
      .then((data) => {
        if (cancelled) return;
        setCsvSeries(data.points);
        setCursorIdx(0);
        setIsManualOverride(false);
        if (data.points.length > 0) {
          const first = data.points[0];
          setTensaoV(Number(first.tensao_V.toFixed(3)));
          setCorrenteA(Number(first.corrente_A.toFixed(3)));
          setTemperaturaBat(Number(first.temperatura_C.toFixed(2)));
          setTemperaturaAmb(25.0);
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCell, selectedProfile]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/cloud/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        celula: selectedCell,
        perfil: selectedProfile,
        numTrees,
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('Falha ao avaliar ciclo na nuvem');
        return res.json() as Promise<ProfileEvaluationResponse>;
      })
      .then((data) => {
        if (!cancelled) setEvaluation(data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCell, selectedProfile, numTrees]);

  const currentRequestPayload = useMemo<InferenceRequestPayload>(
    () => ({
      tensao_V: tensaoV,
      corrente_A: correnteA,
      temperatura_C: temperaturaBat,
      temperatura_ambiente_C: temperaturaAmb,
      numTrees,
      celula: isManualOverride ? undefined : selectedCell,
      perfil: isManualOverride ? undefined : selectedProfile,
      csvIndex: isManualOverride ? undefined : activeCsvPoint?.index,
    }),
    [
      tensaoV,
      correnteA,
      temperaturaBat,
      temperaturaAmb,
      numTrees,
      isManualOverride,
      selectedCell,
      selectedProfile,
      activeCsvPoint,
    ]
  );

  const runCloudInference = useCallback(async (payload: InferenceRequestPayload) => {
    try {
      const res = await fetch('/api/cloud/infer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return;
      const data = (await res.json()) as InferenceResponsePayload;
      setInference(data);
      setInferenceHistory((prev) => [data, ...prev].slice(0, 6));
    } catch {
      // Transient network errors ignored during rapid slider scrubs
    }
  }, []);

  const debounceRef = useRef<number | null>(null);
  useEffect(() => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      void runCloudInference(currentRequestPayload);
    }, isStreaming ? 40 : 120);

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, [currentRequestPayload, isStreaming, runCloudInference]);

  useEffect(() => {
    if (!isStreaming || csvSeries.length === 0) return;

    const intervalMs = speedMultiplier === 20 ? 180 : speedMultiplier === 5 ? 340 : 650;
    const stepSize = speedMultiplier === 20 ? 3 : 1;

    const timer = window.setInterval(() => {
      setCursorIdx((prev) => {
        const next = prev + stepSize >= csvSeries.length ? 0 : prev + stepSize;
        const pt = csvSeries[next];
        if (pt) {
          setTensaoV(Number(pt.tensao_V.toFixed(3)));
          setCorrenteA(Number(pt.corrente_A.toFixed(3)));
          setTemperaturaBat(Number(pt.temperatura_C.toFixed(2)));
          setTemperaturaAmb(25.0);
        }
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isStreaming, speedMultiplier, csvSeries]);

  const handleScrubTimeline = (newIdx: number) => {
    setIsManualOverride(false);
    setCursorIdx(newIdx);
    const pt = csvSeries[newIdx];
    if (pt) {
      setTensaoV(Number(pt.tensao_V.toFixed(3)));
      setCorrenteA(Number(pt.corrente_A.toFixed(3)));
      setTemperaturaBat(Number(pt.temperatura_C.toFixed(2)));
      setTemperaturaAmb(25.0);
    }
  };

  const handleJumpToCsvRow = (csvRawIndex: number) => {
    if (csvSeries.length === 0) return;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < csvSeries.length; i++) {
      const d = Math.abs(csvSeries[i].index - csvRawIndex);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    setIsStreaming(false);
    handleScrubTimeline(bestIdx);
    document.getElementById('simulador')?.scrollIntoView({ behavior: 'smooth' });
  };

  const applyManualPreset = (preset: { v: number; i: number; tb: number; ta: number }) => {
    setIsStreaming(false);
    setIsManualOverride(true);
    setTensaoV(preset.v);
    setCorrenteA(preset.i);
    setTemperaturaBat(preset.tb);
    setTemperaturaAmb(preset.ta);
  };

  const handleExportJson = () => {
    const bundle = {
      exportadoEm: new Date().toISOString(),
      artigoReferencia: PAPER_METADATA,
      tabela2Artigo: PAPER_TABLE_2,
      baseCsv: {
        arquivo: summary?.arquivo ?? 'A123_25C_DST_US06_FUDS.csv',
        celulaSelecionada: selectedCell,
        perfilConducao: selectedProfile,
      },
      simulacaoAtual: currentRequestPayload,
      respostaNuvem: inference,
      metricasValidacaoCsv: evaluation
        ? {
            numArvores: evaluation.numTrees,
            metricsRF: evaluation.metricsRF,
            metricsELM: evaluation.metricsELM,
            crossValidationK5: evaluation.crossValidationK5,
            treeSweepComparison: evaluation.treeSweepComparison,
          }
        : null,
    };

    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ev-soc-rf-${selectedCell}-${selectedProfile}-${numTrees}trees.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <TopBar onExportJson={handleExportJson} />

      <main className="max-w-[1440px] w-full mx-auto px-6 py-8 space-y-12 flex-1">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
            <span>Sulaiman &amp; Mustaffa (2024)</span>
            <span aria-hidden="true">·</span>
            <span>Random Forest vs ELM</span>
            <span aria-hidden="true">·</span>
            <span>
              Validação CSV (
              {summary ? `${summary.totalLinhas.toLocaleString('pt-BR')} amostras` : 'A123 25°C'})
            </span>
            <span aria-hidden="true">·</span>
            <span>Edge INT8 + Nuvem JSON</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 max-w-4xl text-balance">
            Simulador de Estimação de Estado de Carga (SoC) em Veículos Elétricos via Random Forest e Nuvem
          </h1>
          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">
            Framework completo para simular temperatura da bateria, temperatura ambiente, tensão e
            corrente, executar inferência em nuvem via JSON, validar contra ciclos DST, US06 e
            FUDS em CSV e exportar modelos INT8 para Raspberry Pi e GitHub.
          </p>

          {loadError && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-800 text-sm px-4 py-3 rounded-lg"
            >
              Erro de conexão com o motor de inferência: {loadError}
            </div>
          )}
        </section>

        <section id="simulador" className="flex flex-col lg:flex-row gap-6 items-start">
          <aside className="w-full lg:w-[360px] shrink-0 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Parâmetros &amp; Controle
                </h2>
              </div>
              <button
                type="button"
                onClick={() => handleScrubTimeline(cursorIdx)}
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                Sincronizar CSV
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Célula da Base CSV
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                  {(['A1-007', 'A1-008'] as CellId[]).map((cell) => (
                    <button
                      key={cell}
                      type="button"
                      onClick={() => {
                        setIsStreaming(false);
                        setSelectedCell(cell);
                      }}
                      className={`py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                        selectedCell === cell
                          ? 'bg-white text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {cell} {cell === 'A1-007' ? '(Treino)' : '(Teste)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Ciclo de Condução
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                  {(['DST', 'US06', 'FUDS'] as DrivingProfile[]).map((prof) => (
                    <button
                      key={prof}
                      type="button"
                      onClick={() => {
                        setIsStreaming(false);
                        setSelectedProfile(prof);
                      }}
                      className={`py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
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

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsManualOverride(false);
                    setIsStreaming((s) => !s);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isStreaming ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      Pausar Replay
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      Iniciar Simulação
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsStreaming(false);
                    handleScrubTimeline(0);
                  }}
                  aria-label="Reiniciar ciclo"
                  className="p-2 text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-600 mb-1">
                  <span>Progresso do Ciclo</span>
                  <span>
                    {activeCsvPoint ? `${activeCsvPoint.tempo_s.toFixed(0)} s` : '0 s'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, csvSeries.length - 1)}
                  value={cursorIdx}
                  onChange={(e) => {
                    setIsStreaming(false);
                    handleScrubTimeline(Number(e.target.value));
                  }}
                  aria-label="Linha do tempo do ciclo de condução"
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Velocidade:</span>
                <div className="flex items-center gap-1">
                  {([1, 5, 20] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setSpeedMultiplier(spd)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border cursor-pointer ${
                        speedMultiplier === spd
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4 pt-1">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="slider-v" className="font-medium text-slate-700">
                    Tensão (V)
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-950">
                    {tensaoV.toFixed(3)} V
                  </span>
                </div>
                <input
                  id="slider-v"
                  type="range"
                  min={1.95}
                  max={3.8}
                  step={0.005}
                  value={tensaoV}
                  onChange={(e) => {
                    setIsStreaming(false);
                    setIsManualOverride(true);
                    setTensaoV(Number(e.target.value));
                  }}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="slider-i" className="font-medium text-slate-700">
                    Corrente (A)
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-950">
                    {correnteA >= 0 ? '+' : ''}
                    {correnteA.toFixed(2)} A
                  </span>
                </div>
                <input
                  id="slider-i"
                  type="range"
                  min={-4.0}
                  max={2.5}
                  step={0.02}
                  value={correnteA}
                  onChange={(e) => {
                    setIsStreaming(false);
                    setIsManualOverride(true);
                    setCorrenteA(Number(e.target.value));
                  }}
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>−4.0A Descarga</span>
                  <span>0A</span>
                  <span>+2.5A Carga</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="slider-tb" className="font-medium text-slate-700">
                    Temperatura da Bateria (°C)
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-950">
                    {temperaturaBat.toFixed(1)} °C
                  </span>
                </div>
                <input
                  id="slider-tb"
                  type="range"
                  min={10}
                  max={45}
                  step={0.1}
                  value={temperaturaBat}
                  onChange={(e) => {
                    setIsStreaming(false);
                    setIsManualOverride(true);
                    setTemperaturaBat(Number(e.target.value));
                  }}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="slider-ta" className="font-medium text-slate-700">
                    Temperatura Ambiente (°C)
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-950">
                    {temperaturaAmb.toFixed(1)} °C
                  </span>
                </div>
                <input
                  id="slider-ta"
                  type="range"
                  min={-5}
                  max={45}
                  step={0.5}
                  value={temperaturaAmb}
                  onChange={(e) => {
                    setIsStreaming(false);
                    setIsManualOverride(true);
                    setTemperaturaAmb(Number(e.target.value));
                  }}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200">
              <div className="text-xs font-medium text-slate-600 mb-2">
                Cenários Rápidos de Teste
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyManualPreset({ v: 3.31, i: -3.4, tb: 31.5, ta: 28 })}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-left cursor-pointer"
                >
                  Tração Alta (−3.4A)
                </button>
                <button
                  type="button"
                  onClick={() => applyManualPreset({ v: 3.52, i: 1.85, tb: 28.0, ta: 25 })}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-left cursor-pointer"
                >
                  Regeneração (+1.85A)
                </button>
                <button
                  type="button"
                  onClick={() => applyManualPreset({ v: 3.22, i: -1.5, tb: 14.0, ta: 2 })}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-left cursor-pointer"
                >
                  Clima Frio (2°C Amb)
                </button>
                <button
                  type="button"
                  onClick={() => applyManualPreset({ v: 2.65, i: -2.2, tb: 39.0, ta: 38 })}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-left cursor-pointer"
                >
                  Reserva Térmica (39°C)
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-slate-700">Número de Árvores (RF)</span>
                <span className="font-mono text-[11px] text-emerald-700 font-medium">
                  {numTrees === 25 ? 'Ótimo (Artigo)' : `${numTrees} árvores`}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                {([25, 50, 75, 100] as TreeCountOption[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setNumTrees(n)}
                    className={`py-1.5 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                      numTrees === n
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <div className="flex-1 min-w-0 space-y-6 w-full">
            <AnimatedEvCanvas
              tensao_V={tensaoV}
              corrente_A={correnteA}
              temperatura_C={temperaturaBat}
              temperatura_ambiente_C={temperaturaAmb}
              numTrees={numTrees}
              inference={inference}
              isStreaming={isStreaming}
              isManualOverride={isManualOverride}
            />

            <TelemetryCharts
              series={evaluation?.series ?? []}
              currentTime_s={activeCsvPoint?.tempo_s ?? 0}
            />
          </div>
        </section>

        <CloudExcelCompare
          requestPayload={currentRequestPayload}
          responsePayload={inference}
          history={inferenceHistory}
          isStreaming={isStreaming}
          onTriggerManualInfer={() => void runCloudInference(currentRequestPayload)}
          evaluation={evaluation}
          summary={summary}
          selectedCell={selectedCell}
          selectedProfile={selectedProfile}
          onSelectCell={(c) => {
            setIsStreaming(false);
            setSelectedCell(c);
          }}
          onSelectProfile={(p) => {
            setIsStreaming(false);
            setSelectedProfile(p);
          }}
          onJumpToPoint={handleJumpToCsvRow}
        />

        <DeliverablesHub />

        <PaperMethodologySection
          evaluation={evaluation}
          selectedTrees={numTrees}
          onSelectTrees={setNumTrees}
        />
      </main>

      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-[1440px] mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            ev-soc-random-forest-lab · Baseado em Sulaiman &amp; Mustaffa (2024), Green Energy and
            Intelligent Transportation
          </span>
          <span className="font-mono">Base experimental: A123 LiFePO₄ (DST · US06 · FUDS)</span>
        </div>
      </footer>
    </div>
  );
}
