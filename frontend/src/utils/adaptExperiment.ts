import type { ExperimentResult, ResearchRunResult } from '../types';

export function adaptExperiment(exp: any): ExperimentResult | null {
  if (!exp) return null;
  if (exp.ml_evaluation) return exp as ExperimentResult;

  return {
    experiment_id: exp.experiment_id || exp.id,
    timestamp: exp.timestamp,
    dataset_info: {
      name: exp.dataset_name,
      original_shape: exp.dataset_shape || [0, 0],
    },
    target_column: exp.target_column,
    corruption_type: exp.corruption_type,
    corruption_severity: exp.corruption_severity,
    remediation_strategy: exp.remediation_strategy,
    model_name: exp.model_name,
    random_seed: exp.random_seed,
    corruption_metadata: exp.corruption_parameters || {},
    remediation_metadata: exp.remediation_parameters || {},
    ml_evaluation: {
      metrics: exp.evaluation_metrics || {},
    },
    experiment_status: exp.experiment_status || exp.status,
    error_message: exp.error_message,
  };
}

export function normalizeResearchRun(data: any): ResearchRunResult {
  return {
    ...data,
    experiment_status: data.status || data.experiment_status,
    baseline: adaptExperiment(data.baseline),
    corrupted: adaptExperiment(data.corrupted),
    remediated: adaptExperiment(data.remediated),
  };
}
