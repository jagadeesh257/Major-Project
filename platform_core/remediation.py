import pandas as pd
import numpy as np
from abc import ABC, abstractmethod
from typing import Tuple, Dict, Any, Optional

from sklearn.impute import SimpleImputer, KNNImputer
from sklearn.ensemble import IsolationForest
from imblearn.over_sampling import RandomOverSampler, SMOTE, SMOTENC
from imblearn.under_sampling import RandomUnderSampler

class BaseRemediator(ABC):
    """
    Abstract base class for data quality remediators.
    """
    @abstractmethod
    def remediate(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        pass

class MissingValueRemediator(BaseRemediator):
    def __init__(self, strategy: str = 'mean', n_neighbors: int = 5):
        self.strategy = strategy.lower()
        self.n_neighbors = n_neighbors
        if self.strategy not in ['mean', 'median', 'knn']:
            raise ValueError("Strategy must be one of: 'mean', 'median', 'knn'.")

    def remediate(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        df_remediated = df.copy()
        
        # Only impute numerical columns for simplicity in this MVP
        numerical_cols = df_remediated.select_dtypes(include=[np.number]).columns.tolist()
        if target_col and target_col in numerical_cols:
            numerical_cols.remove(target_col)
            
        if not numerical_cols:
            return df_remediated, {"strategy": self.strategy, "error": "No numerical columns to impute."}

        if self.strategy in ['mean', 'median']:
            valid_cols = [c for c in numerical_cols if not df_remediated[c].dropna().empty]
            if not valid_cols:
                return df_remediated, {"strategy": self.strategy, "error": "All numerical columns contain only NaN values."}
            imputer = SimpleImputer(strategy=self.strategy)
            df_remediated[valid_cols] = imputer.fit_transform(df_remediated[valid_cols])
            remediated_cols = valid_cols
        elif self.strategy == 'knn':
            valid_cols = [c for c in numerical_cols if not df_remediated[c].dropna().empty]
            if not valid_cols:
                return df_remediated, {"strategy": self.strategy, "error": "All numerical columns contain only NaN values."}
            k = max(1, min(self.n_neighbors, len(df_remediated) - 1))
            imputer = KNNImputer(n_neighbors=k)
            df_remediated[valid_cols] = imputer.fit_transform(df_remediated[valid_cols])
            remediated_cols = valid_cols

        metadata = {
            "remediation_type": "MissingValues",
            "strategy": self.strategy,
            "columns_remediated": remediated_cols
        }
        if self.strategy == 'knn':
            metadata['n_neighbors'] = k

        return df_remediated, metadata

class OutlierRemediator(BaseRemediator):
    def __init__(self, strategy: str = 'iqr', threshold: Optional[float] = None, contamination: float = 0.05, random_state: int = 42):
        self.strategy = strategy.lower()
        # Use strategy-appropriate defaults: 1.5 for IQR, 3.0 for Z-score
        if threshold is None:
            self.threshold = 3.0 if self.strategy == 'z-score' else 1.5
        else:
            self.threshold = threshold
        self.contamination = contamination
        self.random_state = random_state

        if self.strategy not in ['iqr', 'z-score', 'isolation_forest']:
            raise ValueError("Strategy must be one of: 'iqr', 'z-score', 'isolation_forest'.")

    def remediate(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        df_remediated = df.copy()

        numerical_cols = df_remediated.select_dtypes(include=[np.number]).columns.tolist()
        if target_col and target_col in numerical_cols:
            numerical_cols.remove(target_col)

        if not numerical_cols:
            return df_remediated, {"strategy": self.strategy, "error": "No numerical columns for outlier detection."}

        initial_len = len(df_remediated)

        if self.strategy == 'iqr':
            for col in numerical_cols:
                q1 = df_remediated[col].quantile(0.25)
                q3 = df_remediated[col].quantile(0.75)
                if pd.isna(q1) or pd.isna(q3):
                    continue
                iqr = q3 - q1
                lower_bound = q1 - self.threshold * iqr
                upper_bound = q3 + self.threshold * iqr
                df_remediated[col] = df_remediated[col].clip(lower=lower_bound, upper=upper_bound)

        elif self.strategy == 'z-score':
            for col in numerical_cols:
                mean_val = df_remediated[col].mean()
                std_val = df_remediated[col].std()
                if pd.isna(mean_val) or pd.isna(std_val) or std_val == 0:
                    continue
                lower_bound = mean_val - self.threshold * std_val
                upper_bound = mean_val + self.threshold * std_val
                df_remediated[col] = df_remediated[col].clip(lower=lower_bound, upper=upper_bound)

        elif self.strategy == 'isolation_forest':
            df_clean = df_remediated.dropna(subset=numerical_cols)
            if len(df_clean) < 2:
                return df_remediated, {"strategy": self.strategy, "error": "Insufficient non-missing rows for Isolation Forest."}
            clf = IsolationForest(contamination=self.contamination, random_state=self.random_state)
            preds = clf.fit_predict(df_clean[numerical_cols])

            normal_indices = df_clean.index[preds == 1]
            nan_indices = df_remediated[df_remediated[numerical_cols].isna().any(axis=1)].index
            all_keep_indices = normal_indices.union(nan_indices)

            df_remediated = df_remediated.loc[all_keep_indices].reset_index(drop=True)

        metadata = {
            "remediation_type": "Outliers",
            "strategy": self.strategy,
            "threshold": self.threshold,
            "contamination": self.contamination,
            "rows_modified": initial_len - len(df_remediated) if self.strategy == 'isolation_forest' else "Capped values"
        }
        return df_remediated, metadata

class ClassImbalanceRemediator(BaseRemediator):
    def __init__(self, strategy: str = 'smote', random_state: int = 42):
        self.strategy = strategy.lower()
        self.random_state = random_state
        if self.strategy not in ['random_oversampling', 'random_undersampling', 'smote']:
            raise ValueError("Strategy must be one of: 'random_oversampling', 'random_undersampling', 'smote'.")

    def remediate(self, df: pd.DataFrame, target_col: Optional[str] = None) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        if not target_col or target_col not in df.columns:
            raise ValueError("Target column must be specified for class imbalance remediation.")

        df_remediated = df.dropna(subset=[target_col]).reset_index(drop=True)

        X = df_remediated.drop(columns=[target_col])
        y = df_remediated[target_col]

        if y.nunique() < 2:
            return df_remediated, {"strategy": self.strategy, "error": "Target column must have at least 2 classes."}

        has_nans = X.isna().any().any()

        if self.strategy == 'smote':
            if has_nans:
                raise ValueError("SMOTE cannot handle missing values. Apply MissingValueRemediator first.")

            min_class_count = int(y.value_counts().min())
            if min_class_count < 2:
                raise ValueError("SMOTE requires at least 2 samples in the minority class.")

            k_neighbors = min(5, min_class_count - 1)
            num_cols = X.select_dtypes(include=[np.number]).columns.tolist()
            cat_cols = X.select_dtypes(exclude=[np.number]).columns.tolist()

            if not num_cols:
                return df_remediated, {"strategy": self.strategy, "error": "No numerical columns for SMOTE."}

            if cat_cols:
                cat_indices = [X.columns.get_loc(c) for c in cat_cols]
                resampler = SMOTENC(categorical_features=cat_indices, k_neighbors=k_neighbors, random_state=self.random_state)
            else:
                resampler = SMOTE(k_neighbors=k_neighbors, random_state=self.random_state)

            X_res, y_res = resampler.fit_resample(X, y)
            df_remediated = pd.concat([X_res.reset_index(drop=True), y_res.reset_index(drop=True)], axis=1)

        elif self.strategy == 'random_oversampling':
            resampler = RandomOverSampler(random_state=self.random_state)
            X_res, y_res = resampler.fit_resample(X, y)
            df_remediated = pd.concat([X_res.reset_index(drop=True), y_res.reset_index(drop=True)], axis=1)

        elif self.strategy == 'random_undersampling':
            resampler = RandomUnderSampler(random_state=self.random_state)
            X_res, y_res = resampler.fit_resample(X, y)
            df_remediated = pd.concat([X_res.reset_index(drop=True), y_res.reset_index(drop=True)], axis=1)

        metadata = {
            "remediation_type": "ClassImbalance",
            "strategy": self.strategy,
            "original_shape": list(df.shape),
            "new_shape": list(df_remediated.shape),
            "random_state": self.random_state
        }
        return df_remediated, metadata
