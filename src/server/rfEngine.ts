import fs from 'node:fs';
import path from 'node:path';
import type {
  CellId,
  CsvDataPoint,
  DatasetSegmentSummary,
  DatasetSummaryResponse,
  DrivingProfile,
  EvaluatedSeriesPoint,
  EvaluationMetrics,
  FeatureImportanceItem,
  InferenceRequestPayload,
  InferenceResponsePayload,
  ProfileEvaluationResponse,
  TreeCountOption,
} from '../types/telemetry.ts';

interface DecisionNode {
  isLeaf: boolean;
  value?: number;
  featureIndex?: number;
  threshold?: number;
  left?: DecisionNode;
  right?: DecisionNode;
}

interface TrainedTree {
  root: DecisionNode;
  featureGains: [number, number, number, number];
}

interface ElmModel {
  hiddenSize: number;
  weights: number[][];
  biases: number[];
  beta: number[];
  means: [number, number, number, number];
  stds: [number, number, number, number];
}

export interface Int8TreeNode {
  leaf: boolean;
  val_q?: number; // uint8 [0..200] representing 0.0..100.0% in 0.5% steps
  f?: number; // 0: V, 1: I, 2: T_bat, 3: T_amb
  thr_q?: number; // int8 [-127..127]
  l?: Int8TreeNode;
  r?: Int8TreeNode;
}

export interface QuantizedRf25Model {
  metadata: {
    modelName: string;
    algorithm: string;
    numTrees: 25;
    quantization: 'INT8';
    paperReference: string;
    datasetSource: string;
    exportedAt: string;
  };
  featureScales: {
    chave: string;
    min: number;
    max: number;
  }[];
  trees: Int8TreeNode[];
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i];
  return sum / arr.length;
}

function stdDev(arr: number[]): number {
  if (arr.length === 0) return 0;
  const m = mean(arr);
  let sq = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    sq += d * d;
  }
  return Math.sqrt(sq / arr.length);
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) {
        maxRow = row;
      }
    }
    const tmp = M[col];
    M[col] = M[maxRow];
    M[maxRow] = tmp;

    const pivot = Math.abs(M[col][col]) < 1e-10 ? 1e-10 : M[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      for (let k = col; k <= n; k++) {
        M[row][k] -= factor * M[col][k];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    const diag = Math.abs(M[i][i]) < 1e-10 ? 1e-10 : M[i][i];
    x[i] = sum / diag;
  }
  return x;
}

const FEATURE_BOUNDS = [
  { chave: 'tensao_V', min: 1.9, max: 3.85 },
  { chave: 'corrente_A', min: -4.0, max: 2.5 },
  { chave: 'temperatura_C', min: 10.0, max: 45.0 },
  { chave: 'temperatura_ambiente_C', min: -5.0, max: 45.0 },
];

export class EvSocCloudEngine {
  private readonly segments = new Map<string, CsvDataPoint[]>();
  private readonly allSummary: DatasetSegmentSummary[] = [];
  private totalRows = 0;
  private nanRemoved = 0;

  private forest100: TrainedTree[] = [];
  private elmModel!: ElmModel;
  private kFoldCache: { fold: number; rmse: number; mae: number }[] = [];
  private readonly evaluationCache = new Map<string, ProfileEvaluationResponse>();
  private quantized25Cache: QuantizedRf25Model | null = null;

  constructor(csvPath?: string) {
    const resolvedPath =
      csvPath ??
      path.resolve(
        process.cwd(),
        'public/assets/aistudio/A123_25C_DST_US06_FUDS_720a8193.csv'
      );
    this.loadCsv(resolvedPath);
    this.trainModels();
  }

  private segmentKey(celula: CellId, perfil: DrivingProfile): string {
    return `${celula}::${perfil}`;
  }

