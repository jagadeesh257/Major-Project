"""
Automated benchmark runner for generating Tables II-IX of the aligned research paper.

Usage:
    python run_paper_experiments.py --csv breast_cancer.csv --target target --seeds 42 123 456 789 2024
"""

import argparse
import json
from pathlib import Path
from typing import Dict, List, Any

import numpy as np
import pandas as pd

from dataset_profiler import DatasetProfiler
from research_run import ResearchRunner


PROBLEM_STRATEGIES: Dict[str, List[str]] = {
    "MissingValues": ["mean", "median", "knn"],
    "Outliers": ["iqr", "z-score", "isolation_forest"],
    "ClassImbalance": ["random_oversampling", "random_undersampling", "smote"],
}

SEVERITIES: Dict[str, float] = {
    "Low": 0.10,
    "Medium": 0.30,
    "High": 0.50,
}

MODELS: List[str] = ["logistic_regression", "decision_tree", "random_forest"]


def _mean_metric(rows: List[Dict[str, Any]], condition: str, metric: str) -> float:
    vals = [
        r[condition]["ml_evaluation"]["metrics"].get(metric)
        for r in rows
        if r.get("experiment_status") == "SUCCESS"
        and r.get(condition, {}).get("ml_evaluation", {}).get("metrics", {}).get(metric) is not None
    ]
    return float(np.mean(vals) * 100) if vals else float("nan")


def _fmt(val: float) -> str:
    return f"{val:.2f}" if not np.isnan(val) else "N/A"


