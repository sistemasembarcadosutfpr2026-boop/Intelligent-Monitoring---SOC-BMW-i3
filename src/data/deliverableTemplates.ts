export interface DeliverableArtifact {
  id: string;
  numero: string;
  titulo: string;
  caminho: string;
  categoria: 'Backend / ML' | 'Edge / Embarcado' | 'Frontend Standalone' | 'Documentação';
  descricao: string;
  comandoExecucao: string;
}

export const PROJECT_DELIVERABLES: DeliverableArtifact[] = [
  {
    id: 'readme',
    numero: '01',
    titulo: 'Documentação Raiz & Guia GitHub',
    caminho: 'README.md',
    categoria: 'Documentação',
    descricao:
      'Guia de instalação, arquitetura do repositório, execução local no VS Code e comandos para publicação no GitHub.',
    comandoExecucao: 'cat README.md',
  },
  {
    id: 'rpi_py',
    numero: '02',
    titulo: 'Inferência Edge 1 Hz (Raspberry Pi)',
    caminho: 'edge_raspberry_pi/raspberry_pi_soc_inference.py',
    categoria: 'Edge / Embarcado',
    descricao:
      'Script Python autônomo que quantiza os 4 sensores em INT8 e executa as 25 árvores a 1 Hz sem dependência de nuvem.',
    comandoExecucao: 'python3 edge_raspberry_pi/raspberry_pi_soc_inference.py --demo',
  },
  {
    id: 'model_int8',
    numero: '03',
    titulo: 'Modelo Random Forest 25 Árvores INT8',
    caminho: 'edge_raspberry_pi/model_rf25_int8.json',
    categoria: 'Backend / ML',
    descricao:
      'Árvores CART reais treinadas sobre a célula A1-007 do CSV e quantizadas para inteiros de 8 bits.',
    comandoExecucao: 'GET /api/edge/model-int8',
  },
  {
    id: 'vscode_html',
    numero: '04',
    titulo: 'Demo Standalone HTML5 (Live Server)',
    caminho: 'vscode_standalone_demo/index.html',
    categoria: 'Frontend Standalone',
    descricao:
      'Interface HTML pura sem etapa de build para demonstração direta via extensão Live Server no VS Code.',
    comandoExecucao: 'Abrir vscode_standalone_demo/index.html com Live Server',
  },
  {
    id: 'vscode_js',
    numero: '05',
    titulo: 'Motor JS Standalone & CSS Animado',
    caminho: 'vscode_standalone_demo/simulator.js',
    categoria: 'Frontend Standalone',
    descricao:
      'Lógica de simulação offline dos 4 parâmetros, replay DST e inspetor JSON sincronizado com styles.css.',
    comandoExecucao: 'vscode_standalone_demo/styles.css + simulator.js',
  },
  {
    id: 'tech_report',
    numero: '06',
    titulo: 'Relatório Técnico Acadêmico',
    caminho: 'docs/technical_report.md',
    categoria: 'Documentação',
    descricao:
      'Memorial descritivo das 8 etapas metodológicas do artigo de Sulaiman & Mustaffa (2024) e análise RMSE/MAE.',
    comandoExecucao: 'docs/technical_report.md',
  },
  {
    id: 'dataset_schema',
    numero: '07',
    titulo: 'Schema JSON da Base Experimental A123',
    caminho: 'docs/dataset_a123_schema.json',
    categoria: 'Documentação',
    descricao:
      'Especificação formal das colunas, unidades, taxa de amostragem (1 Hz) e limites físicos do arquivo CSV.',
    comandoExecucao: 'docs/dataset_a123_schema.json',
  },
];

export const REPO_TREE_TEXT = `ev-soc-random-forest-lab/
├── README.md
├── package.json
├── tsconfig.json
├── server.ts
├── src/
│   ├── server/
│   │   └── rfEngine.ts
│   ├── components/
│   │   ├── TopBar.tsx
│   │   ├── AnimatedEvCanvas.tsx
│   │   ├── TelemetryCharts.tsx
│   │   ├── CloudExcelCompare.tsx
│   │   └── DeliverablesHub.tsx
│   └── data/
│       └── deliverableTemplates.ts
├── edge_raspberry_pi/
│   ├── raspberry_pi_soc_inference.py
│   └── model_rf25_int8.json
├── vscode_standalone_demo/
│   ├── index.html
│   ├── styles.css
│   └── simulator.js
└── docs/
    ├── technical_report.md
    └── dataset_a123_schema.json`;