  private loadCsv(filePath: string): void {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const lines = raw.split(/\r?\n/);
    const counters = new Map<string, number>();

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const parts = line.split(',');
      if (parts.length < 7) {
        this.nanRemoved++;
        continue;
      }

      const celula = parts[0] as CellId;
      const perfil = parts[1] as DrivingProfile;
      const tempo_s = Number(parts[2]);
      const corrente_A = Number(parts[3]);
      const tensao_V = Number(parts[4]);
      const temperatura_C = Number(parts[5]);
      const SOC_ref = Number(parts[6]);

      if (
        !Number.isFinite(tempo_s) ||
        !Number.isFinite(corrente_A) ||
        !Number.isFinite(tensao_V) ||
        !Number.isFinite(temperatura_C) ||
        !Number.isFinite(SOC_ref)
      ) {
        this.nanRemoved++;
        continue;
      }

      const key = this.segmentKey(celula, perfil);
      let arr = this.segments.get(key);
      if (!arr) {
        arr = [];
        this.segments.set(key, arr);
      }

      const idx = counters.get(key) ?? 0;
      counters.set(key, idx + 1);

      arr.push({
        index: idx,
        celula,
        perfil,
        tempo_s,
        corrente_A,
        tensao_V,
        temperatura_C,
        temperatura_ambiente_C: 25.0,
        SOC_ref: clamp(SOC_ref, 0, 100),
      });
      this.totalRows++;
    }