def run_benchmark(csv_path: str, target_col: str, seeds: List[int], output_dir: Path) -> None:
    df = DatasetProfiler.load_csv(csv_path)
    profile = DatasetProfiler.profile(df, target_col=target_col)
    print(f"Loaded {csv_path}: shape={df.shape}, target='{target_col}'")
    print(f"Target distribution: {profile['target_distribution']}\n")

    runner = ResearchRunner()
    all_runs: List[Dict[str, Any]] = []

    for problem, strategies in PROBLEM_STRATEGIES.items():
        for sev_name, sev_val in SEVERITIES.items():
            for strategy in strategies:
                for model in MODELS:
                    for seed in seeds:
                        res = runner.run_grouped(
                            df=df,
                            target_col=target_col,
                            corruption_type=problem,
                            corruption_severity=sev_val,
                            remediation_strategy=strategy,
                            model_name=model,
                            random_seed=seed,
                            dataset_name=Path(csv_path).name,
                        )
                        res["severity_label"] = sev_name
                        all_runs.append(res)

    output_dir.mkdir(parents=True, exist_ok=True)
    raw_path = output_dir / "paper_benchmark_results.json"
    with open(raw_path, "w", encoding="utf-8") as f:
        json.dump(all_runs, f, indent=2, default=str)

    # Compute structured summary JSON for direct PDF/LaTeX table generation
    summary: Dict[str, Any] = {
        "dataset": {
            "name": Path(csv_path).name,
            "rows": int(df.shape[0]),
            "columns": int(df.shape[1]),
            "features": int(df.shape[1] - 1),
            "numerical_features": len(profile["columns"]["numerical"]) - (1 if target_col in profile["columns"]["numerical"] else 0),
            "categorical_features": len(profile["columns"]["categorical"]) - (1 if target_col in profile["columns"]["categorical"] else 0),
            "target_distribution": profile["target_distribution"],
            "seeds": seeds,
            "total_grouped_runs": len(all_runs),
        },
        "overall_medium": {},
        "by_problem": {},
        "by_severity": {},
        "by_model": {},
        "mcnemar": {},
        "shap_top3": [],
    }

    print("=== SUMMARY AT MEDIUM SEVERITY (30%) ===")
    for problem, strategies in PROBLEM_STRATEGIES.items():
        med_rows = [r for r in all_runs if r["corruption_type"] == problem and r["severity_label"] == "Medium"]
        base_f1 = _mean_metric(med_rows, "baseline", "f1_score")
        corr_f1 = _mean_metric(med_rows, "corrupted", "f1_score")

        prob_table = {
            "baseline": {m: _fmt(_mean_metric(med_rows, "baseline", m)) for m in ["accuracy", "precision", "recall", "f1_score", "roc_auc"]},
            "corrupted": {m: _fmt(_mean_metric(med_rows, "corrupted", m)) for m in ["accuracy", "precision", "recall", "f1_score", "roc_auc"]},
            "strategies": {},
        }

        best_strat = strategies[0]
        best_f1 = -1.0
        for strat in strategies:
            s_rows = [r for r in med_rows if r["remediation_strategy"] == strat]
            metrics_dict = {m: _fmt(_mean_metric(s_rows, "remediated", m)) for m in ["accuracy", "precision", "recall", "f1_score", "roc_auc"]}
            prob_table["strategies"][strat] = metrics_dict
            f1_val = _mean_metric(s_rows, "remediated", "f1_score")
            if not np.isnan(f1_val) and f1_val > best_f1:
                best_f1 = f1_val
                best_strat = strat

        summary["by_problem"][problem] = prob_table
        summary["overall_medium"][problem] = {
            "best_strategy": best_strat,
            "baseline_f1": _fmt(base_f1),
            "corrupted_f1": _fmt(corr_f1),
            "remediated_f1": _fmt(best_f1),
        }

    print("\n=== SEVERITY SUMMARY (BEST STRATEGY PER PROBLEM) ===")
    for problem, strategies in PROBLEM_STRATEGIES.items():
        best_strat = summary["overall_medium"][problem]["best_strategy"]
        summary["by_severity"][problem] = {}
        for sev_name in SEVERITIES:
            rows = [
                r for r in all_runs
                if r["corruption_type"] == problem
                and r["severity_label"] == sev_name
                and r["remediation_strategy"] == best_strat
            ]
            b_f1 = _mean_metric(rows, "baseline", "f1_score")
            c_f1 = _mean_metric(rows, "corrupted", "f1_score")
            r_f1 = _mean_metric(rows, "remediated", "f1_score")
            if abs(b_f1 - c_f1) > 1e-4:
                rec = ((r_f1 - c_f1) / (b_f1 - c_f1)) * 100
                rec_str = f"{rec:.1f}%"
            else:
                rec_str = "100.0%" if abs(b_f1 - r_f1) < 1e-4 else f"{r_f1 - b_f1:+.2f}"
            summary["by_severity"][problem][sev_name] = {
                "corrupted_f1": _fmt(c_f1),
                "remediated_f1": _fmt(r_f1),
                "recovery": rec_str,
            }

    print("\n=== MODEL COMPARISON (BASELINE) ===")
    for model in MODELS:
        m_rows = [r for r in all_runs if r["model_name"] == model]
        summary["by_model"][model] = {
            m: _fmt(_mean_metric(m_rows, "baseline", m))
            for m in ["accuracy", "precision", "recall", "f1_score", "roc_auc"]
        }

    print("\n=== MCNEMAR SUMMARY (HIGH SEVERITY 50%, BEST STRATEGY, RANDOM FOREST) ===")
    for problem in PROBLEM_STRATEGIES:
        best_strat = summary["overall_medium"][problem]["best_strategy"]
        # Pick representative seed=42 run with Random Forest at High severity (or Medium if needed)
        rep = [
            r for r in all_runs
            if r["corruption_type"] == problem
            and r["severity_label"] == "High"
            and r["remediation_strategy"] == best_strat
            and r["model_name"] == "random_forest"
            and r["random_seed"] == seeds[0]
        ]
        # Also compute median p-value & mean chi2 across all seeds/models at High severity for best_strat
        high_rows = [
            r for r in all_runs
            if r["corruption_type"] == problem
            and r["severity_label"] == "High"
            and r["remediation_strategy"] == best_strat
        ]
        summary["mcnemar"][problem] = {}
        for pair_key in ["baseline_vs_corrupted", "corrupted_vs_remediated"]:
            chi_vals = [
                r["statistical_analysis_results"][pair_key]["test_statistic"]
                for r in high_rows
                if r.get("statistical_analysis_results", {}).get(pair_key, {}).get("status") == "SUCCESS"
            ]
            p_vals = [
                r["statistical_analysis_results"][pair_key]["p_value"]
                for r in high_rows
                if r.get("statistical_analysis_results", {}).get(pair_key, {}).get("status") == "SUCCESS"
            ]
            sig_count = sum(
                1 for r in high_rows
                if r.get("statistical_analysis_results", {}).get(pair_key, {}).get("significant")
            )
            mean_chi = float(np.mean(chi_vals)) if chi_vals else 0.0
            med_p = float(np.median(p_vals)) if p_vals else 1.0
            summary["mcnemar"][problem][pair_key] = {
                "mean_chi2": f"{mean_chi:.2f}",
                "median_p": "<0.001" if med_p < 0.001 else f"{med_p:.3f}",
                "sig": f"Yes ({sig_count}/{len(p_vals)})" if sig_count > len(p_vals) / 2 else f"No ({sig_count}/{len(p_vals)})",
            }

    print("\n=== SHAP TOP 3 FEATURES (MISSING VALUES MED 30%, KNN, RANDOM FOREST) ===")
    rf_rows = [
        r for r in all_runs
        if r["corruption_type"] == "MissingValues"
        and r["severity_label"] == "Medium"
        and r["remediation_strategy"] == "knn"
        and r["model_name"] == "random_forest"
    ]
    if rf_rows:
        # Average SHAP importance across seeds for each feature
        agg_base: Dict[str, List[float]] = {}
        agg_corr: Dict[str, List[float]] = {}
        agg_rem: Dict[str, List[float]] = {}
        for r in rf_rows:
            for feat, val in r.get("shap_results", {}).get("baseline", {}).get("feature_importance", {}).items():
                agg_base.setdefault(feat, []).append(val)
            for feat, val in r.get("shap_results", {}).get("corrupted", {}).get("feature_importance", {}).items():
                agg_corr.setdefault(feat, []).append(val)
            for feat, val in r.get("shap_results", {}).get("remediated", {}).get("feature_importance", {}).items():
                agg_rem.setdefault(feat, []).append(val)
        top_feats = sorted(agg_base.keys(), key=lambda f: np.mean(agg_base[f]), reverse=True)[:3]
        for feat in top_feats:
            summary["shap_top3"].append({
                "feature": feat,
                "baseline": f"{np.mean(agg_base[feat]):.4f}",
                "corrupted": f"{np.mean(agg_corr.get(feat, [0.0])):.4f}",
                "remediated": f"{np.mean(agg_rem.get(feat, [0.0])):.4f}",
            })

    summary_path = output_dir / "paper_summary.json"
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print(json.dumps(summary, indent=2))
    print(f"\nSaved summary to {summary_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run full benchmark matrix for the aligned research paper.")
    parser.add_argument("--csv", required=True, help="Path to clean input CSV dataset.")
    parser.add_argument("--target", required=True, help="Target column name.")
    parser.add_argument("--seeds", nargs="+", type=int, default=[42, 123, 456, 789, 2024], help="Random seeds to average across.")
    parser.add_argument("--out", default="paper_outputs", help="Output directory for JSON results.")
    args = parser.parse_args()

    run_benchmark(args.csv, args.target, args.seeds, Path(args.out))
