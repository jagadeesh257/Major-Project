import pandas as pd
import numpy as np
from abc import ABC, abstractmethod
from typing import Tuple, Dict, Any, Optional, List

class BaseCorruptor(ABC):
    """
    Abstract base class for all data quality corruptors.
    """
    def __init__(self, random_state: int = 42):
        self.random_state = random_state

    @abstractmethod
    def corrupt(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        """
        Corrupts the dataframe and returns the corrupted dataframe along with metadata.
        """
        pass

class MissingValueCorruptor(BaseCorruptor):
    """
    Injects missing values (NaNs) into the dataset at a given severity rate.
    Adapts the concept from DQ4AI's completeness/missing value polluters.
    """
    def __init__(self, severity: float = 0.1, random_state: int = 42):
        super().__init__(random_state)
        if not 0 <= severity <= 1:
            raise ValueError("Severity must be between 0 and 1.")
        self.severity = severity

    def corrupt(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        df_corrupted = df.copy()
        rng = np.random.default_rng(self.random_state)

        cols_to_corrupt = df_corrupted.columns.tolist()
        if target_col and target_col in cols_to_corrupt:
            cols_to_corrupt.remove(target_col)

        if not cols_to_corrupt or df_corrupted.shape[0] == 0:
            return df_corrupted, {
                "corruption_type": "MissingValues",
                "severity": self.severity,
                "cells_corrupted": 0,
                "random_state": self.random_state,
                "error": "No feature columns or rows available to corrupt."
            }

        # Cast integer/boolean feature columns to float64 so NaN assignment never fails in pandas 2.x+
        for col in cols_to_corrupt:
            if pd.api.types.is_integer_dtype(df_corrupted[col]) or pd.api.types.is_bool_dtype(df_corrupted[col]):
                df_corrupted[col] = df_corrupted[col].astype(float)

        total_cells = df_corrupted.shape[0] * len(cols_to_corrupt)
        n_missing = int(total_cells * self.severity)

        if n_missing > 0:
            # Flatten indices, sample, and convert back to 2D coordinates
            flat_indices = rng.choice(total_cells, n_missing, replace=False)
            rows = flat_indices // len(cols_to_corrupt)
            cols = flat_indices % len(cols_to_corrupt)

            col_positions = [df_corrupted.columns.get_loc(c) for c in cols_to_corrupt]
            for r, c in zip(rows, cols):
                df_corrupted.iat[int(r), int(col_positions[c])] = np.nan

        metadata = {
            "corruption_type": "MissingValues",
            "severity": self.severity,
            "cells_corrupted": int(n_missing),
            "random_state": self.random_state
        }
        return df_corrupted, metadata

class OutlierCorruptor(BaseCorruptor):
    """
    Injects outliers into numerical columns of the dataset.
    Severity dictates the percentage of rows that will receive an outlier in a random numerical column.
    """
    def __init__(self, severity: float = 0.05, random_state: int = 42, multiplier: float = 5.0):
        super().__init__(random_state)
        if not 0 <= severity <= 1:
            raise ValueError("Severity must be between 0 and 1.")
        self.severity = severity
        self.multiplier = multiplier

    def corrupt(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        df_corrupted = df.copy()
        rng = np.random.default_rng(self.random_state)

        numerical_cols = df_corrupted.select_dtypes(include=[np.number]).columns.tolist()
        if target_col and target_col in numerical_cols:
            numerical_cols.remove(target_col)

        if not numerical_cols:
            return df_corrupted, {"corruption_type": "Outliers", "severity": self.severity, "cells_corrupted": 0, "random_state": self.random_state, "error": "No numerical columns found."}

        # Compute clean column statistics before injecting outliers so earlier outliers do not inflate later ones
        col_stats = {}
        for col in numerical_cols:
            col_mean = float(df_corrupted[col].mean()) if not df_corrupted[col].dropna().empty else 0.0
            col_std = float(df_corrupted[col].std()) if not df_corrupted[col].dropna().empty else 1.0
            if col_std == 0 or pd.isna(col_std):
                col_std = 1.0
            col_stats[col] = (col_mean, col_std)
            if pd.api.types.is_integer_dtype(df_corrupted[col]):
                df_corrupted[col] = df_corrupted[col].astype(float)

        n_rows = df_corrupted.shape[0]
        n_outliers = int(n_rows * self.severity)

        outliers_injected = 0
        if n_outliers > 0 and n_rows > 0:
            row_indices = rng.choice(n_rows, n_outliers, replace=False)

            for row_pos in row_indices:
                col = str(rng.choice(numerical_cols))
                col_pos = df_corrupted.columns.get_loc(col)
                val = df_corrupted.iat[int(row_pos), int(col_pos)]

                if pd.isna(val):
                    continue

                col_mean, col_std = col_stats[col]
                direction = int(rng.choice([1, -1]))
                new_val = col_mean + direction * self.multiplier * col_std

                df_corrupted.iat[int(row_pos), int(col_pos)] = new_val
                outliers_injected += 1

        metadata = {
            "corruption_type": "Outliers",
            "severity": self.severity,
            "cells_corrupted": int(outliers_injected),
            "multiplier": self.multiplier,
            "random_state": self.random_state
        }
        return df_corrupted, metadata


class ClassImbalanceCorruptor(BaseCorruptor):
    """
    Modifies the dataset to artificially create or exacerbate class imbalance.
    Severity specifies the fraction of the MINORITY class to remove. 
    e.g. Severity = 0.5 removes 50% of the minority class samples.
    Adapts the basic idea of DQ4AI's classbalance polluter.
    """
    def __init__(self, severity: float = 0.5, random_state: int = 42):
        super().__init__(random_state)
        if not 0 <= severity < 1:
            raise ValueError("Severity must be between 0 and 0.99 for class imbalance.")
        self.severity = severity

    def corrupt(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        if not target_col or target_col not in df.columns:
            raise ValueError("A valid target_col must be provided for Class Imbalance corruption.")

        df_corrupted = df.copy()
        rng = np.random.default_rng(self.random_state)

        class_counts = df_corrupted[target_col].value_counts()
        if len(class_counts) < 2:
            return df_corrupted, {"corruption_type": "ClassImbalance", "error": "Target must have at least 2 classes."}

        minority_class = class_counts.idxmin()
        minority_indices = df_corrupted[df_corrupted[target_col] == minority_class].index.tolist()

        # Keep at least 1 minority sample so the class does not vanish completely
        n_to_drop = min(int(len(minority_indices) * self.severity), max(0, len(minority_indices) - 1))

        if n_to_drop > 0:
            indices_to_drop = rng.choice(minority_indices, n_to_drop, replace=False)
            df_corrupted = df_corrupted.drop(index=indices_to_drop).reset_index(drop=True)

        def _py_scalar(v):
            return v.item() if hasattr(v, "item") else v

        metadata = {
            "corruption_type": "ClassImbalance",
            "severity": self.severity,
            "rows_dropped": int(n_to_drop),
            "minority_class": _py_scalar(minority_class),
            "original_distribution": {str(k): int(v) for k, v in class_counts.items()},
            "new_distribution": {str(k): int(v) for k, v in df_corrupted[target_col].value_counts().items()},
            "random_state": self.random_state
        }
        return df_corrupted, metadata
