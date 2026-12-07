#!/usr/bin/env python3
"""
Inferência Edge 1 Hz em Python/INT8 para Estimação de State of Charge (SoC)
Baseado em: Sulaiman & Mustaffa (2024) - Random Forest (25 árvores ótimas)
Lê o modelo quantizado INT8 exportado por src/server/rfEngine.ts.
"""

from __future__ import annotations
import argparse
import csv
import json
import time
from pathlib import Path
from typing import Any, Dict, List


DEFAULT_MODEL_PATH = Path(__file__).parent / "model_rf25_int8.json"


def clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, val))


def quantize_features_int8(
    tensao_v: float,
    corrente_a: float,
    temp_bat_c: float,
    temp_amb_c: float,
    scales: List[Dict[str, Any]],
) -> List[int]:
    raw = [tensao_v, corrente_a, temp_bat_c, temp_amb_c]
    q_vals: List[int] = []
    for val, bound in zip(raw, scales):
        fmin = float(bound["min"])
        fmax = float(bound["max"])
        norm = (clamp(val, fmin, fmax) - fmin) / max(1e-6, fmax - fmin)
        q_vals.append(int(round(norm * 254.0 - 127.0)))
    return q_vals


def predict_tree_int8(node: Dict[str, Any], q_features: List[int]) -> float:
    curr = node
    while not curr.get("leaf", False):
        f_idx = int(curr["f"])
        thr_q = int(curr["thr_q"])
        curr = curr["l"] if q_features[f_idx] <= thr_q else curr["r"]
    # val_q está em [0..200] representando 0.0% a 100.0% em passos de 0.5%
    return float(curr["val_q"]) * 0.5


def predict_soc_rf25_int8(
    model: Dict[str, Any],
    tensao_v: float,
    corrente_a: float,
    temp_bat_c: float,
    temp_amb_c: float,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    q_feats = quantize_features_int8(
        tensao_v, corrente_a, temp_bat_c, temp_amb_c, model["featureScales"]
    )
    trees = model["trees"]
    votes = [predict_tree_int8(tree, q_feats) for tree in trees]
    soc_mean = sum(votes) / max(1, len(votes))
    latency_ms = (time.perf_counter() - t0) * 1000.0
    return {
        "soc_estimado_pct": round(soc_mean, 2),
        "features_int8": q_feats,
        "num_arvores": len(trees),
        "latencia_ms": round(latency_ms, 4),
    }


def run_csv_replay(model: Dict[str, Any], csv_path: Path, limit: int = 10) -> None:
    print(f"[Edge RPi 1Hz] Reproduzindo amostras de {csv_path.name}...")
    with csv_path.open("r", encoding="utf-8") as fp:
        reader = csv.DictReader(fp)
        for idx, row in enumerate(reader):
            if idx >= limit:
                break
            v = float(row["tensao_V"])
            i = float(row["corrente_A"])
            tb = float(row["temperatura_C"])
            soc_ref = float(row["SOC_ref"])
            res = predict_soc_rf25_int8(model, v, i, tb, 25.0)
            err = abs(res["soc_estimado_pct"] - soc_ref)
            print(
                f"t={float(row['tempo_s']):7.1f}s | V={v:.3f}V I={i:+.2f}A Tb={tb:.1f}°C "
                f"| RF25_INT8={res['soc_estimado_pct']:6.2f}% | CSV_ref={soc_ref:6.2f}% "
                f"| Erro={err:5.2f}% | {res['latencia_ms']:.3f} ms"
            )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Inferência SoC Random Forest 25 Árvores INT8 para Raspberry Pi (1 Hz)"
    )
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL_PATH)
    parser.add_argument("--csv", type=Path, default=None)
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--demo", action="store_true", help="Executa casos de teste 1 Hz")
    args = parser.parse_args()

    with args.model.open("r", encoding="utf-8") as fp:
        model = json.load(fp)

    print(
        f"Modelo carregado: {model['metadata']['modelName']} "
        f"({model['metadata']['numTrees']} árvores, {model['metadata']['quantization']})"
    )

    if args.csv and args.csv.exists():
        run_csv_replay(model, args.csv, args.limit)
        return

    samples = [
        (3.554, 0.00, 27.1, 25.0, "Repouso 100%"),
        (3.310, -2.40, 27.4, 25.0, "Tração Média DST"),
        (3.220, -3.50, 27.8, 25.0, "Aceleração US06"),
        (2.450, -1.90, 27.6, 5.0, "Fim de Descarga / Frio"),
    ]
    for v, i, tb, ta, label in samples:
        res = predict_soc_rf25_int8(model, v, i, tb, ta)
        print(
            f"[{label:24s}] V={v:.3f}V I={i:+.2f}A Tb={tb:.1f}°C Ta={ta:.1f}°C "
            f"=> SoC={res['soc_estimado_pct']:6.2f}% ({res['latencia_ms']:.3f} ms)"
        )


if __name__ == "__main__":
    main()
