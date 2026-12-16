import pandas as pd
import uuid
from datetime import datetime
from typing import Dict, Any, Optional
from sklearn.model_selection import train_test_split

from experiment_runner import ExperimentRunner
from shap_explainability import compute_shap_importance
from statistics import compare_models

class ResearchRunner:
    """
    Executes a Grouped Research Run:
    Baseline -> Corrupted -> Remediated on a shared held-out test split.
    """
    def __init__(self, test_size: float = 0.2):
        self.experiment_runner = ExperimentRunner()
        self.test_size = test_size

    def run_grouped(self,
                    df: pd.DataFrame, 
                    target_col: str,
                    corruption_type: str,
                    corruption_severity: float,
                    remediation_strategy: str,
                    model_name: str,
                    random_seed: int = 42,
                    dataset_name: str = "unknown") -> Dict[str, Any]:

        run_id = str(uuid.uuid4())
        timestamp = datetime.utcnow().isoformat()

        if target_col not in df.columns:
            raise ValueError(f"Target column '{target_col}' not found in dataset.")

        df_clean = df.dropna(subset=[target_col]).copy()
        if len(df_clean) < 10:
            raise ValueError("Dataset has too few valid rows (minimum 10 required).")

        y = df_clean[target_col]
        class_counts = y.value_counts()
        stratify_param = y if (len(class_counts) > 1 and class_counts.min() >= 2) else None

        # Split ONCE before corruption/remediation so test set is clean, un-leaked, and identical for McNemar's test
        df_train, df_test = train_test_split(
            df_clean, test_size=self.test_size, random_state=random_seed, stratify=stratify_param
        )

        # 1. Baseline
        b_res, b_clf, b_X, b_y, b_pred = self.experiment_runner.run(
            df=df_train, df_test=df_test, target_col=target_col,
            corruption_type='None', corruption_severity=0.0,
            remediation_strategy='None', model_name=model_name,
            random_seed=random_seed, dataset_name=dataset_name,
            return_internal=True
        )

        # 2. Corrupted
        c_res, c_clf, c_X, c_y, c_pred = self.experiment_runner.run(
            df=df_train, df_test=df_test, target_col=target_col,
            corruption_type=corruption_type, corruption_severity=corruption_severity,
            remediation_strategy='None', model_name=model_name,
            random_seed=random_seed, dataset_name=dataset_name,
            return_internal=True
        )

        # 3. Remediated
        r_res, r_clf, r_X, r_y, r_pred = self.experiment_runner.run(
            df=df_train, df_test=df_test, target_col=target_col,
            corruption_type=corruption_type, corruption_severity=corruption_severity,
            remediation_strategy=remediation_strategy, model_name=model_name,
            random_seed=random_seed, dataset_name=dataset_name,
            return_internal=True
        )

        # Preserve full original dataset shape in metadata
        for res in (b_res, c_res, r_res):
            res["dataset_info"]["original_shape"] = list(df.shape)

        # 4. Statistical Analysis (all 3 models evaluated on identical df_test -> valid paired McNemar's test)
        stats_results = {}
        if b_res["experiment_status"] == "SUCCESS" and c_res["experiment_status"] == "SUCCESS":
            stats_results["baseline_vs_corrupted"] = compare_models(b_y, b_pred, c_pred, "Baseline", "Corrupted")

        if c_res["experiment_status"] == "SUCCESS" and r_res["experiment_status"] == "SUCCESS":
            stats_results["corrupted_vs_remediated"] = compare_models(c_y, c_pred, r_pred, "Corrupted", "Remediated")

        if b_res["experiment_status"] == "SUCCESS" and r_res["experiment_status"] == "SUCCESS":
            stats_results["baseline_vs_remediated"] = compare_models(b_y, b_pred, r_pred, "Baseline", "Remediated")

        # 5. SHAP Explainability
        shap_results = {}
        if b_clf is not None:
            shap_results["baseline"] = compute_shap_importance(b_clf, b_X)
        if c_clf is not None:
            shap_results["corrupted"] = compute_shap_importance(c_clf, c_X)
        if r_clf is not None:
            shap_results["remediated"] = compute_shap_importance(r_clf, r_X)

        if "baseline" in shap_results:
            b_res["shap_results"] = shap_results["baseline"]
        if "corrupted" in shap_results:
            c_res["shap_results"] = shap_results["corrupted"]
        if "remediated" in shap_results:
            r_res["shap_results"] = shap_results["remediated"]

        all_succeeded = (
            b_res["experiment_status"] == "SUCCESS"
            and c_res["experiment_status"] == "SUCCESS"
            and r_res["experiment_status"] == "SUCCESS"
        )
        first_error = (
            b_res.get("error_message")
            or c_res.get("error_message")
            or r_res.get("error_message")
        )

        response = {
            "research_run_id": run_id,
            "timestamp": timestamp,
            "dataset_info": b_res.get("dataset_info"),
            "target_column": target_col,
            "corruption_type": corruption_type,
            "corruption_severity": corruption_severity,
            "remediation_strategy": remediation_strategy,
            "model_name": model_name,
            "random_seed": random_seed,
            "baseline": b_res,
            "corrupted": c_res,
            "remediated": r_res,
            "statistical_analysis_results": stats_results,
            "shap_results": shap_results,
            "experiment_status": "SUCCESS" if all_succeeded else "FAILED"
        }
        if not all_succeeded and first_error:
            response["error_message"] = first_error
        return response
