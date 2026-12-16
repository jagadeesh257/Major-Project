import shap
import numpy as np

def compute_shap_importance(pipeline, X_test, max_samples=100):
    try:
        # The pipeline has steps: 'preprocessor' and 'classifier'
        preprocessor = pipeline.named_steps['preprocessor']
        model = pipeline.named_steps['classifier']
        
        # Transform X_test
        X_test_transformed = preprocessor.transform(X_test)
        
        # Convert to dense if sparse
        if hasattr(X_test_transformed, 'toarray'):
            X_test_transformed = X_test_transformed.toarray()
        elif hasattr(X_test_transformed, 'todense'):
            X_test_transformed = np.asarray(X_test_transformed.todense())
            
        # Get feature names if possible
        feature_names = []
        if hasattr(preprocessor, 'get_feature_names_out'):
            try:
                feature_names = preprocessor.get_feature_names_out().tolist()
            except:
                pass
                
        if not feature_names:
            feature_names = [f"Feature_{i}" for i in range(X_test_transformed.shape[1])]
            
        # Clean feature names (remove prefixes like num__ or cat__)
        clean_feature_names = []
        for name in feature_names:
            if name.startswith('num__'):
                clean_feature_names.append(name[5:])
            elif name.startswith('cat__'):
                clean_feature_names.append(name[5:])
            else:
                clean_feature_names.append(name)
            
        # Subsample for speed with local RNG for reproducibility
        if X_test_transformed.shape[0] > max_samples:
            rng = np.random.default_rng(42)
            idx = rng.choice(X_test_transformed.shape[0], max_samples, replace=False)
            X_sample = X_test_transformed[idx]
        else:
            X_sample = X_test_transformed

        # Compute SHAP values
        if type(model).__name__ in ['RandomForestClassifier', 'DecisionTreeClassifier']:
            explainer = shap.TreeExplainer(model)
            shap_values = explainer.shap_values(X_sample)
        else:
            explainer = shap.LinearExplainer(model, X_sample)
            shap_values = explainer.shap_values(X_sample)

        # Normalize SHAP output across binary, multiclass, and SHAP API versions
        if isinstance(shap_values, list):
            if len(shap_values) == 2:
                shap_arr = np.abs(np.asarray(shap_values[1]))
            else:
                shap_arr = np.mean([np.abs(np.asarray(sv)) for sv in shap_values], axis=0)
        else:
            shap_arr = np.asarray(shap_values)
            if shap_arr.ndim == 3:
                if shap_arr.shape[2] == 2:
                    shap_arr = np.abs(shap_arr[:, :, 1])
                else:
                    shap_arr = np.abs(shap_arr).mean(axis=2)
            else:
                shap_arr = np.abs(shap_arr)

        # Calculate mean absolute SHAP value for each feature
        mean_abs_shap = shap_arr.mean(axis=0)
        
        importance_dict = {
            str(name): float(val) for name, val in zip(clean_feature_names, mean_abs_shap)
        }
        
        # Sort by importance
        importance_dict = dict(sorted(importance_dict.items(), key=lambda item: item[1], reverse=True))
        
        return {
            "feature_importance": importance_dict,
            "status": "SUCCESS"
        }
    except Exception as e:
        return {
            "status": "FAILED",
            "error_message": str(e)
        }
