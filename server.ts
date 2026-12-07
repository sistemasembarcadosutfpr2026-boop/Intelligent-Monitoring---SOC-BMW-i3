import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { EvSocCloudEngine } from './src/server/rfEngine.ts';
import type {
  CellId,
  DrivingProfile,
  InferenceRequestPayload,
  TreeCountOption,
} from './src/types/telemetry.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function parseCell(value: unknown): CellId {
  return value === 'A1-007' ? 'A1-007' : 'A1-008';
}

function parseProfile(value: unknown): DrivingProfile {
  if (value === 'US06' || value === 'FUDS') return value;
  return 'DST';
}

function parseTrees(value: unknown): TreeCountOption {
  const n = Number(value);
  if (n === 50 || n === 75 || n === 100) return n;
  return 25;
}

const SAFE_DELIVERABLE_FILES: Record<string, string> = {
  'README.md': 'README.md',
  'edge_raspberry_pi/raspberry_pi_soc_inference.py':
    'edge_raspberry_pi/raspberry_pi_soc_inference.py',
  'edge_raspberry_pi/model_rf25_int8.json':
    'edge_raspberry_pi/model_rf25_int8.json',
  'vscode_standalone_demo/index.html': 'vscode_standalone_demo/index.html',
  'vscode_standalone_demo/styles.css': 'vscode_standalone_demo/styles.css',
  'vscode_standalone_demo/simulator.js': 'vscode_standalone_demo/simulator.js',
  'docs/technical_report.md': 'docs/technical_report.md',
  'docs/dataset_a123_schema.json': 'docs/dataset_a123_schema.json',
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const tStart = performance.now();
  const engine = new EvSocCloudEngine();
  const bootMs = (performance.now() - tStart).toFixed(1);
  console.log(
    `[Cloud Engine] CSV carregado, Random Forest (100 árvores) + ELM treinados em ${bootMs} ms`
  );

  // Sync quantized INT8 model on startup so edge_raspberry_pi/model_rf25_int8.json stays fresh
  try {
    const int8Path = path.resolve(
      process.cwd(),
      'edge_raspberry_pi/model_rf25_int8.json'
    );
    fs.mkdirSync(path.dirname(int8Path), { recursive: true });
    fs.writeFileSync(
      int8Path,
      JSON.stringify(engine.exportQuantizedInt8Model(), null, 2),
      'utf-8'
    );
  } catch (err) {
    console.warn('[Edge Sync] Aviso ao gravar model_rf25_int8.json:', err);
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', bootMs: Number(bootMs) });
  });

  app.get('/api/dataset/summary', (_req, res) => {
    res.json(engine.getDatasetSummary());
  });

  app.get('/api/dataset/series', (req, res) => {
    const celula = parseCell(req.query.celula);
    const perfil = parseProfile(req.query.perfil);
    const maxPoints = Math.min(
      1000,
      Math.max(50, Number(req.query.maxPoints) || 360)
    );
    const points = engine.getProfileSeriesPreview(celula, perfil, maxPoints);
    res.json({ celula, perfil, points });
  });

  app.get('/api/edge/model-int8', (_req, res) => {
    res.json(engine.exportQuantizedInt8Model());
  });

  app.get('/api/deliverables/file', (req, res) => {
    const requested = String(req.query.path ?? '');
    const safeRel = SAFE_DELIVERABLE_FILES[requested];
    if (!safeRel) {
      res.status(404).json({ error: 'Entregável não encontrado.' });
      return;
    }
    const fullPath = path.resolve(process.cwd(), safeRel);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Arquivo ainda não gerado.' });
      return;
    }
    const content = fs.readFileSync(fullPath, 'utf-8');
    res.json({ path: safeRel, content });
  });

  app.post('/api/cloud/infer', (req, res) => {
    const body = (req.body ?? {}) as Partial<InferenceRequestPayload>;
    const tensao_V = Number(body.tensao_V);
    const corrente_A = Number(body.corrente_A);
    const temperatura_C = Number(body.temperatura_C);
    const temperatura_ambiente_C = Number(body.temperatura_ambiente_C);

    if (
      !Number.isFinite(tensao_V) ||
      !Number.isFinite(corrente_A) ||
      !Number.isFinite(temperatura_C) ||
      !Number.isFinite(temperatura_ambiente_C)
    ) {
      res.status(400).json({
        error:
          'Parâmetros inválidos. Informe tensao_V, corrente_A, temperatura_C e temperatura_ambiente_C.',
      });
      return;
    }

    const payload: InferenceRequestPayload = {
      tensao_V,
      corrente_A,
      temperatura_C,
      temperatura_ambiente_C,
      numTrees: parseTrees(body.numTrees),
      celula: body.celula ? parseCell(body.celula) : undefined,
      perfil: body.perfil ? parseProfile(body.perfil) : undefined,
      csvIndex:
        body.csvIndex !== undefined && Number.isFinite(Number(body.csvIndex))
          ? Number(body.csvIndex)
          : undefined,
    };

    const result = engine.inferCloud(payload);
    res.json(result);
  });

  app.post('/api/cloud/evaluate', (req, res) => {
    const body = (req.body ?? {}) as {
      celula?: unknown;
      perfil?: unknown;
      numTrees?: unknown;
    };
    const celula = parseCell(body.celula);
    const perfil = parseProfile(body.perfil);
    const numTrees = parseTrees(body.numTrees);
    const evaluation = engine.evaluateProfile(celula, perfil, numTrees);
    res.json(evaluation);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ev-soc-random-forest-lab listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
