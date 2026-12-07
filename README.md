# ev-soc-random-forest-lab

Framework animado e full-stack para simulação, inferência em nuvem (JSON), inferência embarcada (Raspberry Pi / INT8) e validação empírica da estimação do **Estado de Carga (SoC)** em baterias de veículos elétricos usando **Random Forest**, baseado no artigo:

> **Sulaiman, M. H., & Mustaffa, Z. (2024).** *State of charge estimation for electric vehicles using random forest.* Green Energy and Intelligent Transportation, 3, 100177. DOI: `10.1016/j.geits.2024.100177`

---

## Parâmetros Simulados (Entrada → Saída)

- **Tensão (`tensao_V`)**: Tensão terminal do pack/célula em Volts (V)
- **Corrente (`corrente_A`)**: Corrente de carga (+) ou descarga (−) em Ampères (A)
- **Temperatura da Bateria (`temperatura_C`)**: Temperatura interna da célula (°C)
- **Temperatura Ambiente (`temperatura_ambiente_C`)**: Temperatura externa de operação (°C)
- **Saída (`SOC`)**: Estado de Carga estimado (%) comparado com `SOC_ref` da base `A123_25C_DST_US06_FUDS.csv` (43.950 registros reais a 1 Hz)

---

## Estrutura do Repositório

```text
ev-soc-random-forest-lab/
├── README.md
├── package.json
├── tsconfig.json
├── server.ts
├── src/
│   ├── server/
│   │   └── rfEngine.ts                 # Treino Random Forest, Quantização INT8 e ELM
│   ├── components/
│   │   ├── TopBar.tsx
│   │   ├── AnimatedEvCanvas.tsx        # Simulação HTML/CSS/SVG animada + 25 árvores
│   │   ├── TelemetryCharts.tsx         # Curvas SOC vs Tempo & Erro Residual
│   │   ├── CloudExcelCompare.tsx       # Comparação Nuvem vs Base Excel/CSV
│   │   └── DeliverablesHub.tsx         # 7 Entregáveis do Projeto Final
│   └── data/
│       └── deliverableTemplates.ts
├── edge_raspberry_pi/
│   ├── raspberry_pi_soc_inference.py   # Inferência 1 Hz em Python/INT8
│   └── model_rf25_int8.json            # Árvores quantizadas exportadas
├── vscode_standalone_demo/
│   ├── index.html                      # Demo HTML pura para abrir via Live Server
│   ├── styles.css
│   └── simulator.js
└── docs/
    ├── technical_report.md
    └── dataset_a123_schema.json
```

---

## Execução Local (VS Code)

### 1. Aplicação Full-Stack (React + Express + Motor RF Real)

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`. O servidor carrega o dataset CSV, treina a floresta de 100 árvores (expondo 25, 50, 75 e 100 árvores) e o modelo ELM baseline, e exporta o modelo quantizado INT8 para `edge_raspberry_pi/model_rf25_int8.json`.

### 2. Inferência Edge 1 Hz em Python (Raspberry Pi)

```bash
python3 edge_raspberry_pi/raspberry_pi_soc_inference.py --demo
```

### 3. Demo Standalone HTML/CSS/JS (Live Server)

Abra `vscode_standalone_demo/index.html` com a extensão **Live Server** no VS Code (sem necessidade de Node.js).

---

## Migração para o GitHub

```bash
git init
git branch -M main
git add .
git commit -m "feat: estrutura completa ev-soc-random-forest-lab"
git remote add origin https://github.com/<SEU_USUARIO>/ev-soc-random-forest-lab.git
git push -u origin main
```
