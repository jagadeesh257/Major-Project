import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Lock, Loader2, Play, Settings2, Zap } from 'lucide-react';
import { useAppContext } from '../context/appContextDef';
import { apiClient } from '../api/client';

const REMEDIATION_HINTS: Record<string, string> = {
  None: 'No remediation applied; evaluates model directly on corrupted training split.',
  mean: 'Replaces missing numerical cells with training column means.',
  median: 'Replaces missing numerical cells with robust training column medians.',
  knn: 'Imputes missing numerical cells using 5-nearest Euclidean neighbors.',
  iqr: 'Clips numerical outliers to [Q1 - 1.5*IQR, Q3 + 1.5*IQR].',
  'z-score': 'Caps numerical outliers beyond +/- 3.0 standard deviations from mean.',
  isolation_forest: 'Removes anomalous training rows detected by Isolation Forest (5% contamination).',
  random_oversampling: 'Duplicates minority-class rows to balance training class counts.',
  random_undersampling: 'Subsamples majority-class rows to match minority class count.',
  smote: 'Synthesizes minority samples in feature space (SMOTENC when categoricals exist).',
};

export default function ExperimentPage() {
  const { fileId, fileName, profile } = useAppContext();
  const navigate = useNavigate();

  const [options, setOptions] = useState({
    corruptions: [] as string[],
    remediations: [] as string[],
    models: [] as string[],
  });
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allColumns = useMemo(
    () => (profile ? [...(profile.columns.numerical || []), ...(profile.columns.categorical || [])] : []),
    [profile]
  );

  // Form State
  const [selectedTargetColumn, setSelectedTargetColumn] = useState('');
  const [corruptionType, setCorruptionType] = useState('MissingValues');
  const [corruptionSeverity, setCorruptionSeverity] = useState(0.3);
  const [selectedRemediation, setSelectedRemediation] = useState('knn');
  const [selectedModel, setSelectedModel] = useState('');
  const [randomSeedInput, setRandomSeedInput] = useState('42');

  const targetColumn = allColumns.includes(selectedTargetColumn)
    ? selectedTargetColumn
    : allColumns[allColumns.length - 1] || '';

  const modelName = options.models.includes(selectedModel)
    ? selectedModel
    : options.models[0] || '';

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;

    const fetchOptions = async () => {
      try {
        const [corrRes, remRes, modRes] = await Promise.all([
          apiClient.get('/corruptions'),
          apiClient.get('/remediations'),
          apiClient.get('/models'),
        ]);
        if (cancelled) return;
        setOptions({
          corruptions: corrRes.data.options,
          remediations: remRes.data.options,
          models: modRes.data.options,
        });
      } catch (err) {
        console.error(err);
        if (!cancelled) setError('Failed to load experiment options from the server.');
      } finally {
        if (!cancelled) setIsLoadingOptions(false);
      }
    };

    fetchOptions();
    return () => {
      cancelled = true;
    };
  }, [profile]);

  const validRemediations = useMemo(() => {
    if (corruptionType === 'MissingValues') {
      return options.remediations.filter(r => ['None', 'mean', 'median', 'knn'].includes(r));
    }
    if (corruptionType === 'Outliers') {
      return options.remediations.filter(r => ['None', 'iqr', 'z-score', 'isolation_forest'].includes(r));
    }
    if (corruptionType === 'ClassImbalance') {
      return options.remediations.filter(r => ['None', 'random_oversampling', 'random_undersampling', 'smote'].includes(r));
    }
    return ['None'];
  }, [corruptionType, options.remediations]);

  const remediationStrategy = validRemediations.includes(selectedRemediation)
    ? selectedRemediation
    : validRemediations[0] || 'None';

  const parsedSeed = Number.parseInt(randomSeedInput, 10);
  const effectiveRandomSeed = Number.isNaN(parsedSeed) ? 42 : parsedSeed;

  const handleSubmit = async () => {
    if (!fileId || !fileName) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const payload = {
        file_id: fileId,
        dataset_name: fileName,
        target_column: targetColumn,
        corruption_type: corruptionType,
        corruption_severity: corruptionSeverity,
        remediation_strategy: remediationStrategy,
        model_name: modelName,
        random_seed: effectiveRandomSeed,
      };

      const response = await apiClient.post('/experiment', payload);
      const result = response.data;

      if (result.experiment_status === 'FAILED') {
        throw new Error(result.error_message || 'Experiment execution failed.');
      }

      navigate(`/results?run_id=${result.research_run_id}`, { state: { result } });
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.detail || err.message || 'An unexpected error occurred during execution.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!profile || !fileId || !fileName) {
    return (
      <div className="flex flex-col items-center justify-center h-96 bg-white rounded-xl border border-dashed border-gray-300 shadow-sm">
        <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
          <Lock className="text-gray-400" size={24} />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">No Dataset Selected</h3>
        <p className="text-sm text-gray-500 mb-6 text-center max-w-sm leading-relaxed">
          You must upload and profile a dataset before configuring a research experiment.
        </p>
        <button
          onClick={() => navigate('/dataset')}
          className="bg-blue-600 text-white px-5 py-2.5 rounded-lg font-medium text-sm hover:bg-blue-700 transition-colors shadow-sm"
        >
          Go to Dataset
        </button>
      </div>
    );
  }

  const isFormValid = targetColumn && corruptionType && remediationStrategy && modelName;
  const severityPresets = [
    { label: 'Low (10%)', value: 0.1 },
    { label: 'Medium (30%)', value: 0.3 },
    { label: 'High (50%)', value: 0.5 },
  ];
  const quickConfigs = [
    { label: 'Missing + KNN (30%)', problem: 'MissingValues', severity: 0.3, rem: 'knn', model: 'random_forest' },
    { label: 'Outliers + IQR (30%)', problem: 'Outliers', severity: 0.3, rem: 'iqr', model: 'logistic_regression' },
    { label: 'Imbalance + SMOTE (30%)', problem: 'ClassImbalance', severity: 0.3, rem: 'smote', model: 'random_forest' },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-10">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Experiment Lab Configuration</h2>
          <p className="text-sm text-slate-500 mt-1">Design your leakage-free 80/20 data quality research run</p>
        </div>
        {!isLoadingOptions && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 flex items-center gap-1 mr-1">
              <Zap size={13} className="text-amber-500" /> Quick Presets:
            </span>
            {quickConfigs.map((cfg) => (
              <button
                key={cfg.label}
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setCorruptionType(cfg.problem);
                  setCorruptionSeverity(cfg.severity);
                  setSelectedRemediation(cfg.rem);
                  setSelectedModel(cfg.model);
                }}
                className="px-2.5 py-1 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 transition-colors"
              >
                {cfg.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-start gap-3">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <p className="text-sm leading-relaxed">{error}</p>
        </div>
      )}

      {isLoadingOptions ? (
        <div className="bg-white p-12 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center">
          <Loader2 size={32} className="text-blue-600 animate-spin mb-4" />
          <p className="text-sm text-gray-500">Loading configuration options...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            {/* Target Variable */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2 mb-4">
                <Settings2 size={16} className="text-gray-400" />
                Target Variable
              </h3>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Select Target Column</label>
                <select
                  value={targetColumn}
                  onChange={(e) => setSelectedTargetColumn(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full sm:w-1/2 p-2 border border-gray-300 rounded-md text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:opacity-50"
                >
                  <option value="">-- Select Target --</option>
                  {allColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-2">The column the machine learning model will attempt to predict.</p>
              </div>
            </div>

            {/* Quality Degradation */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">1. Data Quality Degradation (Training Split Only)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Corruption Type</label>
                  <select
                    value={corruptionType}
                    onChange={(e) => setCorruptionType(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full p-2 border border-gray-300 rounded-md text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:opacity-50"
                  >
                    {options.corruptions.map(opt => (
                      <option key={opt} value={opt}>{opt === 'None' ? 'None (Baseline only)' : opt}</option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-500 mt-2">
                    {corruptionType === 'MissingValues' && 'Injects NaN values randomly across non-target training features.'}
                    {corruptionType === 'Outliers' && 'Shifts random numerical rows by +/- 5.0 standard deviations.'}
                    {corruptionType === 'ClassImbalance' && 'Drops minority-class training rows (retaining at least 1 sample).'}
                    {corruptionType === 'None' && 'Leaves training dataset perfectly clean.'}
                  </p>
                </div>

                <div className={corruptionType === 'None' ? 'opacity-40' : ''}>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-medium text-gray-700">Severity</label>
                    <span className="text-xs text-blue-600 font-semibold">{(corruptionSeverity * 100).toFixed(0)}%</span>
                  </div>
                  <div className="flex gap-1.5 mb-2.5">
                    {severityPresets.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={isSubmitting || corruptionType === 'None'}
                        onClick={() => setCorruptionSeverity(preset.value)}
                        className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                          Math.abs(corruptionSeverity - preset.value) < 0.001
                            ? 'bg-blue-50 border-blue-300 text-blue-700'
                            : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min="0.01"
                    max="0.99"
                    step="0.01"
                    value={corruptionSeverity}
                    onChange={(e) => setCorruptionSeverity(parseFloat(e.target.value))}
                    disabled={isSubmitting || corruptionType === 'None'}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600 disabled:cursor-not-allowed"
                  />
                  <p className="text-xs text-gray-500 mt-2">Controls the fraction of cells, rows, or minority samples degraded.</p>
                </div>
              </div>
            </div>

            {/* Remediation Strategy */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">2. Remediation Strategy</h3>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Algorithmic Fix</label>
                <select
                  value={remediationStrategy}
                  onChange={(e) => setSelectedRemediation(e.target.value)}
                  disabled={isSubmitting || corruptionType === 'None'}
                  className="w-full sm:w-1/2 p-2 border border-gray-300 rounded-md text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:opacity-50"
                >
                  {validRemediations.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-2">
                  {REMEDIATION_HINTS[remediationStrategy] || 'Applies defect-matched algorithmic remediation to the corrupted training split.'}
                </p>
              </div>
            </div>

            {/* Machine Learning Model */}
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">3. Machine Learning Model</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Model Architecture</label>
                  <select
                    value={modelName}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full p-2 border border-gray-300 rounded-md text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:opacity-50"
                  >
                    {options.models.map(opt => (
                      <option key={opt} value={opt}>{opt.replace('_', ' ').toUpperCase()}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Random Seed (Reproducibility)</label>
                  <input
                    type="number"
                    value={randomSeedInput}
                    onChange={(e) => setRandomSeedInput(e.target.value)}
                    onBlur={() => {
                      if (randomSeedInput.trim() === '' || Number.isNaN(Number.parseInt(randomSeedInput, 10))) {
                        setRandomSeedInput('42');
                      }
                    }}
                    disabled={isSubmitting}
                    className="w-full p-2 border border-gray-300 rounded-md text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:opacity-50"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Summary & Execution */}
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm sticky top-8">
              <h3 className="text-sm font-semibold text-gray-900 mb-4 border-b border-gray-100 pb-3">Experiment Summary</h3>

              <div className="space-y-4 mb-8">
                <div>
                  <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">Dataset</span>
                  <span className="block text-sm font-medium text-gray-900 truncate" title={fileName}>{fileName}</span>
                </div>
                <div>
                  <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">Target</span>
                  <span className="block text-sm font-medium text-gray-900">{targetColumn || 'Not Selected'}</span>
                </div>
                <div>
                  <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">Corruption</span>
                  <span className="block text-sm font-medium text-gray-900">
                    {corruptionType} {corruptionType !== 'None' && `(${(corruptionSeverity * 100).toFixed(0)}%)`}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">Remediation</span>
                  <span className="block text-sm font-medium text-gray-900">{remediationStrategy}</span>
                </div>
                <div>
                  <span className="block text-xs text-gray-500 uppercase tracking-wider mb-1">Model</span>
                  <span className="block text-sm font-medium text-gray-900">{modelName.replace('_', ' ').toUpperCase()}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100">
                <button
                  onClick={handleSubmit}
                  disabled={!isFormValid || isSubmitting}
                  className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-3 rounded-lg font-medium hover:bg-blue-700 transition-colors focus:ring-4 focus:ring-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Executing Run...
                    </>
                  ) : (
                    <>
                      <Play size={18} />
                      Run Research Pipeline
                    </>
                  )}
                </button>
                <p className="text-xs text-center text-gray-500 mt-3">
                  Executes paired Baseline, Corrupted, and Remediated streams on a shared clean test split.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
