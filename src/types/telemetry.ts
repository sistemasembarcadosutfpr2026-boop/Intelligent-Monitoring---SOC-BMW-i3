export type CellId = 'A1-007' | 'A1-008';
export type DrivingProfile = 'DST' | 'US06' | 'FUDS';
export type TreeCountOption = 25 | 50 | 75 | 100;

export interface CsvDataPoint {
  index: number;
  celula: CellId;
  perfil: DrivingProfile;
  tempo_s: number;
  corrente_A: number;
  tensao_V: number;
  temperatura_C: number;
  temperatura_ambiente_C: number;
  SOC_ref: number;
}

export interface InferenceRequestPayload {
  tensao_V: number;
  corrente_A: number;
  temperatura_C: number;
  temperatura_ambiente_C: number;
  numTrees: TreeCountOption;
  celula?: CellId;
  perfil?: DrivingProfile;
  csvIndex?: number;
}

export interface CloudPipelineStage {
  id: string;
  nome: string;
  duracaoMs: number;
  status: 'ok' | 'alerta';
  detalhe: string;
}

export interface FeatureImportanceItem {
  parametro: string;
  chave: string;
  peso: number;
}

export interface InferenceResponsePayload {
  timestampIso: string;
  requestId: string;
  cloudRegion: string;
  latenciaTotalMs: number;
  estagiosNuvem: CloudPipelineStage[];
  parametrosEntrada: {
    tensao_V: number;
    corrente_A: number;
    temperatura_C: number;
    temperatura_ambiente_C: number;
  };
  modeloConfig: {
    algoritmo: 'Random Forest';
    numArvores: TreeCountOption;
    kFold: number;
    maxDepth: number;
  };
  estimativa: {
    socRandomForest: number;
    socElm: number;
    socReferenciaCsv: number | null;
    erroAbsolutoRf: number | null;
    erroAbsolutoElm: number | null;
    desvioPadraoArvores: number;
    votosArvores: number[];
    importanciaVariaveis: FeatureImportanceItem[];
  };
  comparacaoCsv: {
    celula: CellId;
    perfil: DrivingProfile;
    tempo_s: number;
    indiceCsv: number;
    correnteCsv_A: number;
    tensaoCsv_V: number;
    temperaturaCsv_C: number;
  } | null;
}

export interface EvaluationMetrics {
  rmse: number;
  mae: number;
  maxError: number;
  maxErrorInstance: number;
  stdDev: number;
  computeTimeMs: number;
}

export interface EvaluatedSeriesPoint {
  index: number;
  tempo_s: number;
  corrente_A: number;
  tensao_V: number;
  temperatura_C: number;
  SOC_ref: number;
  SOC_RF: number;
  SOC_ELM: number;
  erro_RF: number;
  erro_ELM: number;
}

export interface ProfileEvaluationResponse {
  celula: CellId;
  perfil: DrivingProfile;
  numTrees: TreeCountOption;
  totalRowsInProfile: number;
  sampledPointsCount: number;
  metricsRF: EvaluationMetrics;
  metricsELM: EvaluationMetrics;
  crossValidationK5: {
    fold: number;
    rmse: number;
    mae: number;
  }[];
  treeSweepComparison: {
    numTrees: TreeCountOption;
    rmse: number;
    mae: number;
    maxError: number;
    stdDev: number;
    computeTimeMs: number;
  }[];
  series: EvaluatedSeriesPoint[];
}

export interface DatasetSegmentSummary {
  celula: CellId;
  perfil: DrivingProfile;
  count: number;
  tempoMax_s: number;
  tensaoMin_V: number;
  tensaoMax_V: number;
  correnteMin_A: number;
  correnteMax_A: number;
  tempMin_C: number;
  tempMax_C: number;
  socMin: number;
  socMax: number;
}

export interface DatasetSummaryResponse {
  arquivo: string;
  totalLinhas: number;
  temperaturaAmbienteBase_C: number;
  nanRemovidos: number;
  segmentos: DatasetSegmentSummary[];
}