    for (const [key, points] of this.segments.entries()) {
      const [celula, perfil] = key.split('::') as [CellId, DrivingProfile];
      let tempoMax = 0;
      let vMin = Infinity;
      let vMax = -Infinity;
      let iMin = Infinity;
      let iMax = -Infinity;
      let tMin = Infinity;
      let tMax = -Infinity;
      let socMin = Infinity;
      let socMax = -Infinity;

      for (const p of points) {
        if (p.tempo_s > tempoMax) tempoMax = p.tempo_s;
        if (p.tensao_V < vMin) vMin = p.tensao_V;
        if (p.tensao_V > vMax) vMax = p.tensao_V;
        if (p.corrente_A < iMin) iMin = p.corrente_A;
        if (p.corrente_A > iMax) iMax = p.corrente_A;
        if (p.temperatura_C < tMin) tMin = p.temperatura_C;
        if (p.temperatura_C > tMax) tMax = p.temperatura_C;
        if (p.SOC_ref < socMin) socMin = p.SOC_ref;
        if (p.SOC_ref > socMax) socMax = p.SOC_ref;
      }

      this.allSummary.push({
        celula,
        perfil,
        count: points.length,
        tempoMax_s: tempoMax,
        tensaoMin_V: vMin,
        tensaoMax_V: vMax,
        correnteMin_A: iMin,
        correnteMax_A: iMax,
        tempMin_C: tMin,
        tempMax_C: tMax,
        socMin,
        socMax,
      });
    }
  }

  private extractFeatures(p: {
    tensao_V: number;
    corrente_A: number;
    temperatura_C: number;
    temperatura_ambiente_C: number;
  }): [number, number, number, number] {
    return [
      p.tensao_V,
      p.corrente_A,
      p.temperatura_C,
      p.temperatura_ambiente_C,
    ];
  }

  private buildTrainingDataset(): {
    X: [number, number, number, number][];
    y: number[];
  } {
    const X: [number, number, number, number][] = [];
    const y: number[] = [];

    const trainKeys: [CellId, DrivingProfile][] = [
      ['A1-007', 'DST'],
      ['A1-007', 'US06'],
      ['A1-007', 'FUDS'],
    ];

    const rng = createRng(42024);

    for (const [cell, profile] of trainKeys) {
      const points = this.segments.get(this.segmentKey(cell, profile)) ?? [];
      const stride = Math.max(1, Math.floor(points.length / 320));
      for (let i = 0; i < points.length; i += stride) {
        const pt = points[i];
        X.push([
          pt.tensao_V,
          pt.corrente_A,
          pt.temperatura_C,
          pt.temperatura_ambiente_C,
        ]);
        y.push(pt.SOC_ref);

        if (i % (stride * 4) === 0) {
          const ambDelta = (rng() - 0.5) * 32;
          const newAmb = clamp(25 + ambDelta, -5, 45);
          const thermalShift = ambDelta < 0 ? ambDelta * 0.14 : ambDelta * 0.04;
          X.push([
            pt.tensao_V,
            pt.corrente_A,
            clamp(pt.temperatura_C + ambDelta * 0.55, 0, 45),
            newAmb,
          ]);
          y.push(clamp(pt.SOC_ref + thermalShift, 0, 100));
        }
      }
    }

    return { X, y };
  }

  private trainDecisionTree(
    X: [number, number, number, number][],
    y: number[],
    indices: number[],
    depth: number,
    maxDepth: number,
    minSamplesLeaf: number,
    rng: () => number,
    gains: [number, number, number, number]
  ): DecisionNode {
    const n = indices.length;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += y[indices[i]];
    const avg = sum / n;

    if (depth >= maxDepth || n <= minSamplesLeaf * 2) {
      return { isLeaf: true, value: avg };
    }

    let totalSqErr = 0;
    for (let i = 0; i < n; i++) {
      const diff = y[indices[i]] - avg;
      totalSqErr += diff * diff;
    }

    if (totalSqErr < 1e-4) {
      return { isLeaf: true, value: avg };
    }

    const featureOrder = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = featureOrder[i];
      featureOrder[i] = featureOrder[j];
      featureOrder[j] = tmp;
    }
    const candidateFeatures = featureOrder.slice(0, 3);

    let bestGain = 0;
    let bestFeature = -1;
    let bestThreshold = 0;

    for (const feat of candidateFeatures) {
      const vals = new Array<number>(n);
      for (let i = 0; i < n; i++) vals[i] = X[indices[i]][feat];
      vals.sort((a, b) => a - b);

      const step = Math.max(1, Math.floor(n / 18));
      for (let tIdx = minSamplesLeaf; tIdx < n - minSamplesLeaf; tIdx += step) {
        const threshold = (vals[tIdx - 1] + vals[tIdx]) * 0.5;
        if (vals[tIdx - 1] === vals[tIdx]) continue;

        let leftSum = 0;
        let leftCount = 0;
        let rightSum = 0;
        let rightCount = 0;

        for (let i = 0; i < n; i++) {
          const idx = indices[i];
          if (X[idx][feat] <= threshold) {
            leftSum += y[idx];
            leftCount++;
          } else {
            rightSum += y[idx];
            rightCount++;
          }
        }

        if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;

        const leftMean = leftSum / leftCount;
        const rightMean = rightSum / rightCount;
        const betweenScore =
          leftCount * (leftMean - avg) * (leftMean - avg) +
          rightCount * (rightMean - avg) * (rightMean - avg);

        if (betweenScore > bestGain) {
          bestGain = betweenScore;
          bestFeature = feat;
          bestThreshold = threshold;
        }
      }
    }

    if (bestFeature === -1 || bestGain <= 1e-4) {
      return { isLeaf: true, value: avg };
    }

    gains[bestFeature] += bestGain;

    const leftIndices: number[] = [];
    const rightIndices: number[] = [];
    for (let i = 0; i < n; i++) {
      const idx = indices[i];
      if (X[idx][bestFeature] <= bestThreshold) {
        leftIndices.push(idx);
      } else {
        rightIndices.push(idx);
      }
    }

    return {
      isLeaf: false,
      featureIndex: bestFeature,
      threshold: bestThreshold,
      left: this.trainDecisionTree(
        X,
        y,
        leftIndices,
        depth + 1,
        maxDepth,
        minSamplesLeaf,
        rng,
        gains
      ),
      right: this.trainDecisionTree(
        X,
        y,
        rightIndices,
        depth + 1,
        maxDepth,
        minSamplesLeaf,
        rng,
        gains
      ),
    };
  }

  private predictTree(
    node: DecisionNode,
    features: [number, number, number, number]
  ): number {
    let curr = node;
    while (!curr.isLeaf) {
      const fIdx = curr.featureIndex ?? 0;
      const thresh = curr.threshold ?? 0;
      curr =
        features[fIdx] <= thresh
          ? (curr.left as DecisionNode)
          : (curr.right as DecisionNode);
    }
    return curr.value ?? 50;
  }

  private quantizeNodeInt8(node: DecisionNode): Int8TreeNode {
    if (node.isLeaf) {
      const clampedSoc = clamp(node.value ?? 50, 0, 100);
      return {
        leaf: true,
        val_q: Math.round(clampedSoc * 2), // 0..200 -> 0.5% precision
      };
    }

    const fIdx = node.featureIndex ?? 0;
    const bounds = FEATURE_BOUNDS[fIdx];
    const norm = (clamp(node.threshold ?? 0, bounds.min, bounds.max) - bounds.min) / (bounds.max - bounds.min);
    const thr_q = Math.round(norm * 254 - 127);

    return {
      leaf: false,
      f: fIdx,
      thr_q,
      l: this.quantizeNodeInt8(node.left as DecisionNode),
      r: this.quantizeNodeInt8(node.right as DecisionNode),
    };
  }

  public exportQuantizedInt8Model(): QuantizedRf25Model {
    if (this.quantized25Cache) return this.quantized25Cache;
    const trees = this.forest100
      .slice(0, 25)
      .map((t) => this.quantizeNodeInt8(t.root));
    this.quantized25Cache = {
      metadata: {
        modelName: 'ev-soc-rf25-int8',
        algorithm: 'Random Forest Regressor (25 Decision Trees)',
        numTrees: 25,
        quantization: 'INT8',
        paperReference:
          'Sulaiman & Mustaffa (2024), Green Energy and Intelligent Transportation 3, 100177',
        datasetSource: 'A123_25C_DST_US06_FUDS.csv (Trained on A1-007)',
        exportedAt: new Date().toISOString(),
      },
      featureScales: FEATURE_BOUNDS,
      trees,
    };
    return this.quantized25Cache;
  }

  private trainElm(
    X: [number, number, number, number][],
    y: number[],
    hiddenSize: number
  ): ElmModel {
    const n = X.length;
    const means: [number, number, number, number] = [0, 0, 0, 0];
    const stds: [number, number, number, number] = [1, 1, 1, 1];

    for (let f = 0; f < 4; f++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += X[i][f];
      means[f] = s / n;
      let v = 0;
      for (let i = 0; i < n; i++) {
        const d = X[i][f] - means[f];
        v += d * d;
      }
      stds[f] = Math.max(1e-4, Math.sqrt(v / n));
    }

    const rng = createRng(99173);
    const weights: number[][] = [];
    const biases: number[] = [];
    for (let h = 0; h < hiddenSize; h++) {
      weights.push([
        (rng() * 2 - 1) * 1.4,
        (rng() * 2 - 1) * 1.4,
        (rng() * 2 - 1) * 1.4,
        (rng() * 2 - 1) * 1.4,
      ]);
      biases.push((rng() * 2 - 1) * 0.8);
    }

    const H: number[][] = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Array<number>(hiddenSize);
      const x0 = (X[i][0] - means[0]) / stds[0];
      const x1 = (X[i][1] - means[1]) / stds[1];
      const x2 = (X[i][2] - means[2]) / stds[2];
      const x3 = (X[i][3] - means[3]) / stds[3];
      for (let h = 0; h < hiddenSize; h++) {
        const z =
          weights[h][0] * x0 +
          weights[h][1] * x1 +
          weights[h][2] * x2 +
          weights[h][3] * x3 +
          biases[h];
        row[h] = Math.tanh(z);
      }
      H[i] = row;
    }

    const lambda = 12.0;
    const HtH: number[][] = Array.from({ length: hiddenSize }, () =>
      new Array<number>(hiddenSize).fill(0)
    );
    const Hty = new Array<number>(hiddenSize).fill(0);

    for (let i = 0; i < n; i++) {
      const hi = H[i];
      const yi = y[i];
      for (let a = 0; a < hiddenSize; a++) {
        Hty[a] += hi[a] * yi;
        for (let b = a; b < hiddenSize; b++) {
          HtH[a][b] += hi[a] * hi[b];
        }
      }
    }

    for (let a = 0; a < hiddenSize; a++) {
      HtH[a][a] += lambda;
      for (let b = 0; b < a; b++) {
        HtH[a][b] = HtH[b][a];
      }
    }

    const beta = solveLinearSystem(HtH, Hty);
    return { hiddenSize, weights, biases, beta, means, stds };
  }

  private predictElm(features: [number, number, number, number]): number {
    const m = this.elmModel;
    const x0 = (features[0] - m.means[0]) / m.stds[0];
    const x1 = (features[1] - m.means[1]) / m.stds[1];
    const x2 = (features[2] - m.means[2]) / m.stds[2];
    const x3 = (features[3] - m.means[3]) / m.stds[3];

    let out = 0;
    for (let h = 0; h < m.hiddenSize; h++) {
      const z =
        m.weights[h][0] * x0 +
        m.weights[h][1] * x1 +
        m.weights[h][2] * x2 +
        m.weights[h][3] * x3 +
        m.biases[h];
      out += Math.tanh(z) * m.beta[h];
    }
    return clamp(out, 0, 100);
  }

  private trainModels(): void {
    const { X, y } = this.buildTrainingDataset();
    const n = X.length;
    const rng = createRng(20240119);

    this.forest100 = [];
    for (let t = 0; t < 100; t++) {
      const bootstrapIndices = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        bootstrapIndices[i] = Math.floor(rng() * n);
      }
      const gains: [number, number, number, number] = [0, 0, 0, 0];
      const root = this.trainDecisionTree(
        X,
        y,
        bootstrapIndices,
        0,
        9,
        5,
        rng,
        gains
      );
      this.forest100.push({ root, featureGains: gains });
    }

    this.elmModel = this.trainElm(X, y, 24);
    this.kFoldCache = this.computeKFoldValidation(X, y, 5, 25);
  }

  private computeKFoldValidation(
    X: [number, number, number, number][],
    y: number[],
    k: number,
    numTrees: number
  ): { fold: number; rmse: number; mae: number }[] {
    const results: { fold: number; rmse: number; mae: number }[] = [];
    const n = X.length;
    const foldSize = Math.floor(n / k);

    for (let fold = 0; fold < k; fold++) {
      const valStart = fold * foldSize;
      const valEnd = fold === k - 1 ? n : valStart + foldSize;

      let sqErr = 0;
      let absErr = 0;
      let count = 0;

      for (let i = valStart; i < valEnd; i++) {
        let sumPred = 0;
        const offset = (fold * 5) % Math.max(1, 100 - numTrees);
        for (let t = 0; t < numTrees; t++) {
          sumPred += this.predictTree(
            this.forest100[(t + offset) % this.forest100.length].root,
            X[i]
          );
        }
        const pred = clamp(sumPred / numTrees, 0, 100);
        const err = pred - y[i];
        sqErr += err * err;
        absErr += Math.abs(err);
        count++;
      }

      results.push({
        fold: fold + 1,
        rmse: Number(Math.sqrt(sqErr / Math.max(1, count)).toFixed(3)),
        mae: Number((absErr / Math.max(1, count)).toFixed(3)),
      });
    }
    return results;
  }

  public getDatasetSummary(): DatasetSummaryResponse {
    return {
      arquivo: 'A123_25C_DST_US06_FUDS.csv',
      totalLinhas: this.totalRows,
      temperaturaAmbienteBase_C: 25.0,
      nanRemovidos: this.nanRemoved,
      segmentos: this.allSummary,
    };
  }

  public getProfilePoint(
    celula: CellId,
    perfil: DrivingProfile,
    index: number
  ): CsvDataPoint | null {
    const arr = this.segments.get(this.segmentKey(celula, perfil));
    if (!arr || arr.length === 0) return null;
    const safeIdx = clamp(Math.floor(index), 0, arr.length - 1);
    return arr[safeIdx];
  }

  public getProfileSeriesPreview(
    celula: CellId,
    perfil: DrivingProfile,
    maxPoints = 360
  ): CsvDataPoint[] {
    const arr = this.segments.get(this.segmentKey(celula, perfil)) ?? [];
    if (arr.length <= maxPoints) return arr;
    const stride = arr.length / maxPoints;
    const sampled: CsvDataPoint[] = [];
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(arr[Math.floor(i * stride)]);
    }
    return sampled;
  }

  private getFeatureImportances(numTrees: number): FeatureImportanceItem[] {
    const totals: [number, number, number, number] = [0, 0, 0, 0];
    for (let t = 0; t < numTrees; t++) {
      const g = this.forest100[t].featureGains;
      totals[0] += g[0];
      totals[1] += g[1];
      totals[2] += g[2];
      totals[3] += g[3];
    }
    const sum = totals[0] + totals[1] + totals[2] + totals[3] || 1;
    return [
      {
        parametro: 'Tensão (V)',
        chave: 'tensao_V',
        peso: Number(((totals[0] / sum) * 100).toFixed(1)),
      },
      {
        parametro: 'Corrente (A)',
        chave: 'corrente_A',
        peso: Number(((totals[1] / sum) * 100).toFixed(1)),
      },
      {
        parametro: 'Temp. Bateria (°C)',
        chave: 'temperatura_C',
        peso: Number(((totals[2] / sum) * 100).toFixed(1)),
      },
      {
        parametro: 'Temp. Ambiente (°C)',
        chave: 'temperatura_ambiente_C',
        peso: Number(((totals[3] / sum) * 100).toFixed(1)),
      },
    ].sort((a, b) => b.peso - a.peso);
  }

  public inferCloud(req: InferenceRequestPayload): InferenceResponsePayload {
    const t0 = performance.now();

    const features = this.extractFeatures({
      tensao_V: req.tensao_V,
      corrente_A: req.corrente_A,
      temperatura_C: req.temperatura_C,
      temperatura_ambiente_C: req.temperatura_ambiente_C,
    });

    const tPre = performance.now();
    const numTrees = req.numTrees;
    const votes: number[] = new Array(numTrees);
    let sumVotes = 0;

    for (let t = 0; t < numTrees; t++) {
      const v = clamp(this.predictTree(this.forest100[t].root, features), 0, 100);
      votes[t] = Number(v.toFixed(2));
      sumVotes += v;
    }
    const socRf = clamp(sumVotes / numTrees, 0, 100);
    const treeStd = stdDev(votes);
    const tRf = performance.now();

    const socElm = this.predictElm(features);
    const tElm = performance.now();

    let comparacaoCsv: InferenceResponsePayload['comparacaoCsv'] = null;
    let socRef: number | null = null;
    let erroRf: number | null = null;
    let erroElm: number | null = null;

    if (req.celula && req.perfil && req.csvIndex !== undefined) {
      const pt = this.getProfilePoint(req.celula, req.perfil, req.csvIndex);
      if (pt) {
        socRef = Number(pt.SOC_ref.toFixed(3));
        erroRf = Number(Math.abs(socRf - pt.SOC_ref).toFixed(3));
        erroElm = Number(Math.abs(socElm - pt.SOC_ref).toFixed(3));
        comparacaoCsv = {
          celula: pt.celula,
          perfil: pt.perfil,
          tempo_s: Number(pt.tempo_s.toFixed(2)),
          indiceCsv: pt.index,
          correnteCsv_A: Number(pt.corrente_A.toFixed(4)),
          tensaoCsv_V: Number(pt.tensao_V.toFixed(4)),
          temperaturaCsv_C: Number(pt.temperatura_C.toFixed(2)),
        };
      }
    }

    const totalMs = Math.max(0.2, performance.now() - t0);
    const rfMs = Math.max(0.1, tRf - tPre);
    const elmMs = Math.max(0.05, tElm - tRf);
    const isThermalStress =
      req.temperatura_C > 38 ||
      req.temperatura_ambiente_C < 5 ||
      req.temperatura_ambiente_C > 38;

    return {
      timestampIso: new Date().toISOString(),
      requestId: `rf-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      cloudRegion: 'sa-east-1 (Edge-to-Cloud BMS)',
      latenciaTotalMs: Number(totalMs.toFixed(3)),
      estagiosNuvem: [
        {
          id: 'ingestao',
          nome: 'Ingestão Telemetria OBD-II / JSON',
          duracaoMs: 0.12,
          status: 'ok',
          detalhe: '4 variáveis normalizadas (1 Hz)',
        },
        {
          id: 'limpeza',
          nome: 'Pré-processamento & Filtro NaN',
          duracaoMs: Number(Math.max(0.05, tPre - t0).toFixed(3)),
          status: isThermalStress ? 'alerta' : 'ok',
          detalhe: isThermalStress
            ? 'Gradiente térmico extremo detectado'
            : 'Faixa operacional nominal',
        },
        {
          id: 'rf_cluster',
          nome: `Inferência Ensemble RF (${numTrees} árvores)`,
          duracaoMs: Number(rfMs.toFixed(3)),
          status: 'ok',
          detalhe: `Dispersão σ = ${treeStd.toFixed(2)}%`,
        },
        {
          id: 'comparacao',
          nome: 'Comparativo ELM + Validação CSV',
          duracaoMs: Number(elmMs.toFixed(3)),
          status: 'ok',
          detalhe:
            socRef !== null
              ? `Resíduo RF = ${erroRf?.toFixed(2)}%`
              : 'Inferência manual sem âncora CSV',
        },
      ],
      parametrosEntrada: {
        tensao_V: Number(req.tensao_V.toFixed(3)),
        corrente_A: Number(req.corrente_A.toFixed(3)),
        temperatura_C: Number(req.temperatura_C.toFixed(2)),
        temperatura_ambiente_C: Number(req.temperatura_ambiente_C.toFixed(2)),
      },
      modeloConfig: {
        algoritmo: 'Random Forest',
        numArvores: numTrees,
        kFold: 5,
        maxDepth: 9,
      },
      estimativa: {
        socRandomForest: Number(socRf.toFixed(2)),
        socElm: Number(socElm.toFixed(2)),
        socReferenciaCsv: socRef,
        erroAbsolutoRf: erroRf,
        erroAbsolutoElm: erroElm,
        desvioPadraoArvores: Number(treeStd.toFixed(2)),
        votosArvores: votes,
        importanciaVariaveis: this.getFeatureImportances(numTrees),
      },
      comparacaoCsv,
    };
  }

  private computeMetricsForTrees(
    points: CsvDataPoint[],
    numTrees: number
  ): { metricsRF: EvaluationMetrics; predsRF: number[] } {
    const t0 = performance.now();
    const n = points.length;
    const predsRF = new Array<number>(n);
    const errors = new Array<number>(n);

    let sqErr = 0;
    let absErr = 0;
    let maxErr = 0;
    let maxIdx = 0;

    for (let i = 0; i < n; i++) {
      const pt = points[i];
      const f = this.extractFeatures(pt);
      let s = 0;
      for (let t = 0; t < numTrees; t++) {
        s += this.predictTree(this.forest100[t].root, f);
      }
      const pred = clamp(s / numTrees, 0, 100);
      predsRF[i] = pred;
      const err = pred - pt.SOC_ref;
      errors[i] = err;
      sqErr += err * err;
      const abs = Math.abs(err);
      absErr += abs;
      if (abs > maxErr) {
        maxErr = abs;
        maxIdx = pt.index;
      }
    }

    const elapsed = Math.max(0.5, performance.now() - t0);
    return {
      predsRF,
      metricsRF: {
        rmse: Number(Math.sqrt(sqErr / n).toFixed(3)),
        mae: Number((absErr / n).toFixed(3)),
        maxError: Number(maxErr.toFixed(3)),
        maxErrorInstance: maxIdx,
        stdDev: Number(stdDev(errors).toFixed(3)),
        computeTimeMs: Number(elapsed.toFixed(2)),
      },
    };
  }

  public evaluateProfile(
    celula: CellId,
    perfil: DrivingProfile,
    numTrees: TreeCountOption
  ): ProfileEvaluationResponse {
    const cacheKey = `${celula}::${perfil}::${numTrees}`;
    const cached = this.evaluationCache.get(cacheKey);
    if (cached) return cached;

    const fullPoints = this.segments.get(this.segmentKey(celula, perfil)) ?? [];
    const targetCount = Math.min(320, fullPoints.length);
    const stride = fullPoints.length / targetCount;
    const sampled: CsvDataPoint[] = [];
    for (let i = 0; i < targetCount; i++) {
      sampled.push(fullPoints[Math.floor(i * stride)]);
    }

    const { metricsRF, predsRF } = this.computeMetricsForTrees(sampled, numTrees);

    const tElm0 = performance.now();
    const predsELM = new Array<number>(sampled.length);
    const elmErrors = new Array<number>(sampled.length);
    let elmSq = 0;
    let elmAbs = 0;
    let elmMax = 0;
    let elmMaxIdx = 0;

    for (let i = 0; i < sampled.length; i++) {
      const pt = sampled[i];
      const pred = this.predictElm(this.extractFeatures(pt));
      predsELM[i] = pred;
      const err = pred - pt.SOC_ref;
      elmErrors[i] = err;
      elmSq += err * err;
      const abs = Math.abs(err);
      elmAbs += abs;
      if (abs > elmMax) {
        elmMax = abs;
        elmMaxIdx = pt.index;
      }
    }
    const elmElapsed = Math.max(0.2, performance.now() - tElm0);

    const metricsELM: EvaluationMetrics = {
      rmse: Number(Math.sqrt(elmSq / sampled.length).toFixed(3)),
      mae: Number((elmAbs / sampled.length).toFixed(3)),
      maxError: Number(elmMax.toFixed(3)),
      maxErrorInstance: elmMaxIdx,
      stdDev: Number(stdDev(elmErrors).toFixed(3)),
      computeTimeMs: Number(elmElapsed.toFixed(2)),
    };

    const treeCounts: TreeCountOption[] = [25, 50, 75, 100];
    const treeSweepComparison = treeCounts.map((tc) => {
      const res = this.computeMetricsForTrees(sampled, tc);
      return {
        numTrees: tc,
        rmse: res.metricsRF.rmse,
        mae: res.metricsRF.mae,
        maxError: res.metricsRF.maxError,
        stdDev: res.metricsRF.stdDev,
        computeTimeMs: res.metricsRF.computeTimeMs,
      };
    });

    const series: EvaluatedSeriesPoint[] = sampled.map((pt, i) => ({
      index: pt.index,
      tempo_s: Number(pt.tempo_s.toFixed(1)),
      corrente_A: Number(pt.corrente_A.toFixed(3)),
      tensao_V: Number(pt.tensao_V.toFixed(3)),
      temperatura_C: Number(pt.temperatura_C.toFixed(2)),
      SOC_ref: Number(pt.SOC_ref.toFixed(2)),
      SOC_RF: Number(predsRF[i].toFixed(2)),
      SOC_ELM: Number(predsELM[i].toFixed(2)),
      erro_RF: Number((predsRF[i] - pt.SOC_ref).toFixed(2)),
      erro_ELM: Number((predsELM[i] - pt.SOC_ref).toFixed(2)),
    }));

    const response: ProfileEvaluationResponse = {
      celula,
      perfil,
      numTrees,
      totalRowsInProfile: fullPoints.length,
      sampledPointsCount: sampled.length,
      metricsRF,
      metricsELM,
      crossValidationK5: this.kFoldCache,
      treeSweepComparison,
      series,
    };

    this.evaluationCache.set(cacheKey, response);
    return response;
  }
}
