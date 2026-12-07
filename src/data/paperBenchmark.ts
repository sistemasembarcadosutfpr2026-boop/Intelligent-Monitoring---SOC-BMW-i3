import type { TreeCountOption } from '../types/telemetry';

export interface PaperTable2Entry {
  modelo: string;
  numTrees: TreeCountOption | null;
  best: {
    rmse: number;
    mae: number;
    max: number;
    stdDev: number;
    computeTimeS: number;
  };
  average: {
    rmse: number;
    mae: number;
    max: number;
    stdDev: number;
  };
  otimo: boolean;
}

export const PAPER_METADATA = {
  titulo: 'State of charge estimation for electric vehicles using random forest',
  autores: 'Mohd Herwan Sulaiman, Zuriani Mustaffa',
  afiliacao: 'Universiti Malaysia Pahang Al-Sultan Abdullah (UMPSA)',
  periodico: 'Green Energy and Intelligent Transportation 3 (2024) 100177',
  doi: '10.1016/j.geits.2024.100177',
  veiculoReferencia: 'BMW i3 EV (Pack 60 Ah, 70 viagens reais a 1 Hz)',
  divisaoArtigo: {
    treino: 'Viagens #1 a #60 (945.027 instâncias)',
    teste: 'Viagens #61 a #70 (118.974 instâncias)',
    kFold: 5,
  },
};

export const PAPER_TABLE_2: PaperTable2Entry[] = [
  {
    modelo: 'RF (25 árvores)',
    numTrees: 25,
    best: { rmse: 5.9028, mae: 4.4321, max: 24.2175, stdDev: 5.8999, computeTimeS: 165.28 },
    average: { rmse: 6.0622, mae: 4.5129, max: 25.9245, stdDev: 6.0616 },
    otimo: true,
  },
  {
    modelo: 'RF (50 árvores)',
    numTrees: 50,
    best: { rmse: 5.9256, mae: 4.4152, max: 24.5568, stdDev: 5.9231, computeTimeS: 347.86 },
    average: { rmse: 5.9992, mae: 4.5106, max: 24.2992, stdDev: 5.9982 },
    otimo: false,
  },
  {
    modelo: 'RF (75 árvores)',
    numTrees: 75,
    best: { rmse: 5.9949, mae: 4.4788, max: 24.6938, stdDev: 5.9948, computeTimeS: 526.5 },
    average: { rmse: 6.0226, mae: 4.509, max: 25.1596, stdDev: 6.0216 },
    otimo: false,
  },
  {
    modelo: 'RF (100 árvores)',
    numTrees: 100,
    best: { rmse: 5.9547, mae: 4.4767, max: 25.7958, stdDev: 5.9545, computeTimeS: 656.11 },
    average: { rmse: 5.9895, mae: 4.4894, max: 24.7869, stdDev: 5.9892 },
    otimo: false,
  },
  {
    modelo: 'ELM (Baseline)',
    numTrees: null,
    best: { rmse: 6.3127, mae: 5.1112, max: 27.8597, stdDev: 5.6739, computeTimeS: 1.42 },
    average: { rmse: 6.5647, mae: 4.9866, max: 28.1907, stdDev: 6.1059 },
    otimo: false,
  },
];

export const PAPER_8_STEPS = [
  {
    passo: '01',
    titulo: 'Coleta e Pré-processamento de Dados',
    resumo:
      'Captura dos 4 parâmetros de entrada (Tensão V, Corrente A, Temperatura da bateria °C e Temperatura ambiente °C) com remoção de valores ausentes (NaN) e ruídos de medição.',
  },
  {
    passo: '02',
    titulo: 'Divisão Treinamento e Teste',
    resumo:
      'Separação estrita entre conjunto de treino (no artigo: viagens #1–#60; no laboratório CSV: célula A1-007) e conjunto de teste (viagens #61–#70; no CSV: célula A1-008).',
  },
  {
    passo: '03',
    titulo: 'Configuração do Random Forest',
    resumo:
      'Definição dos hiperparâmetros estruturais do ensemble: número de árvores, profundidade máxima e seleção aleatória de variáveis por divisão (bagging).',
  },
  {
    passo: '04',
    titulo: 'Validação Cruzada k-fold (k = 5)',
    resumo:
      'Particionamento dos dados de treinamento em 5 dobras rotativas para mitigar sobreajuste (overfitting) e verificar generalização sob diferentes ciclos de condução.',
  },
  {
    passo: '05',
    titulo: 'Ajuste de Hiperparâmetros (25 a 100 árvores)',
    resumo:
      'Experimento comparativo avaliando 25, 50, 75 e 100 árvores de decisão para equilibrar acurácia de predição e custo computacional em nuvem/BMS.',
  },
  {
    passo: '06',
    titulo: 'Treinamento do Modelo Ótimo',
    resumo:
      'Seleção da arquitetura com 25 árvores, que atingiu o menor RMSE (5,9028%) com tempo computacional 4x menor que a floresta de 100 árvores.',
  },
  {
    passo: '07',
    titulo: 'Avaliação Quantitativa (RF vs ELM)',
    resumo:
      'Cálculo de RMSE, MAE, MAX ERROR e Desvio Padrão sobre os dados de teste, confrontando o Random Forest contra a rede Extreme Learning Machine (ELM).',
  },
  {
    passo: '08',
    titulo: 'Análise de Resíduos e Integração BMS',
    resumo:
      'Inspeção dos picos de erro (platô LFP/Li-ion entre 10% e 90% de SoC) e validação da inferência contínua para gestão térmica e autonomia veicular.',
  },
];
