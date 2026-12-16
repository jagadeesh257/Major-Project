import { useState, useEffect, useMemo } from 'react';
import { LineChart as LineChartIcon, AlertCircle, Loader2, Info, Download, Copy, Check } from 'lucide-react';
import { apiClient } from '../api/client';
import type { ResearchRunResult } from '../types';
import { normalizeResearchRun } from '../utils/adaptExperiment';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

export default function ComparePage() {
  const [runs, setRuns] = useState<ResearchRunResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedLatex, setCopiedLatex] = useState(false);

  const [compareMode, setCompareMode] = useState<'severity' | 'model' | 'remediation'>('severity');
  const [metric, setMetric] = useState<string>('f1_score');

  const [selectedDataset, setSelectedDataset] = useState<string>('');
  const [selectedProblem, setSelectedProblem] = useState<string>('');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('');
  const [selectedRemediation, setSelectedRemediation] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    const fetchAllData = async () => {
      try {
        const listRes = await apiClient.get('/experiments');
        const ids = (listRes.data || []).map((r: any) => r.research_run_id);

        const detailsResponses = await Promise.all(
          ids.map((id: string) => apiClient.get(`/experiments/${id}`))
        );

        const detailedRuns = detailsResponses.map(res => normalizeResearchRun(res.data));
        const successRuns = detailedRuns.filter(r => r.experiment_status === 'SUCCESS');
        if (!cancelled) {
          setRuns(successRuns);
        }
      } catch (err: any) {
        console.error(err);
        if (!cancelled) setError(err.message || 'Failed to load comparison data.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchAllData();
    return () => {
      cancelled = true;
    };
  }, []);

  const datasets = useMemo(() => Array.from(new Set(runs.map(r => r.dataset_name))), [runs]);
  const effectiveDataset = datasets.includes(selectedDataset) ? selectedDataset : datasets[0] || '';

  const datasetRuns = useMemo(
    () => runs.filter(r => r.dataset_name === effectiveDataset),
    [runs, effectiveDataset]
  );

  const problems = useMemo(() => Array.from(new Set(datasetRuns.map(r => r.corruption_type))), [datasetRuns]);
  const effectiveProblem = problems.includes(selectedProblem) ? selectedProblem : problems[0] || '';

  const problemRuns = useMemo(
    () => datasetRuns.filter(r => r.corruption_type === effectiveProblem),
    [datasetRuns, effectiveProblem]
  );

  const severities = useMemo(
    () => Array.from(new Set(problemRuns.map(r => r.corruption_severity.toString()))).sort((a, b) => parseFloat(a) - parseFloat(b)),
    [problemRuns]
  );
  const effectiveSeverity = severities.includes(selectedSeverity) ? selectedSeverity : severities[0] || '';

  const remediations = useMemo(
    () => Array.from(new Set(problemRuns.map(r => r.remediation_strategy))),
    [problemRuns]
  );
  const effectiveRemediation = remediations.includes(selectedRemediation) ? selectedRemediation : remediations[0] || '';

  const models = useMemo(
    () => Array.from(new Set(problemRuns.map(r => r.model_name))),
    [problemRuns]
  );
  const effectiveModel = models.includes(selectedModel) ? selectedModel : models[0] || '';

  const filteredRuns = useMemo(() => {
    let filtered = problemRuns;
    if (compareMode === 'severity') {
      filtered = filtered
        .filter(r => r.remediation_strategy === effectiveRemediation && r.model_name === effectiveModel)
        .sort((a, b) => a.corruption_severity - b.corruption_severity);
    } else if (compareMode === 'model') {
      filtered = filtered.filter(
        r => r.remediation_strategy === effectiveRemediation && r.corruption_severity.toString() === effectiveSeverity
      );
    } else if (compareMode === 'remediation') {
      filtered = filtered.filter(
        r => r.model_name === effectiveModel && r.corruption_severity.toString() === effectiveSeverity
      );
    }
    return filtered;
  }, [problemRuns, compareMode, effectiveSeverity, effectiveRemediation, effectiveModel]);

  const toPct = (v: any) => (v != null ? Number((Number(v) * 100).toFixed(2)) : 0);

  const chartData = useMemo(
    () =>
      filteredRuns.map(r => {
        let name = '';
        if (compareMode === 'severity') name = `${(r.corruption_severity * 100).toFixed(0)}%`;
        if (compareMode === 'model') name = r.model_name.replace('_', ' ').toUpperCase();
        if (compareMode === 'remediation') name = r.remediation_strategy;
        return {
          name,
          Baseline: toPct((r.baseline?.ml_evaluation?.metrics as any)?.[metric]),
          Corrupted: toPct((r.corrupted?.ml_evaluation?.metrics as any)?.[metric]),
          Remediated: toPct((r.remediated?.ml_evaluation?.metrics as any)?.[metric]),
        };
      }),
    [filteredRuns, compareMode, metric]
  );

  const compareYMin = useMemo(() => {
    const vals = chartData.flatMap(d => [d.Baseline, d.Corrupted, d.Remediated]).filter(v => v > 0);
    if (!vals.length) return 0;
    return Math.max(0, Math.floor((Math.min(...vals) - 4) / 5) * 5);
  }, [chartData]);

  const recoveryData = useMemo(
    () =>
      filteredRuns.map(r => {
        const b = (r.baseline?.ml_evaluation?.metrics as any)?.[metric] || 0;
        const c = (r.corrupted?.ml_evaluation?.metrics as any)?.[metric] || 0;
        const rem = (r.remediated?.ml_evaluation?.metrics as any)?.[metric] || 0;

        const diffBase = b - c;
        const diffRem = rem - c;
        let recoveryScore = 'N/A';

        if (Math.abs(diffBase) > 0.0001) {
          const score = diffRem / diffBase;
          recoveryScore = `${(score * 100).toFixed(1)}%`;
        } else if (Math.abs(b - rem) < 0.0001) {
          recoveryScore = '100.0%';
        } else {
          const delta = rem - b;
          recoveryScore = `${delta > 0 ? '+' : ''}${(delta * 100).toFixed(1)} pp`;
        }

        let label = '';
        if (compareMode === 'severity') label = `Severity ${(r.corruption_severity * 100).toFixed(0)}%`;
        if (compareMode === 'model') label = r.model_name.replace('_', ' ').toUpperCase();
        if (compareMode === 'remediation') label = r.remediation_strategy;

        return {
          id: r.research_run_id,
          label,
          b: b.toFixed(4),
          c: c.toFixed(4),
          rem: rem.toFixed(4),
          recoveryScore,
        };
      }),
    [filteredRuns, compareMode, metric]
  );

  const handleExportCsv = () => {
    const header = ['Condition', 'Baseline', 'Corrupted', 'Remediated', 'Recovery'].join(',');
    const lines = recoveryData.map(r => [r.label, r.b, r.c, r.rem, r.recoveryScore].join(','));
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compare_${compareMode}_${metric}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyLatex = async () => {
    const body = recoveryData
      .map(r => `${r.label.replace(/_/g, '\\_')} & ${r.b} & ${r.c} & ${r.rem} & ${r.recoveryScore.replace(/%/g, '\\%')} \\\\`)
      .join('\n');
    const latex = `\\begin{tabular}{lcccc}\n\\toprule\nCondition & Baseline & Corrupted & Remediated & Recovery \\\\\n\\midrule\n${body}\n\\bottomrule\n\\end{tabular}`;
    try {
      await navigator.clipboard.writeText(latex);
      setCopiedLatex(true);
      setTimeout(() => setCopiedLatex(false), 2000);
    } catch {
      // Fallback ignored in headless/restricted environments
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-96 bg-white rounded-xl border border-gray-200 shadow-sm">
        <Loader2 size={32} className="text-blue-600 animate-spin mb-4" />
        <p className="text-sm text-gray-500">Loading comprehensive experiment data...</p>
      </div>
    );
  }

  if (error || runs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-96 bg-white rounded-xl border border-dashed border-gray-300 shadow-sm">
        <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
          <AlertCircle className="text-gray-400" size={24} />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">Insufficient Data for Comparison</h3>
        <p className="text-sm text-gray-500 mb-6 text-center max-w-sm">
          {error || 'You need multiple successful research runs to perform cross-experiment comparisons.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Research Comparisons</h2>
          <p className="text-sm text-gray-500 mt-1">Cross-experiment analysis of severity, models, and remediations</p>
        </div>
        {recoveryData.length > 0 && (
          <div className="flex gap-2">
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-xs font-medium hover:bg-gray-50 transition-colors"
            >
              <Download size={14} /> Export CSV
            </button>
            <button
              onClick={handleCopyLatex}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-xs font-medium hover:bg-gray-50 transition-colors"
            >
              {copiedLatex ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
              {copiedLatex ? 'Copied LaTeX!' : 'Copy LaTeX Table'}
            </button>
          </div>
        )}
      </div>

      {/* Configuration */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[150px]">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Analysis Mode</label>
            <select
              value={compareMode}
              onChange={e => setCompareMode(e.target.value as any)}
              className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-blue-50/30 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="severity">Severity Analysis</option>
              <option value="model">Model Comparison</option>
              <option value="remediation">Remediation Comparison</option>
            </select>
          </div>

          <div className="flex-1 min-w-[150px]">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Metric</label>
            <select
              value={metric}
              onChange={e => setMetric(e.target.value)}
              className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="accuracy">Accuracy</option>
              <option value="f1_score">F1 Score</option>
              <option value="precision">Precision</option>
              <option value="recall">Recall</option>
              <option value="roc_auc">ROC AUC</option>
            </select>
          </div>

          <div className="flex-1 min-w-[150px]">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Dataset</label>
            <select
              value={effectiveDataset}
              onChange={e => setSelectedDataset(e.target.value)}
              className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {datasets.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[150px]">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">DQ Problem</label>
            <select
              value={effectiveProblem}
              onChange={e => setSelectedProblem(e.target.value)}
              className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {problems.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-4 items-end pt-2 border-t border-gray-100">
          {compareMode !== 'severity' && (
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Severity Filter</label>
              <select
                value={effectiveSeverity}
                onChange={e => setSelectedSeverity(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {severities.map(d => <option key={d} value={d}>{(parseFloat(d) * 100).toFixed(0)}%</option>)}
              </select>
            </div>
          )}

          {compareMode !== 'remediation' && (
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Remediation Filter</label>
              <select
                value={effectiveRemediation}
                onChange={e => setSelectedRemediation(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {remediations.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          )}

          {compareMode !== 'model' && (
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Model Filter</label>
              <select
                value={effectiveModel}
                onChange={e => setSelectedModel(e.target.value)}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {models.map(d => <option key={d} value={d}>{d.replace('_', ' ').toUpperCase()}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border border-dashed border-gray-300 flex items-center justify-center text-center">
          <div>
            <AlertCircle size={24} className="text-gray-400 mx-auto mb-2" />
            <p className="text-sm text-gray-500">No matching experiments found for this configuration.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col">
            <div className="flex items-center gap-2 mb-6">
              <LineChartIcon className="text-blue-600" size={20} />
              <h3 className="font-semibold text-gray-800 text-lg">
                {compareMode === 'severity' && 'Performance by Severity Level'}
                {compareMode === 'model' && 'Performance by Model Architecture'}
                {compareMode === 'remediation' && 'Performance by Remediation Strategy'}
              </h3>
            </div>

            <div className="w-full h-80 min-h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                {compareMode === 'severity' ? (
                  <LineChart data={chartData} margin={{ top: 5, right: 12, left: -10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} domain={[compareYMin, 100]} tickFormatter={(v) => `${v}%`} />
                    <Tooltip formatter={(v) => `${Number(v).toFixed(2)}%`} cursor={{ fill: '#F8FAFC' }} contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0' }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                    <Line type="monotone" dataKey="Baseline" stroke="#2563EB" strokeWidth={2.5} strokeDasharray="5 5" />
                    <Line type="monotone" dataKey="Corrupted" stroke="#DC2626" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="Remediated" stroke="#059669" strokeWidth={2.5} />
                  </LineChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 5, right: 12, left: -10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} domain={[compareYMin, 100]} tickFormatter={(v) => `${v}%`} />
                    <Tooltip formatter={(v) => `${Number(v).toFixed(2)}%`} cursor={{ fill: '#F8FAFC' }} contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0' }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                    <Bar dataKey="Baseline" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Corrupted" fill="#DC2626" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Remediated" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            <div className="mt-4 bg-blue-50/50 p-3 rounded-lg border border-blue-100 flex gap-3 text-sm text-gray-600">
              <Info className="text-blue-500 shrink-0 mt-0.5" size={16} />
              <p>These visualizations summarize measured model performance across experimental conditions on a shared held-out test split.</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
              <h3 className="font-semibold text-gray-800 text-sm">Remediation Effectiveness / Recovery Measurement</h3>
              <p className="text-xs text-gray-500 mt-1">Derived display calculation: <code>(Remediated - Corrupted) / (Baseline - Corrupted)</code></p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left whitespace-nowrap">
                <thead className="text-xs text-gray-500 bg-white uppercase border-b border-gray-100">
                  <tr>
                    <th className="px-6 py-3 font-medium">
                      {compareMode === 'severity' && 'Severity Level'}
                      {compareMode === 'model' && 'Model Architecture'}
                      {compareMode === 'remediation' && 'Remediation Strategy'}
                    </th>
                    <th className="px-6 py-3 font-medium text-blue-700">Baseline</th>
                    <th className="px-6 py-3 font-medium text-red-700">Corrupted</th>
                    <th className="px-6 py-3 font-medium text-green-700">Remediated</th>
                    <th className="px-6 py-3 font-medium text-gray-900">Recovery Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {recoveryData.map(row => (
                    <tr key={row.id} className="hover:bg-gray-50">
                      <td className="px-6 py-3 font-medium text-gray-900">{row.label}</td>
                      <td className="px-6 py-3 text-gray-700 font-mono">{row.b}</td>
                      <td className="px-6 py-3 text-gray-700 font-mono">{row.c}</td>
                      <td className="px-6 py-3 text-gray-700 font-mono">{row.rem}</td>
                      <td className="px-6 py-3">
                        <span className={`font-mono font-medium px-2 py-0.5 rounded ${
                          row.recoveryScore === 'N/A' ? 'bg-gray-100 text-gray-600' :
                          row.recoveryScore.startsWith('-') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                        }`}>
                          {row.recoveryScore}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
