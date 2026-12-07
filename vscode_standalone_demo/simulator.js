const inV = document.getElementById('in-v');
const inI = document.getElementById('in-i');
const inTb = document.getElementById('in-tb');
const inTa = document.getElementById('in-ta');

const valV = document.getElementById('val-v');
const valI = document.getElementById('val-i');
const valTb = document.getElementById('val-tb');
const valTa = document.getElementById('val-ta');

const outRf = document.getElementById('out-soc-rf');
const outElm = document.getElementById('out-soc-elm');
const outFlow = document.getElementById('out-flow');
const fillEl = document.getElementById('battery-fill');
const busbarEl = document.getElementById('busbar');
const jsonEl = document.getElementById('json-preview');
const btnReplay = document.getElementById('btn-replay');

let replayTimer = null;
let step = 0;

function estimateRf25Standalone(v, i, tb, ta) {
  // Compensação ôhmica aproximada + sensibilidade térmica para demonstração offline
  const rInt = 0.045 + Math.max(0, 25 - ta) * 0.0018;
  const ocvApprox = v - i * rInt;
  let soc = ((ocvApprox - 2.65) / (3.55 - 2.65)) * 100;
  soc -= Math.max(0, 20 - ta) * 0.18;
  soc += (tb - 25) * 0.08;
  return Math.max(0, Math.min(100, soc));
}

function update() {
  const v = Number(inV.value);
  const i = Number(inI.value);
  const tb = Number(inTb.value);
  const ta = Number(inTa.value);

  valV.textContent = `${v.toFixed(3)} V`;
  valI.textContent = `${i >= 0 ? '+' : ''}${i.toFixed(2)} A`;
  valTb.textContent = `${tb.toFixed(1)} °C`;
  valTa.textContent = `${ta.toFixed(1)} °C`;

  const socRf = estimateRf25Standalone(v, i, tb, ta);
  const socElm = Math.max(0, Math.min(100, socRf + Math.sin(v * 7) * 3.8));

  outRf.textContent = `${socRf.toFixed(2)} %`;
  outElm.textContent = `${socElm.toFixed(2)} %`;
  outFlow.textContent =
    i > 0.05 ? 'Carga / Regeneração' : i < -0.05 ? 'Descarga em Tração' : 'Repouso';

  fillEl.style.transform = `scaleX(${Math.max(0.02, socRf / 100)})`;
  busbarEl.className = i > 0.05 ? 'busbar charging' : 'busbar';

  jsonEl.textContent = JSON.stringify(
    {
      modelo: 'Random Forest (25 árvores)',
      entrada: { tensao_V: v, corrente_A: i, temperatura_C: tb, temperatura_ambiente_C: ta },
      estimativa: { soc_RF_pct: Number(socRf.toFixed(2)), soc_ELM_pct: Number(socElm.toFixed(2)) },
    },
    null,
    2
  );
}

[inV, inI, inTb, inTa].forEach((el) => el.addEventListener('input', update));

btnReplay.addEventListener('click', () => {
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = null;
    btnReplay.textContent = 'Alternar Replay DST';
    return;
  }
  btnReplay.textContent = 'Pausar Replay DST';
  replayTimer = setInterval(() => {
    step = (step + 1) % 60;
    inV.value = (3.48 - step * 0.012 + Math.sin(step * 0.4) * 0.04).toFixed(3);
    inI.value = (-1.2 + Math.cos(step * 0.35) * 1.8).toFixed(2);
    inTb.value = (27.0 + step * 0.015).toFixed(1);
    update();
  }, 350);
});

update();
