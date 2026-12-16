import pandas as pd
import numpy as np
from typing import Dict, Any

from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder, LabelEncoder
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, roc_auc_score

class MLEvaluator:
    """
    Machine Learning Evaluation Pipeline for tabular datasets.
    Handles train/test splitting, numerical/categorical preprocessing (without leakage),
    model training, and evaluation.
    """
    def __init__(self, model_name: str = 'logistic_regression', test_size: float = 0.2, random_state: int = 42):
        self.model_name = model_name.lower()
        self.test_size = test_size
        self.random_state = random_state

        if self.model_name == 'logistic_regression':
            self.model = LogisticRegression(random_state=random_state, max_iter=1000)
        elif self.model_name == 'decision_tree':
            self.model = DecisionTreeClassifier(random_state=random_state)
        elif self.model_name == 'random_forest':
            self.model = RandomForestClassifier(random_state=random_state)
        else:
            raise ValueError("Unsupported model. Choose from: 'logistic_regression', 'decision_tree', 'random_forest'.")

    def evaluate_split(self, df_train: pd.DataFrame, df_test: pd.DataFrame, target_col: str):
        """
        Trains on df_train and evaluates on a held-out df_test without leakage.
        Returns (metrics_dict, clf, X_test, y_test, y_pred).
        """
        if target_col not in df_train.columns or target_col not in df_test.columns:
            raise ValueError(f"Target column '{target_col}' not found in dataset.")

        train_clean = df_train.dropna(subset=[target_col]).copy()
        test_clean = df_test.dropna(subset=[target_col]).copy()

        if len(train_clean) < 2 or len(test_clean) < 1:
            raise ValueError("Dataset split is too small to train and evaluate.")

        X_train = train_clean.drop(columns=[target_col])
        y_train_raw = train_clean[target_col]
        X_test = test_clean.drop(columns=[target_col])
        y_test_raw = test_clean[target_col]

        # Encode target labels consistently (supports strings like 'Yes'/'No' and non-0/1 ints)
        le = LabelEncoder()
        le.fit(pd.concat([y_train_raw, y_test_raw], axis=0))
        y_train = le.transform(y_train_raw)
        y_test = le.transform(y_test_raw)

        if len(np.unique(y_train)) < 2:
            raise ValueError("Training split must contain at least 2 target classes.")

        numeric_features = X_train.select_dtypes(include=[np.number]).columns.tolist()
        categorical_features = X_train.select_dtypes(exclude=[np.number]).columns.tolist()

        # Baseline SimpleImputers ensure the pipeline never crashes on un-remediated datasets.
        # Because they live inside the sklearn Pipeline, they are fit ONLY on X_train.
        transformers = []
        if numeric_features:
            numeric_transformer = Pipeline(steps=[
                ('imputer', SimpleImputer(strategy='median')),
                ('scaler', StandardScaler())
            ])
            transformers.append(('num', numeric_transformer, numeric_features))
        if categorical_features:
            categorical_transformer = Pipeline(steps=[
                ('imputer', SimpleImputer(strategy='most_frequent')),
                ('onehot', OneHotEncoder(handle_unknown='ignore'))
            ])
            transformers.append(('cat', categorical_transformer, categorical_features))

        if not transformers:
            raise ValueError("No feature columns available for training.")

        preprocessor = ColumnTransformer(transformers=transformers)

        clf = Pipeline(steps=[
            ('preprocessor', preprocessor),
            ('classifier', self.model)
        ])

        # Fit on training data ONLY to prevent leakage
        clf.fit(X_train, y_train)

        # Predict on test data
        y_pred = clf.predict(X_test)

        # Calculate metrics
        classes = le.classes_
        is_binary = len(classes) == 2
        average_method = 'binary' if is_binary else 'macro'

        metrics = {
            'accuracy': float(accuracy_score(y_test, y_pred)),
            'precision': float(precision_score(y_test, y_pred, average=average_method, zero_division=0)),
            'recall': float(recall_score(y_test, y_pred, average=average_method, zero_division=0)),
            'f1_score': float(f1_score(y_test, y_pred, average=average_method, zero_division=0))
        }

        # Compute ROC-AUC if applicable
        metrics['roc_auc'] = None
        if hasattr(clf, "predict_proba"):
            try:
                y_proba = clf.predict_proba(X_test)
                if is_binary and y_proba.shape[1] == 2:
                    metrics['roc_auc'] = float(roc_auc_score(y_test, y_proba[:, 1]))
                elif not is_binary and len(np.unique(y_test)) == len(classes):
                    metrics['roc_auc'] = float(roc_auc_score(y_test, y_proba, multi_class='ovr', average='macro'))
            except ValueError:
                metrics['roc_auc'] = None

        metrics_dict = {
            "model_name": self.model_name,
            "target_column": target_col,
            "dataset_shape": [int(len(train_clean) + len(test_clean)), int(df_train.shape[1])],
            "train_size": int(len(X_train)),
            "test_size": int(len(X_test)),
            "metrics": metrics,
            "parameters": {
                "test_size": self.test_size,
                "random_state": self.random_state
            }
        }

        return metrics_dict, clf, X_test, y_test, y_pred

    def evaluate(self, df: pd.DataFrame, target_col: str):
        """
        Splits df into train/test and evaluates the chosen model.
        Returns (metrics_dict, clf, X_test, y_test, y_pred).
        """
        if target_col not in df.columns:
            raise ValueError(f"Target column '{target_col}' not found in dataset.")

        df_clean = df.dropna(subset=[target_col]).copy()
        if len(df_clean) < 10:
            raise ValueError("Dataset is too small to split and evaluate.")

        y = df_clean[target_col]
        class_counts = y.value_counts()
        stratify_param = y if (len(class_counts) > 1 and class_counts.min() >= 2) else None

        df_train, df_test = train_test_split(
            df_clean, test_size=self.test_size, random_state=self.random_state, stratify=stratify_param
        )

        return self.evaluate_split(df_train, df_test, target_col)
