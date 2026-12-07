# Relatório Técnico — Estimação de Estado de Carga (SoC) com Random Forest

## 1. Fundamentação Científica

Este projeto implementa e estende o framework proposto por **Mohd Herwan Sulaiman e Zuriani Mustaffa (2024)** no artigo *"State of charge estimation for electric vehicles using random forest"* (*Green Energy and Intelligent Transportation*, vol. 3, 100177).

O problema central consiste em estimar de maneira robusta o **State of Charge (SoC)** de baterias de íons de lítio sob condições dinâmicas de condução, superando desafios clássicos como:

- **Histerese eletroquímica** entre carga (frenagem regenerativa) e descarga (tração).
- **Platô de tensão em circuito aberto (OCV)** entre 10% e 90% de SoC (especialmente pronunciado em células LiFePO₄ A123).
- **Dependência térmica** tanto da temperatura interna da bateria quanto da temperatura ambiente.

---

## 2. Variáveis de Entrada e Saída

| Variável | Símbolo | Unidade | Papel no Modelo |
| :--- | :---: | :---: | :--- |
| Tensão terminal | `tensao_V` | V | Entrada (Feature 0) |
| Corrente elétrica | `corrente_A` | A | Entrada (Feature 1) |
| Temperatura da bateria | `temperatura_C` | °C | Entrada (Feature 2) |
| Temperatura ambiente | `temperatura_ambiente_C` | °C | Entrada (Feature 3) |
| Estado de Carga | `SOC` | % | Alvo de regressão (`0% – 100%`) |

---

## 3. Fluxo Metodológico em 8 Etapas (Artigo vs Framework)

1. **Coleta e Pré-processamento**: Leitura do dataset `A123_25C_DST_US06_FUDS.csv` (43.950 instâncias a ~1 Hz) com filtragem de valores `NaN`.
2. **Divisão Treinamento/Teste**: Separação estrita por célula (`A1-007` para treinamento e `A1-008` para validação cruzada de ciclos).
3. **Configuração Random Forest**: Floresta de árvores CART via *bootstrap aggregating* (bagging) com seleção aleatória de atributos por divisão.
4. **Validação Cruzada k-fold ($k = 5$)**: Avaliação rotativa em 5 dobras para mitigar sobreajuste.
5. **Ajuste de Hiperparâmetros**: Varredura sistemática para `25`, `50`, `75` e `100` árvores.
6. **Seleção do Modelo Ótimo**: No artigo, **25 árvores** alcançaram o melhor equilíbrio entre erro (`RMSE = 5,9028%`, `MAE = 4,4321%`) e custo computacional (`165,28 s` contra `656,11 s` em 100 árvores).
7. **Benchmark com ELM**: Confronto direto contra *Extreme Learning Machine* (camada oculta única com regularização Ridge).
8. **Implantação Nuvem + Edge INT8**: Serialização JSON em nuvem (`POST /api/cloud/infer`) e exportação quantizada INT8 para execução embarcada a 1 Hz em Raspberry Pi (`edge_raspberry_pi/model_rf25_int8.json`).

---

## 4. Métricas de Avaliação

$$\text{RMSE} = \sqrt{\frac{1}{n}\sum_{i=1}^{n}(\hat{y}_i - y_i)^2}, \qquad \text{MAE} = \frac{1}{n}\sum_{i=1}^{n}|y_i - \hat{y}_i|$$

O framework computa em tempo real `RMSE`, `MAE`, `MAX ERROR` (com identificação exata da instância de pico de erro) e `STD DEV` sobre cada perfil (`DST`, `US06`, `FUDS`).
